import { randomUUID } from "node:crypto";
import type { Pool, PoolClient, QueryResultRow } from "pg";
import { workspaceTransaction } from "./database.js";
import {
  defaultSettings,
  defaultWorkspaceId,
  leadOrigin,
  leadTagsInput,
  stages,
  type Activity,
  type Appointment,
  type ActivityInput,
  type MeetingDetails,
  type Snapshot,
  type Lead,
  type Deal,
  type LeadInput,
  type LeadTag,
  type DealInput,
  type Settings,
} from "../shared.js";
export class Store {
  constructor(
    readonly pool: Pool,
    readonly workspaceId = defaultWorkspaceId,
    readonly actorId?: string,
  ) {}
  private scopedQuery<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    values?: unknown[],
  ) {
    return workspaceTransaction(this.pool, this.workspaceId, (client) =>
      client.query<T>(sql, values),
    );
  }
  async event(action: string, client?: PoolClient) {
    await (client ? client.query.bind(client) : this.scopedQuery.bind(this))(
      "INSERT INTO crm_events(id,action,timestamp,workspace_id,actor_id) VALUES($1,$2,$3,$4,$5)",
      [
        randomUUID(),
        action,
        new Date().toISOString(),
        this.workspaceId,
        this.actorId ?? null,
      ],
    );
  }
  async role(userId: string): Promise<"superadmin" | "administrator" | null> {
    const result = await this.pool.query<{
      role: "superadmin" | "administrator" | null;
    }>(
      `SELECT CASE WHEN EXISTS(SELECT 1 FROM crm_superadmins WHERE user_id=$1) THEN 'superadmin'
       WHEN EXISTS(SELECT 1 FROM crm_administrator WHERE user_id=$1)
         OR EXISTS(SELECT 1 FROM crm_pilot_members WHERE user_id=$1) THEN 'administrator' ELSE NULL END AS role`,
      [userId],
    );
    return result.rows[0]?.role ?? null;
  }
  async authorize(userId: string) {
    return (await this.role(userId)) !== null;
  }
  async snapshot(): Promise<Snapshot> {
    const result = await this.scopedQuery<{
      leads: Lead[];
      deals: Deal[];
      settings: Settings | null;
      events: Snapshot["events"];
      activities: Activity[];
      appointments: Array<{
        lead_id: string;
        deal_id: string | null;
        appointment_at: string;
        meeting_outcome: Appointment["outcome"] | null;
        meeting_details: MeetingDetails | null;
        contact_phone: string | null;
      }>;
      tags: LeadTag[];
    }>(
      `SELECT
        (SELECT COALESCE(jsonb_agg(data ORDER BY created_at,id),'[]') FROM crm_leads WHERE workspace_id=$1) AS leads,
        (SELECT COALESCE(jsonb_agg(data ORDER BY created_at,id),'[]') FROM crm_deals WHERE workspace_id=$1) AS deals,
        (SELECT data FROM crm_settings WHERE workspace_id=$1) AS settings,
        (SELECT COALESCE(jsonb_agg(event ORDER BY timestamp DESC,id DESC),'[]') FROM
          (SELECT id,action,timestamp,actor_id AS "actorId" FROM crm_events WHERE workspace_id=$1
           ORDER BY timestamp DESC,id DESC LIMIT 50) event) AS events,
        (SELECT COALESCE(jsonb_agg(data ORDER BY created_at DESC,id DESC),'[]') FROM crm_activities WHERE workspace_id=$1) AS activities,
        (SELECT COALESCE(jsonb_agg(booking ORDER BY appointment_at),'[]') FROM
          (SELECT lead_id,deal_id,appointment_at,meeting_details,contact_phone,meeting_outcome FROM crm_inquiries
           WHERE workspace_id=$1 AND appointment_at IS NOT NULL) booking) AS appointments,
        (SELECT COALESCE(jsonb_agg(tag ORDER BY key),'[]') FROM
          (SELECT key,name FROM crm_tags WHERE workspace_id=$1) tag) AS tags`,
      [this.workspaceId],
    );
    const row = result.rows[0]!;
    return {
      activities: row.activities,
      tags: row.tags,
      appointments: row.appointments.map((booking) => ({
        leadId: booking.lead_id,
        dealId: booking.deal_id,
        startsAt: new Date(booking.appointment_at).toISOString(),
        outcome: booking.meeting_outcome ?? undefined,
        meeting: booking.meeting_details ?? undefined,
        contactPhone: booking.contact_phone ?? undefined,
      })),
      leads: row.leads,
      deals: row.deals,
      settings: row.settings ?? defaultSettings,
      events: row.events.map((event) => ({
        ...event,
        timestamp: new Date(event.timestamp).toISOString(),
      })),
    };
  }
  async save(
    kind: "leads" | "deals",
    input: LeadInput | DealInput,
    id?: string,
    existingTransaction?: PoolClient,
    expectedVersion?: string,
  ) {
    const save = async (client: PoolClient) => {
      if (kind === "leads")
        await client.query("SELECT pg_advisory_xact_lock(62449753)");
      const table = kind === "leads" ? "crm_leads" : "crm_deals";
      const old = id
        ? (
            await client.query<{ data: Lead | Deal }>(
              `SELECT data FROM ${table} WHERE id=$1 AND workspace_id=$2 FOR UPDATE`,
              [id, this.workspaceId],
            )
          ).rows[0]?.data
        : undefined;
      if (id && !old) throw new Error("Record not found");
      if (
        old &&
        expectedVersion !== undefined &&
        old.updatedAt !== expectedVersion
      )
        throw new Error(
          "This record changed since you opened it. Refresh and try again.",
        );
      if (
        kind === "deals" &&
        !(
          await client.query(
            "SELECT id FROM crm_leads WHERE id=$1 AND workspace_id=$2 FOR KEY SHARE",
            [(input as DealInput).leadId, this.workspaceId],
          )
        ).rowCount
      )
        throw new Error("Select an existing lead");
      const now = new Date(
        Math.max(Date.now(), old ? Date.parse(old.updatedAt) + 1 : 0),
      ).toISOString();
      let data: Lead | Deal = {
        ...old,
        ...input,
        id: id ?? randomUUID(),
        createdAt: old?.createdAt ?? now,
        updatedAt: now,
      };
      if (kind === "leads") {
        const previous = old as Lead | undefined;
        const known = previous && leadOrigin(previous);
        data = {
          ...(data as Lead),
          origin: !previous
            ? "manual"
            : known === "unknown"
              ? (input as LeadInput).origin
              : known,
          tags: (input as LeadInput).tags ?? previous?.tags,
        };
        await this.registerTags((input as LeadInput).tags ?? [], client);
        await client.query(
          "INSERT INTO crm_leads(id,data,created_at,workspace_id) VALUES($1,$2,$3,$4) ON CONFLICT(id) DO UPDATE SET data=excluded.data WHERE crm_leads.workspace_id=excluded.workspace_id",
          [data.id, data, data.createdAt, this.workspaceId],
        );
      } else {
        const before = old as Deal | undefined;
        const next = input as DealInput;
        const stageChanged = before?.stageId !== next.stageId;
        const closed = next.stageId === "won" || next.stageId === "lost";
        if (stageChanged && next.stageId === "lost" && !next.lossReason)
          throw new Error("Enter a reason before marking the deal lost");
        data = {
          ...before,
          ...next,
          id: data.id,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
          closedAt: closed
            ? stageChanged
              ? now
              : (before?.closedAt ?? before?.updatedAt ?? now)
            : null,
          lossReason:
            next.stageId === "lost"
              ? (next.lossReason ?? before?.lossReason ?? null)
              : null,
        };
        await client.query(
          "INSERT INTO crm_deals(id,lead_id,data,created_at,workspace_id) VALUES($1,$2,$3,$4,$5) ON CONFLICT(id) DO UPDATE SET lead_id=excluded.lead_id,data=excluded.data WHERE crm_deals.workspace_id=excluded.workspace_id",
          [data.id, next.leadId, data, data.createdAt, this.workspaceId],
        );
        if (stageChanged) {
          const stage = stages.find((item) => item.id === next.stageId)?.name;
          await this.addActivity(
            {
              dealId: data.id,
              kind: "stage",
              text: [
                before ? `Moved to ${stage}` : `Created in ${stage}`,
                next.stageId === "lost" && data.lossReason
                  ? `Reason: ${data.lossReason}`
                  : null,
              ]
                .filter(Boolean)
                .join("\n"),
            },
            client,
          );
        }
      }
      await this.event(
        `${old ? "Updated" : "Created"} ${kind === "leads" ? "lead" : "deal"}: ${kind === "leads" ? (input as LeadInput).name : (input as DealInput).title}`,
        client,
      );
      return data;
    };
    return existingTransaction
      ? save(existingTransaction)
      : workspaceTransaction(this.pool, this.workspaceId, save);
  }
  async importLeads(inputs: LeadInput[]) {
    await workspaceTransaction(this.pool, this.workspaceId, async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(62449753)");
      let inserted = 0;
      const importedTags: string[] = [];
      for (const input of inputs) {
        const email = input.email.toLowerCase();
        const existing = await client.query(
          "SELECT 1 FROM crm_leads WHERE lower(data->>'email')=$1 AND workspace_id=$2 LIMIT 1",
          [email, this.workspaceId],
        );
        if (existing.rowCount) continue;
        const now = new Date().toISOString();
        const data = {
          ...input,
          email,
          origin: "csv",
          id: randomUUID(),
          createdAt: now,
          updatedAt: now,
        };
        await client.query(
          "INSERT INTO crm_leads(id,data,created_at,workspace_id) VALUES($1,$2,$3,$4)",
          [data.id, data, now, this.workspaceId],
        );
        if (input.tags) importedTags.push(...input.tags);
        inserted += 1;
      }
      await this.registerTags(importedTags, client);
      if (inserted) await this.event(`Imported ${inserted} leads`, client);
    });
  }
  private async registerTags(names: string[], client: PoolClient) {
    if (!names.length) return false;
    const result = await client.query(
      "INSERT INTO crm_tags(key,name,workspace_id) SELECT tag.*, $3 FROM unnest($1::text[], $2::text[]) tag ON CONFLICT (workspace_id,key) DO NOTHING",
      [names.map((name) => name.toLowerCase()), names, this.workspaceId],
    );
    return Boolean(result.rowCount);
  }

  async createTag(name: string) {
    await workspaceTransaction(this.pool, this.workspaceId, async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(62449753)");
      if (await this.registerTags([name], client))
        await this.event(`Created tag ${name}`, client);
    });
  }

  async tagLeads(ids: string[], tag: string, operation: "add" | "remove") {
    await workspaceTransaction(this.pool, this.workspaceId, async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(62449753)");
      const locked = await client.query<{ data: Lead }>(
        "SELECT data FROM crm_leads WHERE id=ANY($1::uuid[]) AND workspace_id=$2 ORDER BY id FOR UPDATE",
        [ids, this.workspaceId],
      );
      if (locked.rows.length !== ids.length)
        throw new Error("One or more leads no longer exist");
      if (operation === "add") await this.registerTags([tag], client);
      const normalized = tag.toLowerCase();
      let changed = 0;
      for (const { data } of locked.rows) {
        const tags = data.tags ?? [];
        const hasTag = tags.some((item) => item.toLowerCase() === normalized);
        if (operation === "add" ? hasTag : !hasTag) continue;
        const next = leadTagsInput.safeParse(
          operation === "add"
            ? [...tags, tag]
            : tags.filter((item) => item.toLowerCase() !== normalized),
        );
        if (!next.success) throw new Error("A lead can have up to 20 tags");
        await client.query(
          "UPDATE crm_leads SET data=data || jsonb_build_object('tags',$2::jsonb,'updatedAt',$4::text) WHERE id=$1 AND workspace_id=$3",
          [
            data.id,
            JSON.stringify(next.data),
            this.workspaceId,
            new Date(
              Math.max(Date.now(), Date.parse(data.updatedAt) + 1),
            ).toISOString(),
          ],
        );
        changed++;
      }
      if (changed)
        await this.event(
          `${operation === "add" ? "Added" : "Removed"} tag ${tag} · ${changed} leads`,
          client,
        );
    });
  }

  async addActivity(
    input: ActivityInput & Pick<Activity, "qualification">,
    client?: PoolClient,
  ) {
    if (!client)
      return workspaceTransaction(
        this.pool,
        this.workspaceId,
        (scoped): Promise<void> => this.addActivity(input, scoped),
      );
    const data: Activity = {
      ...input,
      actorId: this.actorId,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
    };
    try {
      const result = await client.query(
        `INSERT INTO crm_activities(id,lead_id,deal_id,data,created_at,workspace_id)
         SELECT $1,$2,$3,$4,$5,$6 WHERE
           ($2::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM crm_leads WHERE id=$2 AND workspace_id=$6))
           OR ($3::uuid IS NOT NULL AND EXISTS (SELECT 1 FROM crm_deals WHERE id=$3 AND workspace_id=$6))`,
        [
          data.id,
          data.leadId ?? null,
          data.dealId ?? null,
          data,
          data.createdAt,
          this.workspaceId,
        ],
      );
      if (!result.rowCount) throw new Error("Record not found");
    } catch (error) {
      if ((error as { code?: string }).code === "23503")
        throw new Error("Record not found", { cause: error });
      throw error;
    }
  }
  async completeActivity(id: string) {
    const result = await this.scopedQuery(
      "UPDATE crm_activities SET data=data || jsonb_build_object('completedAt',$2::text,'completedBy',$4::text) WHERE id=$1 AND workspace_id=$3 AND data->>'kind'='task' AND data->>'completedAt' IS NULL",
      [id, new Date().toISOString(), this.workspaceId, this.actorId ?? null],
    );
    if (
      !result.rowCount &&
      !(
        await this.scopedQuery(
          "SELECT 1 FROM crm_activities WHERE id=$1 AND workspace_id=$2 AND data->>'kind'='task'",
          [id, this.workspaceId],
        )
      ).rowCount
    )
      throw new Error("Record not found");
  }
  async remove(kind: "leads" | "deals", id: string, expectedVersion?: string) {
    try {
      await workspaceTransaction(
        this.pool,
        this.workspaceId,
        async (client) => {
          const table = kind === "leads" ? "crm_leads" : "crm_deals";
          if (expectedVersion !== undefined) {
            const record = await client.query<{ version: string }>(
              `SELECT data->>'updatedAt' AS version FROM ${table} WHERE id=$1 AND workspace_id=$2 FOR UPDATE`,
              [id, this.workspaceId],
            );
            if (record.rows[0] && record.rows[0].version !== expectedVersion)
              throw new Error(
                "This record changed since you opened it. Refresh and try again.",
              );
          }
          const result = await client.query(
            `DELETE FROM ${table} WHERE id=$1 AND workspace_id=$2`,
            [id, this.workspaceId],
          );
          if (!result.rowCount) throw new Error("Record not found");
          await this.event(
            `Deleted ${kind === "leads" ? "lead" : "deal"} ${id}`,
            client,
          );
        },
      );
    } catch (error) {
      if (
        kind === "leads" &&
        ["23503", "23001"].includes((error as { code?: string }).code ?? "")
      )
        throw new Error("Delete linked deals before deleting this lead", {
          cause: error,
        });
      throw error;
    }
  }
  async settings(input: Settings) {
    await workspaceTransaction(this.pool, this.workspaceId, async (client) => {
      await client.query(
        "UPDATE crm_settings SET data=$1 WHERE workspace_id=$2",
        [input, this.workspaceId],
      );
      await this.event("Updated workspace settings", client);
    });
  }
}
