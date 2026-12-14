import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { Store } from "../server/store.js";
import { database, testSecret } from "./helpers.js";

const run = promisify(execFile);

test("an invited pilot uses a one-time password link and gains workspace access", async () => {
  const db = await database();
  const origin = "http://localhost:3000";
  const invitee = "pilot@example.com";
  try {
    const transport = join(db.dir, "mail-transport");
    const message = join(db.dir, "message.txt");
    await writeFile(transport, '#!/bin/sh\ncat > "$GLASSCRM_TEST_MAIL"\n', {
      mode: 0o700,
    });
    const { rows } = await db.pool.query(
      'INSERT INTO "user"(id,name,email,"emailVerified","createdAt","updatedAt") VALUES($1,$2,$3,false,now(),now()) RETURNING id',
      ["pilot-test-owner", "Workspace owner", "owner@example.com"],
    );
    await db.pool.query(
      "INSERT INTO crm_administrator(id,user_id) VALUES(1,$1)",
      [rows[0].id],
    );
    await run(
      process.execPath,
      ["--import", "tsx", "server/invite.ts", invitee],
      {
        env: {
          ...process.env,
          NODE_ENV: "test",
          DATABASE_URL: db.connectionString,
          BETTER_AUTH_SECRET: testSecret,
          CRM_ORIGIN: origin,
          CRM_RESET_EMAIL_FROM: "accounts@example.com",
          CRM_SENDMAIL_PATH: transport,
          GLASSCRM_TEST_MAIL: message,
        },
      },
    );
    const mail = await readFile(message, "utf8");
    assert.match(mail, /To: pilot@example.com/);
    const link = mail.match(
      /http:\/\/localhost:3000\/login\?token=[\w-]+/,
    )?.[0];
    assert.ok(link);
    const token = new URL(link).searchParams.get("token")!;
    const password = "pilot-test-password-123";
    await db.auth.api.resetPassword({ body: { token, newPassword: password } });
    await assert.rejects(
      db.auth.api.resetPassword({
        body: { token, newPassword: "replayed-test-password" },
      }),
    );
    const session = await db.auth.api.signInEmail({
      body: { email: invitee, password },
    });
    assert.equal(
      await new Store(db.pool).role(session.user.id),
      "administrator",
    );
  } finally {
    await db.close();
  }
});
