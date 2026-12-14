import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";
import { z } from "zod";
import type { Pool, PoolClient } from "pg";
import { setWorkspaceRole, transaction } from "./database.js";
import { Store } from "./store.js";

export type IntakeMessage = {
  id: string;
  email: string;
  subject: string;
  message: string;
};
type MailResult = { providerId: string } | { retry: boolean };
export type IntakeSender = (message: IntakeMessage) => Promise<MailResult>;

export function resendSender(
  fromAddress = process.env.CRM_INTAKE_EMAIL_FROM,
): IntakeSender | undefined {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = z.email().safeParse(fromAddress?.trim());
  if (!key || !from.success) return undefined;
  const sender = from.data;
  return async ({ id, email, subject, message }) => {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `glasscrm-intake/${id}`,
        },
        body: JSON.stringify({
          from: sender,
          to: [email],
          subject,
          text: message,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok)
        return {
          retry:
            response.status >= 500 ||
            response.status === 429 ||
            response.status === 409,
        };
      const parsed = z
        .object({ id: z.string().min(1) })
        .safeParse(await response.json());
      return parsed.success ? { providerId: parsed.data.id } : { retry: true };
    } catch {
      return { retry: true };
    }
  };
}

export async function lockBookingReminder(
  client: PoolClient,
  inquiryId: string,
) {
  await client.query(
    "SELECT pg_advisory_xact_lock(hashtextextended($1::text,875::bigint))",
    [inquiryId],
  );
}

export class IntakeMail {
  constructor(
    private pool: Pool,
    readonly sender?: IntakeSender,
  ) {}

  async process() {
    const sender = this.sender;
    if (!sender) return false;
    const result = await this.pool.query<
      IntakeMessage & {
        inquiry_id: string;
        kind: string;
        lead_id: string;
        workspace_id: string;
        attempts: number;
        expired: boolean;
      }
    >(
      `WITH next AS (
        SELECT id FROM crm_intake_mail WHERE state='queued' AND next_attempt<=now()
        ORDER BY next_attempt LIMIT 1 FOR UPDATE SKIP LOCKED
      )
      UPDATE crm_intake_mail m SET attempts=m.attempts+1, next_attempt=now()+interval '30 seconds'
      FROM next, crm_inquiries i WHERE m.id=next.id AND i.id=m.inquiry_id
      RETURNING m.id,m.subject,m.message,m.attempts,m.kind,i.id AS inquiry_id,i.email,i.lead_id,i.workspace_id,
        (COALESCE(m.scheduled_at,m.created_at)<now()-interval '23 hours'
        OR (m.kind='booking-reminder' AND i.created_at<=now()-interval '14 days')
        OR (m.kind='meeting-reminder' AND m.appointment_at<=now())) AS expired`,
    );
    const job = result.rows[0];
    if (!job) return false;
    await transaction(this.pool, async (client) => {
      await setWorkspaceRole(client, job.workspace_id);
      if (job.kind !== "transactional") {
        await lockBookingReminder(client, job.inquiry_id);
        const active = await client.query(
          `SELECT 1 FROM crm_intake_mail m JOIN crm_inquiries i ON i.id=m.inquiry_id
           WHERE m.id=$1 AND m.state='queued' AND m.attempts=$2 AND ((m.kind='booking-reminder' AND i.appointment_at IS NULL)
             OR (m.kind='meeting-reminder' AND i.appointment_at=m.appointment_at))`,
          [job.id, job.attempts],
        );
        if (!active.rowCount) return;
      }
      const delivery = job.expired ? { retry: false } : await sender(job);
      if ("retry" in delivery && delivery.retry && job.attempts < 5) {
        await client.query(
          "UPDATE crm_intake_mail SET next_attempt=now()+$3::int*interval '1 second' WHERE id=$1 AND attempts=$2 AND state='queued'",
          [job.id, job.attempts, 15 * 2 ** job.attempts],
        );
        return;
      }
      const sent = "providerId" in delivery;
      const updated = await client.query(
        "UPDATE crm_intake_mail SET state=$3,provider_id=$4,message='' WHERE id=$1 AND attempts=$2 AND state='queued'",
        [
          job.id,
          job.attempts,
          sent ? "sent" : "failed",
          sent ? delivery.providerId : null,
        ],
      );
      if (updated.rowCount)
        await new Store(this.pool, job.workspace_id).addActivity(
          {
            leadId: job.lead_id,
            kind: "email",
            text: sent
              ? `${job.subject} · Sent to email provider`
              : `${job.subject} · Send failed`,
          },
          client,
        );
    });
    return true;
  }
}

const deliveryEvents: Record<string, { state: string; label: string }> = {
  "email.delivered": {
    state: "delivered",
    label: "Delivered to receiving mail server",
  },
  "email.bounced": { state: "bounced", label: "Bounced" },
  "email.suppressed": {
    state: "bounced",
    label: "Suppressed by email provider",
  },
  "email.failed": { state: "failed", label: "Delivery failed" },
};

export async function recordDelivery(
  pool: Pool,
  payload: string,
  headers: IncomingHttpHeaders,
  secret: string,
) {
  const {
    "svix-id": id,
    "svix-timestamp": timestamp,
    "svix-signature": signature,
  } = headers;
  if (
    typeof id !== "string" ||
    typeof timestamp !== "string" ||
    typeof signature !== "string" ||
    !/^\d+$/.test(timestamp) ||
    Math.abs(Date.now() / 1000 - Number(timestamp)) > 300
  )
    return 401;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  if (!key.length) return 401;
  const expected = createHmac("sha256", key)
    .update(`${id}.${timestamp}.${payload}`)
    .digest();
  const valid = signature.split(" ").some((entry) => {
    if (!entry.startsWith("v1,")) return false;
    const candidate = Buffer.from(entry.slice(3), "base64");
    return (
      candidate.length === expected.length &&
      timingSafeEqual(candidate, expected)
    );
  });
  if (!valid) return 401;
  const event = z
    .object({
      type: z.string(),
      data: z.object({ email_id: z.string().optional() }),
    })
    .parse(JSON.parse(payload));
  if (!Object.hasOwn(deliveryEvents, event.type) || !event.data.email_id)
    return 200;
  const delivery = deliveryEvents[event.type]!;
  return transaction(pool, async (client) => {
    const known = (
      await client.query<{
        id: string;
        state: string;
        subject: string;
        lead_id: string;
        workspace_id: string;
      }>(
        `SELECT m.id,m.state,m.subject,i.lead_id,i.workspace_id FROM crm_intake_mail m
       JOIN crm_inquiries i ON i.id=m.inquiry_id WHERE m.provider_id=$1 FOR UPDATE OF m`,
        [event.data.email_id],
      )
    ).rows[0];
    if (!known) {
      // A webhook can arrive before the sending worker saves the provider ID.
      const pending = await client.query(
        "SELECT 1 FROM crm_intake_mail WHERE state='queued' AND attempts>0 LIMIT 1",
      );
      return pending.rowCount ? 503 : 200;
    }
    if (
      known.state === "sent" ||
      (known.state === "delivered" && delivery.state === "bounced")
    ) {
      await setWorkspaceRole(client, known.workspace_id);
      await client.query("UPDATE crm_intake_mail SET state=$2 WHERE id=$1", [
        known.id,
        delivery.state,
      ]);
      await new Store(pool, known.workspace_id).addActivity(
        {
          leadId: known.lead_id,
          kind: "email",
          text: `${known.subject} · ${delivery.label}`,
        },
        client,
      );
    }
    return 200;
  });
}
