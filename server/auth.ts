import { betterAuth } from "better-auth";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Pool } from "pg";
import { accountRateLimit } from "./auth-limits.js";
import { resetEmail } from "./reset-email.js";
const scrypt = promisify(scryptCallback);
export function createAuth(
  pool: Pool,
  origin: string,
  secret = process.env.BETTER_AUTH_SECRET,
  strictResetDelivery = false,
) {
  if (!secret || secret.length < 32)
    throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters");
  return betterAuth({
    appName: "GlassCRM",
    database: pool,
    baseURL: origin,
    basePath: "/api/auth",
    secret,
    trustedOrigins: [origin],
    hooks: { before: accountRateLimit(pool, secret) },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      sendResetPassword: resetEmail(origin, strictResetDelivery),
      resetPasswordTokenExpiresIn: 1800,
      revokeSessionsOnPasswordReset: true,
      minPasswordLength: 12,
      maxPasswordLength: 1024,
      password: {
        hash: hashPassword,
        verify: async ({ hash, password }) => {
          if (hash.startsWith("legacy:")) {
            const match = /^legacy:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(hash);
            if (!match) return false;
            const actual = (await scrypt(password, match[1]!, 64)) as Buffer;
            return timingSafeEqual(actual, Buffer.from(match[2]!, "hex"));
          }
          return verifyPassword({ hash, password });
        },
      },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => ({
            data: {
              ...session,
              expiresAt: new Date(
                Math.min(
                  session.expiresAt.getTime(),
                  Date.now() + 8 * 3600 * 1000,
                ),
              ),
            },
          }),
        },
      },
    },
    session: {
      expiresIn: 8 * 3600,
      updateAge: 3600,
      cookieCache: { enabled: false },
    },
    advanced: {
      defaultCookieAttributes: { sameSite: "strict" },
      database: { validateSchema: false },
      useSecureCookies: process.env.NODE_ENV === "production",
      ipAddress: { ipAddressHeaders: ["x-glasscrm-client-ip"] },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 120,
      customRules: {
        "/sign-in/email": { window: 60, max: 60 },
        "/request-password-reset": { window: 60, max: 30 },
      },
    },
    user: { changeEmail: { enabled: false }, deleteUser: { enabled: false } },
  });
}
export type Auth = ReturnType<typeof createAuth>;
