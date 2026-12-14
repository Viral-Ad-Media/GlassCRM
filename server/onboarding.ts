import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import type { Pool, PoolClient } from "pg";
import { transaction } from "./database.js";
import { accountMail } from "./account-email.js";
import { Workspaces } from "./workspaces.js";

type InviteRole = "admin" | "member" | "viewer";
type Link = {
  bucket: string;
  email: string;
  workspace_id: string | null;
  role: InviteRole | null;
  invited_by: string | null;
};
type Completion = {
  token: string;
  name?: string;
  password?: string;
  workspaceName?: string;
  accepted?: boolean;
};

export class OnboardingError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const publicLink = z.url({ protocol: /^https?$/ });
export class Onboarding {
  private readonly send = accountMail();
  private readonly terms = publicLink.safeParse(process.env.CRM_TERMS_URL);
  private readonly privacy = publicLink.safeParse(process.env.CRM_PRIVACY_URL);
  constructor(
    private pool: Pool,
    private origin: string,
    private workspaces: Workspaces,
  ) {}

  get configuration() {
    const terms = this.terms.data;
    const privacy = this.privacy.data;
    const legalConfigured = Boolean(
      terms &&
      privacy &&
      (process.env.NODE_ENV !== "production" ||
        (terms.startsWith("https://") && privacy.startsWith("https://"))),
    );
    return {
      signupEnabled:
        process.env.CRM_PUBLIC_SIGNUP === "true" &&
        Boolean(this.send) &&
        legalConfigured,
      invitationsEnabled: Boolean(this.send),
      terms,
      privacy,
    };
  }

  private async user(client: Pool | PoolClient, email: string) {
    return (
      await client.query<{ id: string }>(
        'SELECT id FROM "user" WHERE lower(email)=$1',
        [email],
      )
    ).rows[0];
  }

  private async issue(
    email: string,
    workspace?: { id: string; name: string; actor: string; role: InviteRole },
  ) {
    const sender = this.send;
    if (!sender)
      throw new OnboardingError(503, "Account email is currently unavailable.");
    const bucket = workspace
      ? `invite:${workspace.id}:${email}`
      : `signup:${email}`;
    const token = randomBytes(32).toString("base64url");
    const digest = hash(token);
    const queued = await transaction(this.pool, async (client) => {
      if (workspace) {
        await this.workspaces.checkInviteAccess(
          client,
          workspace.id,
          workspace.actor,
          workspace.role,
        );
        const volume = await client.query(
          "SELECT 1 FROM crm_account_links WHERE workspace_id=$1 AND created_at>now()-interval '1 hour' LIMIT 60",
          [workspace.id],
        );
        if ((volume.rowCount ?? 0) >= 60)
          throw new OnboardingError(
            429,
            "Too many workspace invitations. Try again later.",
          );
      } else {
        await client.query("SELECT pg_advisory_xact_lock(62449760)");
        if (await this.user(client, email)) return false;
        const volume = await client.query(
          "SELECT 1 FROM crm_account_links WHERE workspace_id IS NULL AND created_at>now()-interval '1 hour' LIMIT 60",
        );
        if ((volume.rowCount ?? 0) >= 60) return false;
      }
      await client.query(
        "DELETE FROM crm_account_links WHERE expires_at<now()-interval '1 day'",
      );
      const result = await client.query(
        `INSERT INTO crm_account_links(bucket,token_hash,email,workspace_id,role,invited_by,expires_at)
         VALUES($1,$2,$3,$4,$5,$6,now()+interval '1 hour')
         ON CONFLICT(bucket) DO UPDATE SET token_hash=excluded.token_hash, role=excluded.role,
           invited_by=excluded.invited_by, expires_at=excluded.expires_at, created_at=now()
         WHERE crm_account_links.created_at<=now()-interval '1 minute'`,
        [
          bucket,
          digest,
          email,
          workspace?.id ?? null,
          workspace?.role ?? null,
          workspace?.actor ?? null,
        ],
      );
      return !!result.rowCount;
    });
    if (!queued) return;
    const link = new URL("/join", this.origin);
    link.hash = token;
    try {
      await sender(
        digest,
        email,
        workspace
          ? "Your GlassCRM workspace invitation"
          : "Verify your GlassCRM email",
        [
          workspace
            ? `You were invited to join ${workspace.name} as a ${workspace.role}.`
            : "Verify your email to create your GlassCRM workspace.",
          link.href,
          "This link expires in one hour. If you weren’t expecting it, you can ignore this message.",
        ].join("\n\n"),
      );
    } catch {
      await this.pool.query(
        "DELETE FROM crm_account_links WHERE token_hash=$1",
        [digest],
      );
      if (workspace)
        throw new OnboardingError(
          502,
          "The invitation email could not be sent. Try again shortly.",
        );
      console.error("GlassCRM signup email delivery failed");
    }
  }

