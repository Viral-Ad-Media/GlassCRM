import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { transaction, workspaceTransaction } from "../server/database.js";
import { Onboarding, OnboardingError } from "../server/onboarding.js";
import { Store } from "../server/store.js";
import { Workspaces } from "../server/workspaces.js";
import { database } from "./helpers.js";

test("single-use email verification creates an isolated workspace and invitations grant only their selected role", async (t) => {
  const db = await database();
  try {
    const sender = join(db.dir, "send-account-mail");
    const mailbox = join(db.dir, "account-mail.txt");
    await writeFile(
      sender,
      '#!/bin/sh\ncat > "$GLASSCRM_TEST_ACCOUNT_MAIL"\n',
      { mode: 0o700 },
    );
    for (const [key, value] of Object.entries({
      CRM_ACCOUNT_EMAIL_FROM: "accounts@example.com",
      CRM_SENDMAIL_PATH: sender,
      GLASSCRM_TEST_ACCOUNT_MAIL: mailbox,
      CRM_PUBLIC_SIGNUP: "true",
      CRM_TERMS_URL: "https://example.com/terms",
      CRM_PRIVACY_URL: "https://example.com/privacy",
    })) {
      const previous = process.env[key];
      process.env[key] = value;
      t.after(() => {
        if (previous === undefined) delete process.env[key];
        else process.env[key] = previous;
      });
    }
    const workspaces = new Workspaces(db.pool);
    const onboarding = new Onboarding(
      db.pool,
      "http://localhost:3000",
      workspaces,
    );
    const readToken = async (email: string) => {
      const message = await readFile(mailbox, "utf8");
      assert.ok(message.includes(`To: ${email}`));
      const token = message.match(/\/join#([A-Za-z0-9_-]{43})/)?.[1];
      assert.ok(token);
      return token;
    };

    const ownerEmail = "new-owner@example.com";
    await onboarding.start(ownerEmail);
    const token = await readToken(ownerEmail);
    assert.equal(
      (
        await db.pool.query('SELECT id FROM "user" WHERE email=$1', [
          ownerEmail,
        ])
      ).rowCount,
      0,
    );
    assert.equal((await onboarding.inspect(token)).invited, false);
    const signup = {
      token,
      name: "New Owner",
      password: "new-owner-test-password",
      workspaceName: "New Agency",
    };
    await assert.rejects(
      onboarding.finish(signup),
      (error) => error instanceof OnboardingError && error.status === 400,
    );
    const results = await Promise.allSettled([
      onboarding.finish({ ...signup, accepted: true }),
      onboarding.finish({ ...signup, accepted: true }),
    ]);
    assert.equal(
      results.filter((result) => result.status === "fulfilled").length,
      1,
    );
    const completed = results.find((result) => result.status === "fulfilled");
    assert.ok(completed?.value.workspaceId);
    const workspaceId = completed.value.workspaceId;
    const signedIn = await db.auth.api.signInEmail({
      body: { email: ownerEmail, password: signup.password },
    });
    assert.equal(signedIn.user.emailVerified, true);
    assert.deepEqual(await workspaces.list(signedIn.user.id), [
      { id: workspaceId, name: "New Agency", role: "owner" },
    ]);

    const invite = {
      id: workspaceId,
      name: "New Agency",
      actor: signedIn.user.id,
      role: "viewer",
    } as const;
    const email = "viewer@example.com";
    await onboarding.invite(invite, email);
    const inviteToken = await readToken(email);
    assert.equal((await onboarding.pending(workspaceId))[0]?.role, "viewer");
    assert.equal((await onboarding.inspect(inviteToken)).invited, true);
    const viewerPassword = "viewer-test-password-123";
    await onboarding.finish({
      token: inviteToken,
      name: "Viewer",
      password: viewerPassword,
      accepted: true,
    });
    assert.equal((await onboarding.pending(workspaceId)).length, 0);
    await assert.rejects(
      onboarding.inspect(inviteToken),
      (error) => error instanceof OnboardingError && error.status === 404,
    );
    const viewer = await db.auth.api.signInEmail({
      body: { email, password: viewerPassword },
    });
    assert.deepEqual(await workspaces.list(viewer.user.id), [
      { id: workspaceId, name: "New Agency", role: "viewer" },
    ]);
    await assert.rejects(
      onboarding.invite(
        { ...invite, actor: viewer.user.id },
        "other@example.com",
      ),
      /Workspace permission required/,
    );
    await onboarding.invite({ ...invite, role: "admin" }, email);
    const revokeToken = await readToken(email);
    await onboarding.revoke(workspaceId, signedIn.user.id, email);
    await assert.rejects(
      onboarding.inspect(revokeToken),
      (error) => error instanceof OnboardingError && error.status === 404,
    );

    const other = await workspaces.create(signedIn.user.id, "Second Agency");
    const data = {
      name: "Lead",
      company: "Acme",
      email: "person@example.com",
      status: "New",
      value: 1,
    } as const;
    const first = await new Store(db.pool, workspaceId).save("leads", data);
    const second = await new Store(db.pool, other.id).save("leads", data);
    await workspaceTransaction(db.pool, workspaceId, async (client) => {
      assert.deepEqual((await client.query("SELECT id FROM crm_leads")).rows, [
        { id: first.id },
      ]);
      assert.equal(
        (
          await client.query("UPDATE crm_leads SET data=data WHERE id=$1", [
            second.id,
          ])
        ).rowCount,
        0,
      );
      assert.equal(
        (await client.query("DELETE FROM crm_leads WHERE id=$1", [second.id]))
          .rowCount,
        0,
      );
      assert.equal(
        (
          await client.query(
            "SELECT * FROM crm_settings WHERE workspace_id=$1",
            [other.id],
          )
        ).rowCount,
        0,
      );
    });
    await assert.rejects(
      workspaceTransaction(db.pool, workspaceId, (client) =>
        client.query(
          "INSERT INTO crm_leads(id,created_at,data,workspace_id) VALUES($1,now(),'{}',$2)",
          [randomUUID(), other.id],
        ),
      ),
      (error: unknown) => (error as { code?: string }).code === "42501",
    );
    await transaction(db.pool, async (client) => {
      await client.query("SET LOCAL ROLE glasscrm_workspace");
      assert.equal(
        (await client.query("SELECT id FROM crm_leads")).rowCount,
        0,
      );
    });
    assert.equal(
      (await new Store(db.pool, other.id).snapshot()).leads[0]?.id,
      second.id,
    );
  } finally {
    await db.close();
  }
});
