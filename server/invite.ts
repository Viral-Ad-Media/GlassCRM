import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import { transaction } from "./database.js";
import { migrate } from "./migrate.js";
import { runtime } from "./runtime.js";

async function invite() {
  const email = z.email().parse(process.argv[2]?.trim().toLowerCase());
  if (!process.env.CRM_RESET_EMAIL_FROM)
    throw new Error(
      "Configure CRM_RESET_EMAIL_FROM and the mail transport before sending invitations.",
    );
  const { auth, origin, pool } = runtime(true);
  try {
    await migrate(pool, auth);
    const hash = await hashPassword(randomBytes(48).toString("base64url"));
    await transaction(pool, async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(62449754)");
      if (
        !(await client.query("SELECT 1 FROM crm_administrator WHERE id=1"))
          .rowCount
      )
        throw new Error(
          "Start GlassCRM once to initialize the workspace before inviting a member.",
        );
      const existing = (
        await client.query<{ id: string; member: boolean }>(
          'SELECT u.id, p.user_id IS NOT NULL AS member FROM "user" u LEFT JOIN crm_pilot_members p ON p.user_id=u.id WHERE lower(u.email)=$1',
          [email],
        )
      ).rows[0];
      if (existing) {
        if (!existing.member)
          throw new Error("That email already belongs to an existing account.");
        const active = await client.query(
          'SELECT 1 FROM session WHERE "userId"=$1 AND "expiresAt">now() LIMIT 1',
          [existing.id],
        );
        if (active.rowCount)
          throw new Error(
            "This member already has an active session. Use password recovery.",
          );
        return;
      }
      const id = randomUUID();
      await client.query(
        'INSERT INTO "user"(id,name,email,"emailVerified","createdAt","updatedAt") VALUES($1,$2,$3,false,now(),now())',
        [id, email, email],
      );
      await client.query(
        'INSERT INTO account(id,"accountId","providerId","userId",password,"createdAt","updatedAt") VALUES($1,$2,$3,$2,$4,now(),now())',
        [randomUUID(), id, "credential", hash],
      );
      await client.query("INSERT INTO crm_pilot_members(user_id) VALUES($1)", [
        id,
      ]);
    });
    await auth.api.requestPasswordReset({
      body: { email, redirectTo: `${origin}/login` },
    });
    console.log("Pilot invitation submitted to the mail transport.");
  } finally {
    await pool.end();
  }
}

try {
  await invite();
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Unable to send invitation",
  );
  process.exitCode = 1;
}
