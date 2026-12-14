import type { InquiryInput } from "../inquiry.js";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Pool, PoolClient } from "pg";
import {
  qualificationQuestions,
  defaultWorkspaceId,
  type MeetingDetails,
  type Appointment,
  type BookingChange,
  type MeetingSetting,
  type Qualification,
} from "../shared.js";
import {
  setWorkspaceRole,
  transaction,
  workspaceTransaction,
} from "./database.js";
import { lockBookingReminder } from "./intake-mail.js";
import { Store } from "./store.js";

const days = 86400000;
const bookingWindow = 14 * days;
const appointmentText = (slot: Date) =>
  new Intl.DateTimeFormat("en-GB", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(slot) + " UTC";

function meetingInstructions(meeting: MeetingDetails) {
  if (meeting.method === "video")
    return `Join the video meeting here: ${meeting.url}`;
  if (meeting.method === "in-person") return `Meet us at: ${meeting.address}`;
  return meeting.hasNumber
    ? "We’ll call you at the phone number you provided."
    : "We’ll follow up by email with the call details.";
}

export class IntakeError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export class Intake {
  private readonly store: Store;
  private readonly hours: number[];

  constructor(
    private pool: Pool,
    private origin: string,
    private secret: string,
    private workspaceId = defaultWorkspaceId,
    actorId?: string,
  ) {
    this.store = new Store(pool, workspaceId, actorId);
    const hours = process.env.CRM_BOOKING_HOURS_UTC ?? "9,11,14,16";
    this.hours = [
      ...new Set(
        z
          .array(
            z
              .string()
              .trim()
              .regex(/^\d{1,2}$/)
              .transform(Number)
              .pipe(z.number().int().min(0).max(23)),
          )
          .min(1)
          .parse(hours.split(",")),
      ),
    ].sort((a, b) => a - b);
  }

  private signature(id: string) {
    return createHmac("sha256", this.secret)
      .update(`glasscrm-booking:${id}`)
      .digest("base64url");
  }

  private inquiryId(token: string) {
    const [id, signature, extra] = token.split(".");
    if (
      id &&
      signature &&
      /^[A-Za-z0-9_-]{43}$/.test(signature) &&
      extra === undefined &&
      z.uuid().safeParse(id).success &&
      timingSafeEqual(
        Buffer.from(signature, "utf8"),
        Buffer.from(this.signature(id), "utf8"),
      )
    )
      return id;
    throw new IntakeError(404, "This booking link is invalid or has expired.");
  }

  private bookingLink(id: string) {
    const link = new URL("/book", this.origin);
    link.hash = `${id}.${this.signature(id)}`;
    return link.href;
  }

  private async mail(
    client: PoolClient,
    inquiry: string,
    leadId: string,
    subject: string,
    message: string,
    reminder = false,
    store = this.store,
  ) {
    await client.query(
      `INSERT INTO crm_intake_mail(id,inquiry_id,subject,message,kind,scheduled_at,next_attempt)
      VALUES($1,$2,$3,$4,$5,CASE WHEN $5='booking-reminder' THEN now()+interval '24 hours' END,
        CASE WHEN $5='booking-reminder' THEN now()+interval '24 hours' ELSE now() END)`,
      [
        randomUUID(),
        inquiry,
        subject,
        message,
        reminder ? "booking-reminder" : "transactional",
      ],
    );
    await store.addActivity(
      {
        leadId,
        kind: "email",
        text: `${subject} · ${reminder ? "Reminder scheduled in 24 hours if no meeting is booked" : "Queued"}`,
      },
      client,
    );
  }

  async capture(input: InquiryInput) {
    return workspaceTransaction(this.pool, this.workspaceId, async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(62449753)");
      const settings = await client.query<{ enabled: boolean }>(
        "SELECT data->'intakeEnabled' = 'true'::jsonb AS enabled FROM crm_settings WHERE workspace_id=$1",
        [this.workspaceId],
      );
      if (!settings.rows[0]?.enabled)
        throw new IntakeError(
          503,
          "Online inquiries are currently unavailable.",
        );
      const prior = await client.query<{ id: string }>(
        "SELECT id FROM crm_inquiries WHERE email=$1 AND workspace_id=$2",
        [input.email, this.workspaceId],
      );
      if (prior.rowCount) return;
      const volume = await client.query(
        "SELECT id FROM crm_inquiries WHERE workspace_id=$1 AND created_at>now()-interval '1 hour' LIMIT 60",
        [this.workspaceId],
      );
      if ((volume.rowCount ?? 0) >= 60)
        throw new IntakeError(
          429,
          "Too many inquiries. Please try again later.",
        );
      const existing = await client.query<{ id: string }>(
        "SELECT id FROM crm_leads WHERE lower(data->>'email')=$1 AND workspace_id=$2 ORDER BY created_at,id LIMIT 1 FOR KEY SHARE",
        [input.email, this.workspaceId],
      );
      const leadId = existing.rows[0]?.id ?? randomUUID();
      const source = input.source || "Website inquiry";
      if (!existing.rowCount) {
        const now = new Date().toISOString();
        const lead = {
          id: leadId,
          name: input.name,
          company: input.company,
          email: input.email,
          source,
          phone: input.phone,
          origin: "inquiry",
          status: "New",
          value: 0,
          createdAt: now,
          updatedAt: now,
        };
        await client.query(
          "INSERT INTO crm_leads(id,data,created_at,workspace_id) VALUES($1,$2,$3,$4)",
          [leadId, lead, now, this.workspaceId],
        );
        await this.store.event(`New website lead: ${input.name}`, client);
      } else {
        await client.query(
          `UPDATE crm_leads SET data=data || jsonb_build_object('inquirySource',$2::text)
          || CASE WHEN NULLIF(data->>'phone','') IS NULL AND $3::text IS NOT NULL
            THEN jsonb_build_object('phone',$3::text) ELSE '{}'::jsonb END WHERE id=$1 AND workspace_id=$4`,
          [leadId, source, input.phone ?? null, this.workspaceId],
        );
      }
      const id = randomUUID();
      await client.query(
        "INSERT INTO crm_inquiries(id,lead_id,email,contact_phone,contact_phone_country,workspace_id) VALUES($1,$2,$3,$4,$5,$6)",
        [
          id,
          leadId,
          input.email,
          input.phone ?? null,
          input.phoneCountry ?? null,
          this.workspaceId,
        ],
      );
      await this.store.addActivity(
        {
          leadId,
          kind: "note",
          text: `Website inquiry · ${source}\n${input.message}`,
        },
        client,
      );
      await this.mail(
        client,
        id,
        leadId,
        "We received your inquiry",
        [
          "Thanks for getting in touch. We received your inquiry.",
          [
            "To make the introduction useful, please answer these three questions first:",
            ...qualificationQuestions.map(
              ([, question], index) => `${index + 1}. ${question}`,
            ),
          ].join("\n"),
          "Use your private link to answer and choose a time for a 30-minute introduction:",
          this.bookingLink(id),
          "This link is available for 14 days. If you didn’t submit an inquiry, you can ignore this email.",
        ].join("\n\n"),
      );
    });
  }

  private slots(now = Date.now()) {
    const midnight = Math.floor(now / days) * days;
    const slots: string[] = [];
    for (let day = 0; day < 14; day++) {
      const date = new Date(midnight + day * days);
      if (date.getUTCDay() === 0 || date.getUTCDay() === 6) continue;
      for (const hour of this.hours) {
        date.setUTCHours(hour);
        if (date.valueOf() >= now + 2 * 3600000) slots.push(date.toISOString());
      }
    }
    return slots;
  }

  private async load(token: string, client?: PoolClient) {
    const id = this.inquiryId(token);
    const result = await (client ?? this.pool).query<{
      id: string;
      lead_id: string;
      created_at: Date;
      workspace_id: string;
      qualification_submitted_at: Date | null;
      appointment_at: Date | null;
      contact_phone: string | null;
      meeting_details: MeetingDetails | null;
    }>(
      `SELECT id,lead_id,created_at,workspace_id,qualification_submitted_at,appointment_at,contact_phone,meeting_details FROM crm_inquiries
      WHERE id=$1 AND (appointment_at IS NOT NULL OR created_at>$2)`,
      [id, new Date(Date.now() - bookingWindow)],
    );
    const item = result.rows[0];
    if (!item)
      throw new IntakeError(
        404,
        "This booking link is invalid or has expired.",
      );
    return item;
  }

  async availability(token: string) {
    const item = await this.load(token);
    const qualification = {
      qualificationSubmitted: Boolean(item.qualification_submitted_at),
      qualificationOpen: item.created_at.getTime() > Date.now() - bookingWindow,
    };
    if (item.appointment_at)
      return {
        ...qualification,
        startsAt: item.appointment_at.toISOString(),
        meeting: item.meeting_details ?? undefined,
        slots: [],
      };
    return {
      ...qualification,
      startsAt: null,
      slots: await this.freeSlots(item.workspace_id),
    };
  }

  private async freeSlots(workspaceId: string) {
    const slots = this.slots();
    const booked = await workspaceTransaction(
      this.pool,
      workspaceId,
      (client) =>
        client.query<{ appointment_at: Date }>(
          "SELECT appointment_at FROM crm_inquiries WHERE appointment_at=ANY($1::timestamptz[]) AND workspace_id=$2",
          [slots, workspaceId],
        ),
    );
    const taken = new Set(
      booked.rows.map((row) => row.appointment_at.toISOString()),
    );
    return slots.filter((slot) => !taken.has(slot));
  }

  async rescheduleSlots(leadId: string) {
    const booking = await workspaceTransaction(
      this.pool,
      this.workspaceId,
      (client) =>
        client.query(
          "SELECT 1 FROM crm_inquiries WHERE lead_id=$1 AND workspace_id=$2 AND appointment_at>now() AND meeting_outcome IS NULL",
          [leadId, this.workspaceId],
        ),
    );
    if (!booking.rowCount)
      throw new IntakeError(404, "Upcoming meeting not found.");
    return this.freeSlots(this.workspaceId);
  }

  private async scheduleMeetingReminder(
    client: PoolClient,
    id: string,
    slot: string,
  ) {
    await client.query(
      `INSERT INTO crm_intake_mail(id,inquiry_id,subject,message,kind,scheduled_at,next_attempt,appointment_at)
       SELECT $1,$2,$3,$4,'meeting-reminder',scheduled,scheduled,$5
       FROM (SELECT greatest(now()+interval '1 hour', $5::timestamptz-interval '24 hours') AS scheduled) time
       WHERE $5::timestamptz>=now()+interval '2 hours'`,
      [
        randomUUID(),
        id,
        "Reminder for your introduction",
        `Your introduction is scheduled for ${appointmentText(new Date(slot))}.\n\nOpen your private booking link for joining details:\n${this.bookingLink(id)}`,
        slot,
      ],
    );
  }

  async changeBooking(leadId: string, input: BookingChange) {
    await workspaceTransaction(this.pool, this.workspaceId, async (client) => {
      const lookup = await client.query<{ id: string }>(
        "SELECT id FROM crm_inquiries WHERE lead_id=$1 AND workspace_id=$2",
        [leadId, this.workspaceId],
      );
      const id = lookup.rows[0]?.id;
      if (!id) throw new IntakeError(404, "Booked meeting not found.");
      await lockBookingReminder(client, id);
      await client.query("SELECT pg_advisory_xact_lock(62449755)");
      await client.query(
        "SELECT id FROM crm_leads WHERE id=$1 AND workspace_id=$2 FOR KEY SHARE",
        [leadId, this.workspaceId],
      );
      const result = await client.query<{
        appointment_at: Date | null;
        meeting_outcome: Appointment["outcome"] | null;
        meeting_details: MeetingDetails | null;
        deal_id: string | null;
      }>(
        "SELECT appointment_at,meeting_outcome,meeting_details,deal_id FROM crm_inquiries WHERE id=$1 AND workspace_id=$2 FOR UPDATE",
        [id, this.workspaceId],
      );
      const booking = result.rows[0];
      if (
        !booking?.appointment_at ||
        booking.appointment_at.toISOString() !== input.expected ||
        booking.meeting_outcome
      )
        throw new IntakeError(
          409,
          "The meeting changed. Refresh the record and try again.",
        );
      const time = appointmentText(booking.appointment_at);
      const alreadyStarted = booking.appointment_at.getTime() <= Date.now();
      if (input.action === "outcome") {
        if (!alreadyStarted)
          throw new IntakeError(
            409,
            "Record the outcome after the meeting starts.",
          );
        await client.query(
          "UPDATE crm_inquiries SET meeting_outcome=$2 WHERE id=$1",
          [id, input.outcome],
        );
        await this.store.addActivity(
          {
            leadId,
            kind: "meeting",
            text: `Introduction ${input.outcome === "attended" ? "attended" : "marked no-show"} · ${time}`,
          },
          client,
        );
        if (input.followUp)
          await this.store.addActivity(
            {
              ...(booking.deal_id ? { dealId: booking.deal_id } : { leadId }),
              kind: "task",
              ...input.followUp,
            },
            client,
          );
        return;
      }
      if (alreadyStarted)
        throw new IntakeError(409, "This meeting has already started.");
      const slot = input.action === "reschedule" ? input.startsAt : null;
      if (
        slot &&
        (!this.slots().includes(slot) ||
          (
            await client.query(
              "SELECT 1 FROM crm_inquiries WHERE workspace_id=$1 AND appointment_at=$2",
              [this.workspaceId, slot],
            )
          ).rowCount)
      )
        throw new IntakeError(
          409,
          "This appointment is no longer available. Choose another time.",
        );
      await client.query(
        "UPDATE crm_inquiries SET appointment_at=$2 WHERE id=$1",
        [id, slot],
      );
      await client.query(
        "UPDATE crm_intake_mail SET state='cancelled',message='' WHERE inquiry_id=$1 AND state='queued' AND kind='meeting-reminder'",
        [id],
      );
      const subject = slot
        ? "Your introduction was rescheduled"
        : "Your introduction was cancelled";
      const details = slot
        ? `New time: ${appointmentText(new Date(slot))}`
        : `Cancelled time: ${time}`;
      await this.store.addActivity(
        { leadId, kind: "meeting", text: `${subject} · ${details}` },
        client,
      );
      if (input.email) {
        const instructions =
          slot && booking.meeting_details
            ? `\n\n${meetingInstructions(booking.meeting_details)}`
            : "";
        await this.mail(
          client,
          id,
          leadId,
          subject,
          `${details}${instructions}\n\n${this.bookingLink(id)}`,
        );
      }
      if (slot) await this.scheduleMeetingReminder(client, id, slot);
    });
  }

  async qualify(token: string, answers: Qualification) {
    await transaction(this.pool, async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(62449755)");
      const { workspace_id } = await this.load(token, client);
      await setWorkspaceRole(client, workspace_id);
      const inquiry = await this.load(token, client);
      if (inquiry.qualification_submitted_at) return;
      const store = new Store(this.pool, inquiry.workspace_id);
      if (inquiry.created_at.getTime() <= Date.now() - bookingWindow)
        throw new IntakeError(404, "This questionnaire has expired.");
      const lead = await client.query(
        "SELECT id FROM crm_leads WHERE id=$1 AND workspace_id=$2 FOR KEY SHARE",
        [inquiry.lead_id, inquiry.workspace_id],
      );
      if (!lead.rowCount)
        throw new IntakeError(
          404,
          "This booking link is invalid or has expired.",
        );
      await client.query(
        "UPDATE crm_inquiries SET qualification_submitted_at=now() WHERE id=$1",
        [inquiry.id],
      );
      await store.addActivity(
        {
          leadId: inquiry.lead_id,
          kind: "qualification",
          text: "Prospect answered the pre-call questions",
          qualification: answers,
        },
        client,
      );
      if (
        !inquiry.appointment_at &&
        inquiry.created_at.getTime() > Date.now() - bookingWindow + days
      ) {
        await this.mail(
          client,
          inquiry.id,
          inquiry.lead_id,
          "Choose a time for your introduction",
          [
            "Thanks for answering the pre-call questions. If you’d like to talk through your plans, choose a time for your 30-minute introduction:",
            this.bookingLink(inquiry.id),
          ].join("\n\n"),
          true,
          store,
        );
      }
    });
  }

  async updateMeeting(leadId: string, setting: MeetingSetting, email: boolean) {
    await workspaceTransaction(this.pool, this.workspaceId, async (client) => {
      await client.query(
        "SELECT id FROM crm_leads WHERE id=$1 AND workspace_id=$2 FOR KEY SHARE",
        [leadId, this.workspaceId],
      );
      const booking = (
        await client.query<{
          id: string;
          appointment_at: Date;
          phone: string | null;
        }>(
          `SELECT i.id,i.appointment_at,COALESCE(i.contact_phone,lead.data->>'phone') AS phone
        FROM crm_inquiries i JOIN crm_leads lead ON lead.id=i.lead_id
        WHERE i.lead_id=$1 AND i.workspace_id=$2 AND i.appointment_at IS NOT NULL FOR UPDATE OF i`,
          [leadId, this.workspaceId],
        )
      ).rows[0];
      if (!booking) throw new IntakeError(404, "Booked meeting not found.");
      const meeting: MeetingDetails =
        setting.method === "phone"
          ? { method: "phone", hasNumber: Boolean(booking.phone?.trim()) }
          : setting;
      await client.query(
        "UPDATE crm_inquiries SET meeting_details=$2 WHERE id=$1",
        [booking.id, meeting],
      );
      const instructions = meetingInstructions(meeting);
      await this.store.addActivity(
        {
          leadId,
          kind: "meeting",
          text: `Meeting joining details updated\n${instructions}`,
        },
        client,
      );
      if (email)
        await this.mail(
          client,
          booking.id,
          leadId,
          "Updated details for your introduction",
          `Your 30-minute introduction is booked for ${appointmentText(booking.appointment_at)}.\n\n${instructions}`,
        );
    });
  }

  async book(token: string, slot: string) {
    const id = this.inquiryId(token);
    return transaction(this.pool, async (client) => {
      await lockBookingReminder(client, id);
      await client.query("SELECT pg_advisory_xact_lock(62449755)");
      const { workspace_id } = await this.load(token, client);
      await setWorkspaceRole(client, workspace_id);
      const inquiry = await this.load(token, client);
      const store = new Store(this.pool, inquiry.workspace_id);
      if (inquiry.appointment_at)
        return {
          startsAt: inquiry.appointment_at.toISOString(),
          meeting: inquiry.meeting_details ?? undefined,
        };
      if (!inquiry.qualification_submitted_at)
        throw new IntakeError(
          409,
          "Answer the pre-call questions before booking.",
        );
      if (
        !this.slots().includes(slot) ||
        (
          await client.query(
            "SELECT 1 FROM crm_inquiries WHERE appointment_at=$1 AND workspace_id=$2",
            [slot, inquiry.workspace_id],
          )
        ).rowCount
      )
        throw new IntakeError(
          409,
          "This appointment is no longer available. Choose another time.",
        );
      const lead = (
        await client.query<{
          data: {
            name: string;
            company: string;
            value: number;
            phone?: string;
          };
        }>(
          "SELECT data FROM crm_leads WHERE id=$1 AND workspace_id=$2 FOR KEY SHARE",
          [inquiry.lead_id, inquiry.workspace_id],
        )
      ).rows[0]?.data;
      if (!lead)
        throw new IntakeError(
          404,
          "This booking link is invalid or has expired.",
        );
      const openDeal = await client.query<{ id: string }>(
        "SELECT id FROM crm_deals WHERE lead_id=$1 AND workspace_id=$2 AND data->>'stageId' NOT IN ('won','lost') ORDER BY created_at DESC,id LIMIT 1 FOR UPDATE",
        [inquiry.lead_id, inquiry.workspace_id],
      );
      const dealId =
        openDeal.rows[0]?.id ??
        (
          await store.save(
            "deals",
            {
              leadId: inquiry.lead_id,
              title: `${lead.company} introduction`.slice(0, 200),
              value: lead.value,
              stageId: "new",
              probability: 20,
            },
            undefined,
            client,
          )
        ).id;
      const settings = await client.query<{ meeting: MeetingSetting | null }>(
        "SELECT data->'meeting' AS meeting FROM crm_settings WHERE workspace_id=$1",
        [inquiry.workspace_id],
      );
      const setting = settings.rows[0]?.meeting;
      const meeting: MeetingDetails =
        setting && setting.method !== "phone"
          ? setting
          : {
              method: "phone",
              hasNumber: Boolean(inquiry.contact_phone || lead.phone?.trim()),
            };
      await client.query(
        "UPDATE crm_inquiries SET appointment_at=$2,deal_id=$3,meeting_details=$4 WHERE id=$1",
        [inquiry.id, slot, dealId, meeting],
      );
      const cancelled = await client.query(
        "UPDATE crm_intake_mail SET state='cancelled',message='' WHERE inquiry_id=$1 AND kind='booking-reminder' AND state='queued'",
        [inquiry.id],
      );
      if (cancelled.rowCount)
        await store.addActivity(
          {
            leadId: inquiry.lead_id,
            kind: "email",
            text: "Booking reminder cancelled · Meeting booked",
          },
          client,
        );
      const time = appointmentText(new Date(slot));
      const instructions = meetingInstructions(meeting);
      await store.addActivity(
        {
          dealId,
          kind: "meeting",
          text: `Introduction booked · ${time}\n${instructions}`,
        },
        client,
      );
      await this.mail(
        client,
        inquiry.id,
        inquiry.lead_id,
        "Your introduction is booked",
        `Your 30-minute introduction is booked for ${time}.\n\n${instructions}`,
        false,
        store,
      );
      await this.scheduleMeetingReminder(client, inquiry.id, slot);
      return { startsAt: slot, meeting };
    });
  }
}
