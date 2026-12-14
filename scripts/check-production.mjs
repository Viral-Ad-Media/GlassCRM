const site = new URL(
  process.env.GLASSCRM_PRODUCTION_URL ?? "https://glass-crm-five.vercel.app",
);
if (site.protocol !== "https:" || site.origin !== site.href.slice(0, -1))
  throw new Error("Use an HTTPS GlassCRM production origin.");

const targets = [
  {
    path: "/",
    check: (response) =>
      response.headers.get("content-type")?.includes("text/html"),
  },
  {
    path: "/join",
    check: (response) =>
      response.headers.get("content-type")?.includes("text/html"),
  },
  {
    path: "/api/health",
    check: async (response) => (await response.json()).ok === true,
  },
  {
    path: "/api/ready",
    check: async (response) => (await response.json()).ok === true,
  },
  {
    path: "/api/public/signup",
    check: async (response) => {
      const config = await response.json();
      if (
        typeof config.signupEnabled !== "boolean" ||
        typeof config.invitationsEnabled !== "boolean"
      )
        return false;
      console.log(
        `Signup ${config.signupEnabled ? "enabled" : "closed"}, invitations ${config.invitationsEnabled ? "enabled" : "closed"}`,
      );
      return true;
    },
  },
];

const results = await Promise.all(
  targets.map(async ({ path, check }) => {
    const start = performance.now();
    try {
      const response = await fetch(new URL(path, site), {
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      const ok = response.status === 200 && (await check(response));
      console.log(
        `${ok ? "PASS" : "FAIL"} ${path} HTTP ${response.status} (${Math.round(performance.now() - start)} ms)`,
      );
      return ok;
    } catch {
      console.error(`FAIL ${path}: no valid response`);
      return false;
    }
  }),
);
if (results.some((result) => !result)) process.exitCode = 1;
