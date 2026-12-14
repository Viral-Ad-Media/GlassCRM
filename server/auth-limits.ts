import { createHmac } from "node:crypto";
import { APIError, createAuthMiddleware } from "better-auth/api";
import type { Pool } from "pg";
import { z } from "zod";

const emailInput = z.email().max(254);
const rules = {
  "/sign-in/email": 10,
  "/request-password-reset": 5,
} as const;
const windowSeconds = 15 * 60;

export function accountRateLimit(pool: Pool, secret: string) {
  let nextCleanup = 0;
  return createAuthMiddleware(async (context) => {
    const path = context.path;
    if (!Object.hasOwn(rules, path)) return;
    const limit = rules[path as keyof typeof rules];
    const value: unknown = context.body?.email;
    if (typeof value !== "string") return;
    const email = emailInput.safeParse(value.trim().toLowerCase());
    if (!email.success) return;
    const bucket = createHmac("sha256", secret)
      .update(`glasscrm-auth-limit:${path}:${email.data}`)
      .digest("hex");
    if (Date.now() >= nextCleanup) {
      nextCleanup = Date.now() + 15 * 60 * 1000;
      await pool.query("DELETE FROM crm_auth_limits WHERE expires_at <= now()");
    }
    const result = await pool.query<{ attempts: number; retry_after: number }>(
      `INSERT INTO crm_auth_limits(bucket,attempts,expires_at)
       VALUES($1,1,now()+$2*interval '1 second')
       ON CONFLICT(bucket) DO UPDATE SET
         attempts=CASE WHEN crm_auth_limits.expires_at <= now() THEN 1
           ELSE least(crm_auth_limits.attempts+1,$3::int+1) END,
         expires_at=CASE WHEN crm_auth_limits.expires_at <= now()
           THEN excluded.expires_at ELSE crm_auth_limits.expires_at END
       RETURNING attempts,greatest(1,ceil(extract(epoch FROM expires_at-now())))::int AS retry_after`,
      [bucket, windowSeconds, limit],
    );
    const current = result.rows[0]!;
    if (current.attempts > limit)
      throw new APIError(
        "TOO_MANY_REQUESTS",
        {
          message: "Too many attempts for this email. Try again shortly.",
        },
        { "Retry-After": String(current.retry_after) },
      );
  });
}
