import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { inquiryInput } from "../inquiry.js";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { isIP } from "node:net";
import { readFileSync, statSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { z } from "zod";
import { toNodeHandler, fromNodeHeaders } from "better-auth/node";
import { SuperadminStore } from "./superadmin.js";
import { Intake, IntakeError } from "./intake.js";
import { IntakeMail, recordDelivery, resendSender } from "./intake-mail.js";
import { Onboarding, OnboardingError } from "./onboarding.js";
import { Workspaces } from "./workspaces.js";
import { Store } from "./store.js";
import { runtime } from "./runtime.js";
import { migrate } from "./migrate.js";
import { bootstrap } from "./bootstrap.js";
import {
  defaultWorkspaceId,
  leadInput,
  leadTagInput,
  dealInput,
  settingsInput,
  activityInput,
  bookingChange,
  meetingInput,
  qualificationInput,
} from "../shared.js";
const production = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT ?? 3001);
const { pool, auth, origin } = runtime();
const serverless = process.env.VERCEL === "1";
const platformStore = new Store(pool);
const workspaces = new Workspaces(pool);
const onboarding = new Onboarding(pool, origin, workspaces);
const accountEmail = z
  .email()
  .max(254)
  .transform((email) => email.toLowerCase());
const accountToken = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const intake = new Intake(pool, origin, process.env.BETTER_AUTH_SECRET!);
const intakeMail = new IntakeMail(pool, resendSender());
const superadmins = new SuperadminStore(pool);
const handleAuth = toNodeHandler(auth);
function send(res: ServerResponse, status: number, value: unknown) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(value));
}
async function rawBody(req: IncomingMessage, maxBytes = 32768) {
  if (!req.headers["content-type"]?.startsWith("application/json"))
    throw new Error("JSON required");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new Error("Request too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}
async function body(req: IncomingMessage, maxBytes?: number) {
  return JSON.parse(await rawBody(req, maxBytes)) as unknown;
}
const dist = resolve("dist");
export async function handleRequest(req: IncomingMessage, res: ServerResponse) {
  // Vercel sets its own forwarding header. Standalone deployments use the socket peer.
  const forwarded = serverless
    ? req.headers["x-vercel-forwarded-for"]
    : undefined;
  req.headers["x-glasscrm-client-ip"] =
    typeof forwarded === "string" && isIP(forwarded)
      ? forwarded
      : (req.socket.remoteAddress ?? "127.0.0.1");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  );
  if (production)
    res.setHeader("Strict-Transport-Security", "max-age=31536000");
  try {
    const requestUrl = new URL(req.url ?? "/", origin);
    const { pathname } = requestUrl;
    if (
      production &&
      pathname.startsWith("/api/") &&
      !["/api/health", "/api/ready"].includes(pathname)
    ) {
      const requestId = randomUUID();
      const started = performance.now();
      const group = pathname.split("/")[2];
      const route = [
        "auth",
        "public",
        "workspace",
        "team",
        "workspaces",
        "leads",
        "deals",
        "activities",
        "bookings",
        "settings",
        "session",
        "tags",
        "superadmin",
        "ops",
        "webhooks",
      ].includes(group ?? "")
        ? group
        : "other";
      res.setHeader("X-Request-Id", requestId);
      res.once("finish", () =>
        console.info(
          JSON.stringify({
            event: "api_request",
            requestId,
            method: req.method,
            route,
            status: res.statusCode,
            durationMs: Math.round(performance.now() - started),
          }),
        ),
      );
    }
    if (!pathname.startsWith("/api/")) {
      if (!production)
        return send(res, 404, { error: "Use the Vite frontend on port 3000" });
      if (req.method !== "GET" && req.method !== "HEAD")
        return send(res, 405, { error: "Method not allowed" });
      const routes: Record<string, string> = {
        "/": "/index.html",
        "/inquire": "/app.html",
        "/inquire/": "/app.html",
        "/book": "/app.html",
        "/book/": "/app.html",
        "/join": "/app.html",
        "/join/": "/app.html",
        "/login": "/app.html",
        "/login/": "/app.html",
        "/demo": "/app.html",
        "/demo/": "/app.html",
        "/app": "/app.html",
        "/app/": "/app.html",
        "/product": "/product/index.html",
        "/product/": "/product/index.html",
        "/pricing": "/pricing/index.html",
        "/pricing/": "/pricing/index.html",
        "/contact": "/contact/index.html",
        "/contact/": "/contact/index.html",
      };
      const target = resolve(
        dist,
        `.${decodeURIComponent(routes[pathname] ?? pathname)}`,
      );
      if (
        pathname === "/app" ||
        pathname === "/app/" ||
        pathname === "/app.html" ||
        pathname === "/login" ||
        pathname === "/login/" ||
        pathname === "/demo" ||
        pathname === "/demo/" ||
        [
          "/inquire",
          "/inquire/",
          "/book",
          "/book/",
          "/join",
          "/join/",
        ].includes(pathname)
      )
        res.setHeader("X-Robots-Tag", "noindex, nofollow");
      if (
        !target.startsWith(dist + sep) ||
        !statSync(target, { throwIfNoEntry: false })?.isFile()
      )
        return send(res, 404, { error: "Not found" });
      const mime: Record<string, string> = {
        ".html": "text/html",
        ".js": "text/javascript",
        ".css": "text/css",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".woff2": "font/woff2",
        ".xml": "application/xml",
        ".txt": "text/plain",
      };
      res.writeHead(200, {
        "Content-Type": mime[extname(target)] ?? "application/octet-stream",
        "Cache-Control": pathname.startsWith("/assets/")
          ? "public, max-age=31536000, immutable"
          : "no-cache",
      });
      return res.end(req.method === "HEAD" ? undefined : readFileSync(target));
    }
    if (pathname === "/api/health" && req.method === "GET")
      return send(res, 200, { ok: true });
    if (pathname === "/api/ready" && req.method === "GET") {
      try {
        const probe = { text: "SELECT 1", query_timeout: 3000 };
        await pool.query(probe);
        return send(res, 200, { ok: true });
      } catch {
        console.error(
          JSON.stringify({ event: "readiness_failed", dependency: "postgres" }),
        );
        return send(res, 503, { ok: false });
      }
    }
    if (pathname === "/api/ops/process-mail" && req.method === "GET") {
      const secret = process.env.CRON_SECRET;
      if (!secret || secret.length < 32)
        return send(res, 404, { error: "Not found" });
      const digest = (value: string) =>
        createHash("sha256").update(value).digest();
      const authorization = req.headers.authorization ?? "";
      if (!timingSafeEqual(digest(authorization), digest(`Bearer ${secret}`)))
        return send(res, 401, { error: "Unauthorized" });
      if (!intakeMail.sender)
        return send(res, 503, { error: "Mail sender unavailable" });
      let jobs = 0;
      while (jobs < 5 && (await intakeMail.process())) jobs++;
      return send(res, 200, { ok: true, jobs });
    }
    if (pathname === "/api/webhooks/resend" && req.method === "POST") {
      const secret = process.env.RESEND_WEBHOOK_SECRET;
      if (!secret) return send(res, 404, { error: "Not found" });
      const status = await recordDelivery(
        pool,
        await rawBody(req),
        req.headers,
        secret,
      );
      return send(res, status, { ok: status === 200 });
    }
    if (req.method !== "GET" && req.headers.origin !== origin)
      return send(res, 403, { error: "Invalid request origin" });
    if (pathname === "/api/public/signup" && req.method === "GET")
      return send(res, 200, onboarding.configuration);
    if (pathname === "/api/public/signup" && req.method === "POST") {
      const { email } = z
        .object({ email: accountEmail })
        .strict()
        .parse(await body(req));
      await onboarding.start(email);
      return send(res, 202, { ok: true });
    }
    if (pathname === "/api/public/join" && req.method === "POST") {
      const input = z
        .object({
          token: accountToken,
          complete: z.boolean().optional(),
          name: z.string().trim().min(1).max(200).optional(),
          password: z.string().min(12).max(1024).optional(),
          workspaceName: z.string().trim().min(1).max(200).optional(),
          accepted: z.boolean().optional(),
        })
        .strict()
        .parse(await body(req));
      return send(
        res,
        200,
        input.complete
          ? await onboarding.finish(input)
          : await onboarding.inspect(input.token),
      );
    }
    if (pathname === "/api/public/inquiries" && req.method === "POST") {
      if (!intakeMail.sender)
        throw new IntakeError(
          503,
          "Online inquiries are currently unavailable.",
        );
      const workspaceId = z
        .uuid()
        .parse(requestUrl.searchParams.get("workspace") ?? defaultWorkspaceId);
      await new Intake(
        pool,
        origin,
        process.env.BETTER_AUTH_SECRET!,
        workspaceId,
      ).capture(inquiryInput.parse(await body(req)));
      processIntakeMail();
      return send(res, 202, { ok: true });
    }
    if (
      pathname === "/api/public/booking/qualification" &&
      req.method === "POST"
    ) {
      const input = z
        .object({ token: z.string().max(90), answers: qualificationInput })
        .strict()
        .parse(await body(req));
      await intake.qualify(input.token, input.answers);
      return send(res, 200, { ok: true });
    }
    if (pathname === "/api/public/booking" && req.method === "POST") {
      const input = z
        .object({
          token: z.string().max(90),
          startsAt: z.iso.datetime().optional(),
        })
        .strict()
        .parse(await body(req));
      if (!input.startsAt)
        return send(res, 200, await intake.availability(input.token));
      const appointment = await intake.book(input.token, input.startsAt);
      processIntakeMail();
      return send(res, 200, appointment);
    }
    if (pathname.startsWith("/api/auth/")) {
      if (Number(req.headers["content-length"] ?? 0) > 32768)
        return send(res, 413, { error: "Request too large" });
      await handleAuth(req, res);
      return;
    }
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });
    if (!session) return send(res, 401, { error: "Please sign in" });
    const role = await platformStore.role(session.user.id);
    if (
      pathname === "/api/superadmin" ||
      pathname.startsWith("/api/superadmin/")
    ) {
      if (role !== "superadmin")
        return send(res, 403, { error: "Superadmin access required" });
      if (pathname === "/api/superadmin" && req.method === "GET") {
        const page = z.coerce
          .number()
          .int()
          .min(1)
          .max(1000000)
          .parse(new URL(req.url!, origin).searchParams.get("page") ?? "1");
        return send(
          res,
          200,
          await superadmins.overview(session.user.id, page),
        );
      }
      if (
        pathname === "/api/superadmin/sessions/revoke" &&
        req.method === "POST"
      ) {
        const input = z
          .object({ userId: z.string().min(1).max(200) })
          .strict()
          .parse(await body(req));
        return send(
          res,
          200,
          await superadmins.revokeSessions(
            session.user.id,
            input.userId,
            session.session.id,
          ),
        );
      }
      return send(res, 404, { error: "Not found" });
    }
    const memberships = await workspaces.list(session.user.id);
    const header = req.headers["x-glasscrm-workspace"];
    const requested = header === undefined ? undefined : z.uuid().parse(header);
    const workspace = requested
      ? memberships.find((item) => item.id === requested)
      : memberships[0];
    if (!workspace)
      return send(res, 403, {
        error: "You do not have access to this workspace",
      });
    if (pathname === "/api/session" && req.method === "GET")
      return send(res, 200, {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        role: role ?? "administrator",
        workspace,
        workspaces: memberships,
        members: await workspaces.members(workspace.id),
      });

    const canManage = workspace.role === "owner" || workspace.role === "admin";
    if (pathname === "/api/workspaces" && req.method === "POST") {
      if (!canManage)
        return send(res, 403, { error: "Workspace permission required" });
      const { name } = z
        .object({ name: z.string().trim().min(1).max(200) })
        .strict()
        .parse(await body(req));
      return send(res, 201, await workspaces.create(session.user.id, name));
    }
    if (pathname === "/api/team/invitations") {
      if (!canManage)
        return send(res, 403, { error: "Workspace permission required" });
      if (req.method === "GET")
        return send(res, 200, await onboarding.pending(workspace.id));
      if (req.method === "POST") {
        const input = z
          .object({
            email: accountEmail,
            role: z.enum(["admin", "member", "viewer"]),
          })
          .strict()
          .parse(await body(req));
        await onboarding.invite(
          {
            id: workspace.id,
            name: workspace.name,
            actor: session.user.id,
            role: input.role,
          },
          input.email,
        );
        return send(res, 200, await onboarding.pending(workspace.id));
      }
      if (req.method === "DELETE") {
        const { email } = z
          .object({ email: accountEmail })
          .strict()
          .parse(await body(req));
        await onboarding.revoke(workspace.id, session.user.id, email);
        return send(res, 200, await onboarding.pending(workspace.id));
      }
    }
    if (pathname === "/api/team" && req.method === "GET")
      return send(res, 200, await workspaces.members(workspace.id));
    if (pathname === "/api/team" && req.method === "PUT") {
      if (!canManage)
        return send(res, 403, { error: "Workspace permission required" });
      const input = z
        .object({
          email: z
            .email()
            .max(254)
            .transform((value) => value.toLowerCase()),
          role: z.enum(["admin", "member", "viewer"]).nullable(),
        })
        .strict()
        .parse(await body(req));
      await workspaces.setMember(
        workspace.id,
        session.user.id,
        input.email,
        input.role,
      );
      return send(res, 200, await workspaces.members(workspace.id));
    }
    if (req.method !== "GET" && workspace.role === "viewer")
      return send(res, 403, { error: "Workspace permission required" });
    if (pathname === "/api/settings" && req.method === "PUT" && !canManage)
      return send(res, 403, { error: "Workspace permission required" });
    const store = new Store(pool, workspace.id, session.user.id);
    async function checkAssignee(assigneeId: string | null | undefined) {
      if (
        assigneeId &&
        !(await workspaces.members(workspace!.id)).some(
          (member) => member.id === assigneeId && member.role !== "viewer",
        )
      )
        throw new Error("Select a teammate who can edit this workspace");
    }
    if (pathname === "/api/workspace" && req.method === "GET")
      return send(res, 200, await store.snapshot());
    if (pathname === "/api/settings" && req.method === "PUT") {
      await store.settings(settingsInput.parse(await body(req)));
      return send(res, 200, await store.snapshot());
    }
    if (pathname === "/api/tags" && req.method === "POST") {
      const input = z
        .object({ name: leadTagInput })
        .strict()
        .parse(await body(req));
      await store.createTag(input.name);
      return send(res, 200, await store.snapshot());
    }
    const booking = /^\/api\/bookings\/([a-f0-9-]{36})$/.exec(pathname);
    if (booking && (req.method === "GET" || req.method === "PUT")) {
      const leadId = z.uuid().parse(booking[1]);
      const bookingIntake = new Intake(
        pool,
        origin,
        process.env.BETTER_AUTH_SECRET!,
        workspace.id,
        session.user.id,
      );
      if (req.method === "GET")
        return send(res, 200, await bookingIntake.rescheduleSlots(leadId));
      const input = bookingChange.parse(await body(req));
      if (input.action !== "outcome" && input.email && !intakeMail.sender)
        throw new IntakeError(
          503,
          "Configure an email sender to notify the prospect.",
        );
      await bookingIntake.changeBooking(leadId, input);
      processIntakeMail();
      return send(res, 200, await store.snapshot());
    }
    const meeting = /^\/api\/bookings\/([a-f0-9-]{36})\/location$/.exec(
      pathname,
    );
    if (meeting && req.method === "PUT") {
      const input = z
        .object({ meeting: meetingInput, email: z.boolean() })
        .strict()
        .parse(await body(req));
      if (input.email && !intakeMail.sender)
        throw new IntakeError(
          503,
          "Configure an email sender to email updated joining details.",
        );
      await new Intake(
        pool,
        origin,
        process.env.BETTER_AUTH_SECRET!,
        workspace.id,
        session.user.id,
      ).updateMeeting(z.uuid().parse(meeting[1]), input.meeting, input.email);
      if (input.email) processIntakeMail();
      return send(res, 200, await store.snapshot());
    }
    if (pathname === "/api/leads/tags" && req.method === "PUT") {
      const input = z
        .object({
          ids: z
            .array(z.uuid())
            .min(1)
            .max(500)
            .transform((ids) => [...new Set(ids)]),
          tag: leadTagInput,
          operation: z.enum(["add", "remove"]),
        })
        .strict()
        .parse(await body(req));
      await store.tagLeads(input.ids, input.tag, input.operation);
      return send(res, 200, await store.snapshot());
    }
    if (pathname === "/api/leads/import" && req.method === "POST") {
      await store.importLeads(
        z
          .array(leadInput)
          .min(1)
          .max(500)
          .parse(await body(req, 1048576)),
      );
      return send(res, 200, await store.snapshot());
    }
    if (pathname === "/api/activities" && req.method === "POST") {
      const input = activityInput.parse(await body(req));
      if (["stage", "email", "qualification"].includes(input.kind))
        return send(res, 400, {
          error:
            "Stage, email, and qualification events are recorded automatically",
        });
      await checkAssignee(input.assigneeId);
      await store.addActivity(input);
      return send(res, 200, await store.snapshot());
    }
    const completion = /^\/api\/activities\/([a-f0-9-]{36})\/complete$/.exec(
      pathname,
    );
    if (completion && req.method === "PUT") {
      await store.completeActivity(z.uuid().parse(completion[1]));
      return send(res, 200, await store.snapshot());
    }
    const match = pathname.match(
      /^\/api\/(leads|deals)(?:\/([a-f0-9-]{36}))?$/,
    );
    if (match) {
      const kind = match[1] as "leads" | "deals";
      const id = match[2];
      const versionHeader = req.headers["x-glasscrm-record-version"];
      const version =
        versionHeader === undefined
          ? undefined
          : z.iso.datetime().parse(versionHeader);
      if ((req.method === "POST" && !id) || (req.method === "PUT" && id)) {
        const data = (kind === "leads" ? leadInput : dealInput).parse(
          await body(req),
        );
        await checkAssignee(data.assigneeId);
        await store.save(
          kind,
          data,
          id && z.uuid().parse(id),
          undefined,
          version,
        );
        return send(res, 200, await store.snapshot());
      }
      if (req.method === "DELETE" && id) {
        await store.remove(kind, z.uuid().parse(id), version);
        return send(res, 200, await store.snapshot());
      }
    }
    return send(res, 404, { error: "Not found" });
  } catch (error) {
    if (error instanceof IntakeError || error instanceof OnboardingError)
      return send(res, error.status, { error: error.message });
    if (error instanceof z.ZodError)
      return send(res, 400, {
        error: error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; "),
      });
    if (error instanceof URIError)
      return send(res, 400, { error: "Invalid URL" });
    if (error instanceof SyntaxError)
      return send(res, 400, { error: "Invalid JSON" });
    const message = error instanceof Error ? error.message : "";
    if (
      message ===
      "This record changed since you opened it. Refresh and try again."
    )
      return send(res, 409, { error: message });
    if (message === "Workspace permission required")
      return send(res, 403, { error: message });
    if (
      [
        "Record not found",
        "Select a teammate who can edit this workspace",
        "Select an existing lead",
        "One or more leads no longer exist",
        "A lead can have up to 20 tags",
        "Enter a reason before marking the deal lost",
        "Delete linked deals before deleting this lead",
        "JSON required",
        "Request too large",
      ].includes(message)
    )
      return send(res, message === "Record not found" ? 404 : 400, {
        error: message,
      });
    console.error(
      JSON.stringify({
        event: "request_failed",
        method: req.method,
        errorType: error instanceof Error ? error.name : "UnknownError",
        code:
          error &&
          typeof error === "object" &&
          "code" in error &&
          typeof error.code === "string" &&
          /^[A-Z0-9_]+$/.test(error.code)
            ? error.code
            : undefined,
      }),
    );
    return send(res, 500, { error: "Request failed. Try again." });
  }
}

let mailJob: Promise<void> | undefined;
let closing = false;
function processIntakeMail() {
  if (serverless || !intakeMail.sender || mailJob || closing) return;
  mailJob = intakeMail
    .process()
    .then(() => undefined)
    .catch(() => console.error("Unable to process the intake email queue"))
    .finally(() => {
      mailJob = undefined;
    });
}

async function start() {
  await migrate(pool, auth);
  await bootstrap(pool);
  const server = createServer(handleRequest);
  server.requestTimeout = 15000;
  server.headersTimeout = 15000;
  server.maxHeadersCount = 64;
  server.listen(port, process.env.CRM_HOST ?? "127.0.0.1", () =>
    console.log(`GlassCRM server listening on port ${port}`),
  );
  const mailTimer = intakeMail.sender
    ? setInterval(processIntakeMail, 15000)
    : undefined;
  mailTimer?.unref();
  const shutdown = () => {
    if (closing) return;
    closing = true;
    clearInterval(mailTimer);
    server.close(() => {
      void Promise.resolve(mailJob)
        .then(() => pool.end())
        .then(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

if (!serverless)
  void start().catch(async (error: unknown) => {
    console.error("GlassCRM startup failed", error);
    await pool.end();
    process.exitCode = 1;
  });
