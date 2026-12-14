import { spawn } from "node:child_process";
import { z } from "zod";
import { resendSender } from "./intake-mail.js";

export function accountMail() {
  const address = process.env.CRM_ACCOUNT_EMAIL_FROM;
  if (address && process.env.CRM_SENDMAIL_PATH) {
    const from = z.email().parse(address);
    return async (
      _id: string,
      email: string,
      subject: string,
      text: string,
    ) => {
      await sendmail(from, email, subject, text);
    };
  }
  const sender = resendSender(address);
  if (!sender) return undefined;
  return async (
    id: string,
    email: string,
    subject: string,
    message: string,
  ) => {
    if (!("providerId" in (await sender({ id, email, subject, message }))))
      throw new Error("Account email delivery failed");
  };
}

export async function sendmail(
  sender: string,
  recipient: string,
  subject: string,
  text: string,
) {
  const message = [
    `From: ${sender}`,
    `To: ${recipient}`,
    `Subject: ${subject}`,
    "Content-Type: text/plain; charset=UTF-8",
    "",
    text,
    "",
  ].join("\r\n");
  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      process.env.CRM_SENDMAIL_PATH ?? "/usr/sbin/sendmail",
      ["-i", "-t"],
      { stdio: ["pipe", "ignore", "ignore"], timeout: 10000 },
    );
    child.once("error", reject);
    child.once("close", (code) =>
      code === 0 ? resolve() : reject(new Error("Mail delivery failed")),
    );
    child.stdin.once("error", reject);
    child.stdin.end(message);
  });
}
