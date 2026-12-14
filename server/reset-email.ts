import { createHash } from "node:crypto";
import { accountMail, sendmail } from "./account-email.js";
import { z } from "zod";

export function resetEmail(origin: string, strictDelivery: boolean) {
  const from = process.env.CRM_RESET_EMAIL_FROM;
  const fallback = accountMail();
  if (!from && !fallback) return undefined;
  const sender = from ? z.email().parse(from) : undefined;
  return async ({
    user,
    token,
  }: {
    user: { email: string };
    token: string;
  }) => {
    const recipient = z.email().parse(user.email);
    const link = new URL("/login", origin);
    link.searchParams.set("token", token);
    const message = [
      "Use this link within 30 minutes to reset your GlassCRM password:",
      link.href,
      "",
      "If you did not request this, you can ignore this email.",
    ].join("\n");
    try {
      if (sender) {
        await sendmail(
          sender,
          recipient,
          "Reset your GlassCRM password",
          message,
        );
      } else if (fallback) {
        await fallback(
          createHash("sha256").update(token).digest("hex"),
          recipient,
          "Reset your GlassCRM password",
          message,
        );
      }
    } catch {
      if (strictDelivery)
        throw new Error(
          "Mail delivery failed. Check the configured mail transport and retry.",
        );
      // Keep the response identical for known and unknown accounts.
      console.error("GlassCRM password reset email delivery failed");
    }
  };
}
