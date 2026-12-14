import { writeFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { database, testSecret } from "./helpers.js";
const db = await database();
const accountMailbox = process.env.GLASSCRM_TEST_ACCOUNT_MAIL;
const sendmail = join(db.dir, "capture-account-mail");
if (accountMailbox) {
  await writeFile(
    sendmail,
    '#!/bin/sh\ncat > "$GLASSCRM_TEST_ACCOUNT_MAIL"\n',
    { mode: 0o700 },
  );
}
const server = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
  env: {
    ...process.env,
    DATABASE_URL: db.connectionString,
    BETTER_AUTH_SECRET: testSecret,
    CRM_ORIGIN: `http://127.0.0.1:${process.env.GLASSCRM_TEST_FRONTEND_PORT ?? 3000}`,
    CRM_ADMIN_EMAIL: "browser@example.com",
    CRM_ADMIN_PASSWORD: "browser-test-password",
    PORT: process.env.GLASSCRM_TEST_API_PORT ?? "3001",
    NODE_ENV: "test",
    ...(accountMailbox && {
      CRM_ACCOUNT_EMAIL_FROM: "accounts@example.com",
      CRM_SENDMAIL_PATH: sendmail,
      CRM_PUBLIC_SIGNUP: "true",
      CRM_TERMS_URL: "https://example.com/terms",
      CRM_PRIVACY_URL: "https://example.com/privacy",
    }),
  },
  stdio: "inherit",
});
let stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  server.kill("SIGTERM");
  await new Promise<void>((resolve) => {
    if (server.exitCode !== null) resolve();
    else server.once("exit", () => resolve());
  });
  await db.close();
  if (accountMailbox) await unlink(accountMailbox).catch(() => undefined);
  process.exit(0);
};
process.on("SIGTERM", () => void stop());
process.on("SIGINT", () => void stop());
server.once("exit", () => {
  if (!stopping) void stop();
});
