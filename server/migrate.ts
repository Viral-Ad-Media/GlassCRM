import { readFile } from "node:fs/promises";
import { getMigrations } from "better-auth/db/migration";
import type { Pool } from "pg";
import type { Auth } from "./auth.js";
import { defaultSettings } from "../shared.js";
export async function migrate(pool: Pool, auth: Auth) {
  const lock = await pool.connect();
  try {
    await lock.query("BEGIN");
    try {
      await lock.query("SELECT pg_advisory_xact_lock(62449751)");
      const plan = await getMigrations(auth.options);
      const sql = await plan.compileMigrations();
      if (sql.trim()) await lock.query(sql);
      for (const file of [
        "001-crm.sql",
        "002-superadmins.sql",
        "003-workflow.sql",
        "004-intake.sql",
        "005-qualification.sql",
        "006-tag-library.sql",
        "007-meeting-details.sql",
        "008-workspaces.sql",
        "009-meeting-lifecycle.sql",
        "010-workspace-policies.sql",
        "011-account-onboarding.sql",
        "012-account-rate-limits.sql",
      ]) {
        await lock.query(
          await readFile(
            new URL(`../migrations/${file}`, import.meta.url),
            "utf8",
          ),
        );
      }
      await lock.query(
        "INSERT INTO crm_settings(id,data) VALUES(1,$1) ON CONFLICT(workspace_id) DO NOTHING",
        [defaultSettings],
      );
      await lock.query("COMMIT");
    } catch (error) {
      await lock.query("ROLLBACK");
      throw error;
    }
  } finally {
    lock.release();
  }
}
