import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { transaction } from "./database.js";
import { Store } from "./store.js";
import {
  defaultSettings,
  defaultWorkspaceId,
  type WorkspaceMember,
  type WorkspaceRole,
  type WorkspaceSummary,
} from "../shared.js";

const memberships = `
  SELECT workspace_id, user_id, role FROM crm_memberships
  UNION ALL SELECT $1::uuid,user_id,'owner' FROM crm_administrator
  UNION ALL SELECT $1::uuid,user_id,'admin' FROM crm_superadmins s
    WHERE NOT EXISTS(SELECT 1 FROM crm_administrator a WHERE a.user_id=s.user_id)
  UNION ALL SELECT $1::uuid,user_id,'member' FROM crm_pilot_members p
    WHERE NOT EXISTS(SELECT 1 FROM crm_administrator a WHERE a.user_id=p.user_id)
      AND NOT EXISTS(SELECT 1 FROM crm_superadmins s WHERE s.user_id=p.user_id)
      AND NOT EXISTS(SELECT 1 FROM crm_memberships m WHERE m.workspace_id=$1 AND m.user_id=p.user_id)
`;

export class Workspaces {
  constructor(private pool: Pool) {}

  async list(userId: string) {
    const result = await this.pool.query<WorkspaceSummary>(
      `SELECT m.workspace_id AS id, s.data->>'workspaceName' AS name, m.role
       FROM (${memberships}) m JOIN crm_settings s ON s.workspace_id=m.workspace_id
       WHERE m.user_id=$2 ORDER BY (m.workspace_id=$1) DESC, name,m.workspace_id`,
      [defaultWorkspaceId, userId],
    );
    return result.rows;
  }

  async create(userId: string, name: string, client?: PoolClient) {
    const id = randomUUID();
    if (!client)
      return transaction(this.pool, (scoped): Promise<WorkspaceSummary> =>
        this.create(userId, name, scoped),
      );
    {
      await client.query("INSERT INTO crm_workspaces(id) VALUES($1)", [id]);
      await client.query(
        "INSERT INTO crm_settings(id,workspace_id,data) VALUES(1,$1,$2)",
        [id, { ...defaultSettings, workspaceName: name, onboarded: true }],
      );
      await client.query(
        "INSERT INTO crm_memberships(workspace_id,user_id,role) VALUES($1,$2,'owner')",
        [id, userId],
      );
      await new Store(this.pool, id, userId).event("Created workspace", client);
      return { id, name, role: "owner" } satisfies WorkspaceSummary;
    }
  }

  async members(workspaceId: string) {
    const result = await this.pool.query<WorkspaceMember>(
      `SELECT u.id,u.name,u.email,m.role FROM (${memberships}) m
       JOIN "user" u ON u.id=m.user_id WHERE m.workspace_id=$2
       ORDER BY lower(u.name),u.id`,
      [defaultWorkspaceId, workspaceId],
    );
    return result.rows;
  }

  async checkInviteAccess(
    client: PoolClient,
    workspaceId: string,
    actorId: string,
    role: "admin" | "member" | "viewer",
  ) {
    await client.query("SELECT id FROM crm_workspaces WHERE id=$1 FOR UPDATE", [
      workspaceId,
    ]);
    const result = await client.query<{ role: WorkspaceRole }>(
      `SELECT role FROM (${memberships}) m WHERE workspace_id=$2 AND user_id=$3`,
      [defaultWorkspaceId, workspaceId, actorId],
    );
    const actor = result.rows[0]?.role;
    if (actor !== "owner" && !(actor === "admin" && role !== "admin"))
      throw new Error("Workspace permission required");
  }

  async joinFromInvite(
    client: PoolClient,
    workspaceId: string,
    userId: string,
    role: "admin" | "member" | "viewer",
  ) {
    const existing = await client.query(
      `SELECT 1 FROM (${memberships}) m WHERE workspace_id=$2 AND user_id=$3`,
      [defaultWorkspaceId, workspaceId, userId],
    );
    if (existing.rowCount) return;
    await client.query(
      "INSERT INTO crm_memberships(workspace_id,user_id,role) VALUES($1,$2,$3)",
      [workspaceId, userId, role],
    );
    await new Store(this.pool, workspaceId, userId).event(
      "Accepted workspace invitation",
      client,
    );
  }
  async setMember(
    workspaceId: string,
    actorId: string,
    email: string,
    role: Exclude<WorkspaceRole, "owner"> | null,
  ) {
    return transaction(this.pool, async (client) => {
      await client.query(
        "SELECT id FROM crm_workspaces WHERE id=$1 FOR UPDATE",
        [workspaceId],
      );
      const actor = (
        await client.query<{ role: WorkspaceRole }>(
          `SELECT role FROM (${memberships}) m WHERE workspace_id=$2 AND user_id=$3`,
          [defaultWorkspaceId, workspaceId, actorId],
        )
      ).rows[0]?.role;
      if (actor !== "owner" && actor !== "admin")
        throw new Error("Workspace permission required");
      const target = (
        await client.query<{ id: string; role: WorkspaceRole | null }>(
          `SELECT u.id,m.role FROM "user" u LEFT JOIN (${memberships}) m
           ON m.user_id=u.id AND m.workspace_id=$2 WHERE lower(u.email)=$3`,
          [defaultWorkspaceId, workspaceId, email],
        )
      ).rows[0];
      if (!target || (!role && !target.role))
        throw new Error("Record not found");
      if (
        target.id === actorId ||
        target.role === "owner" ||
        (actor === "admin" && (role === "admin" || target.role === "admin"))
      )
        throw new Error("Workspace permission required");
      if (workspaceId === defaultWorkspaceId) {
        const platformAdmin = await client.query(
          "SELECT 1 FROM crm_superadmins WHERE user_id=$1",
          [target.id],
        );
        if (platformAdmin.rowCount)
          throw new Error("Workspace permission required");
      }
      if (role) {
        await client.query(
          `INSERT INTO crm_memberships(workspace_id,user_id,role) VALUES($1,$2,$3)
           ON CONFLICT(workspace_id,user_id) DO UPDATE SET role=excluded.role`,
          [workspaceId, target.id, role],
        );
      } else {
        await client.query(
          "DELETE FROM crm_memberships WHERE workspace_id=$1 AND user_id=$2",
          [workspaceId, target.id],
        );
        if (workspaceId === defaultWorkspaceId)
          await client.query("DELETE FROM crm_pilot_members WHERE user_id=$1", [
            target.id,
          ]);
      }
      await new Store(this.pool, workspaceId, actorId).event(
        role
          ? `Set ${email} workspace role to ${role}`
          : `Removed ${email} from workspace`,
        client,
      );
    });
  }
}