  async start(email: string) {
    if (!this.configuration.signupEnabled)
      throw new OnboardingError(503, "Public signup is currently unavailable.");
    await this.issue(email);
  }

  async invite(
    workspace: { id: string; name: string; actor: string; role: InviteRole },
    email: string,
  ) {
    await this.issue(email, workspace);
  }

  async revoke(workspaceId: string, actor: string, email: string) {
    await transaction(this.pool, async (client) => {
      const link = await client.query<{ role: InviteRole }>(
        "SELECT role FROM crm_account_links WHERE workspace_id=$1 AND email=$2",
        [workspaceId, email],
      );
      if (!link.rows[0]) return;
      await this.workspaces.checkInviteAccess(
        client,
        workspaceId,
        actor,
        link.rows[0].role,
      );
      await client.query(
        "DELETE FROM crm_account_links WHERE workspace_id=$1 AND email=$2 AND role=$3",
        [workspaceId, email, link.rows[0].role],
      );
    });
  }

  async pending(workspaceId: string) {
    const result = await this.pool.query<{
      email: string;
      role: InviteRole;
      expiresAt: Date;
    }>(
      'SELECT email,role,expires_at AS "expiresAt" FROM crm_account_links WHERE workspace_id=$1 AND expires_at>now() ORDER BY created_at DESC',
      [workspaceId],
    );
    return result.rows;
  }

  private async load(
    client: Pool | PoolClient,
    token: string,
    forUpdate = false,
  ) {
    const item = (
      await client.query<Link>(
        `SELECT bucket,email,workspace_id,role,invited_by FROM crm_account_links
       WHERE token_hash=$1 AND expires_at>now() ${forUpdate ? "FOR UPDATE" : ""}`,
        [hash(token)],
      )
    ).rows[0];
    if (!item)
      throw new OnboardingError(
        404,
        "This link has expired or already been used.",
      );
    return item;
  }

  async inspect(token: string) {
    const link = await this.load(this.pool, token);
    if (!link.workspace_id && !this.configuration.signupEnabled)
      throw new OnboardingError(503, "Public signup is currently unavailable.");
    return {
      email: link.email,
      invited: Boolean(link.workspace_id),
      existing: Boolean(await this.user(this.pool, link.email)),
      ...this.configuration,
    };
  }

  async finish(input: Completion) {
    const pending = await this.load(this.pool, input.token);
    const create = !(await this.user(this.pool, pending.email));
    const password =
      create && input.password ? await hashPassword(input.password) : undefined;
    return transaction(this.pool, async (client) => {
      if (pending.workspace_id && pending.invited_by && pending.role)
        await this.workspaces.checkInviteAccess(
          client,
          pending.workspace_id,
          pending.invited_by,
          pending.role,
        );
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtextextended($1,6513))",
        [pending.email],
      );
      const link = await this.load(client, input.token, true);
      const config = this.configuration;
      if (!link.workspace_id && !config.signupEnabled)
        throw new OnboardingError(
          503,
          "Public signup is currently unavailable.",
        );
      let user = await this.user(client, link.email);
      let workspaceId = link.workspace_id;
      if (!user) {
        if (
          !password ||
          !input.name ||
          (!link.workspace_id && !input.workspaceName) ||
          (config.terms && config.privacy && !input.accepted)
        )
          throw new OnboardingError(
            400,
            "Complete the required account information.",
          );
        user = { id: randomUUID() };
        await client.query(
          'INSERT INTO "user"(id,name,email,"emailVerified","createdAt","updatedAt") VALUES($1,$2,$3,true,now(),now())',
          [user.id, input.name, link.email],
        );
        await client.query(
          'INSERT INTO account(id,"accountId","providerId","userId",password,"createdAt","updatedAt") VALUES($1,$2,\'credential\',$2,$3,now(),now())',
          [randomUUID(), user.id, password],
        );
        if (input.accepted)
          await client.query(
            "INSERT INTO crm_signup_acceptances(user_id,terms_url,privacy_url) VALUES($1,$2,$3)",
            [user.id, config.terms ?? null, config.privacy ?? null],
          );
        if (!link.workspace_id && input.workspaceName)
          workspaceId = (
            await this.workspaces.create(user.id, input.workspaceName, client)
          ).id;
      }
      if (link.workspace_id && link.role)
        await this.workspaces.joinFromInvite(
          client,
          link.workspace_id,
          user.id,
          link.role,
        );

      await client.query("DELETE FROM crm_account_links WHERE bucket=$1", [
        link.bucket,
      ]);
      return { workspaceId };
    });
  }
}
