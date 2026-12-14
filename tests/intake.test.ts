import { inquiryInput } from "../inquiry.js";
import { test } from "node:test";
import { strict as assert } from "node:assert";
import { createHmac, randomBytes } from "node:crypto";
import { Intake, IntakeError } from "../server/intake.js";
import {
  IntakeMail,
  recordDelivery,
  type IntakeMessage,
} from "../server/intake-mail.js";
import { Workspaces } from "../server/workspaces.js";
import { Store } from "../server/store.js";
import {
  defaultSettings,
  qualificationInput,
  qualificationQuestions,
} from "../shared.js";
import { database, testSecret } from "./helpers.js";

test("capture, queued email, signed delivery status and booking persist the right lead and deal", async () => {
  const db = await database();
  try {
    const store = new Store(db.pool);
    const intake = new Intake(db.pool, "http://localhost:3000", testSecret);
    const inquiry = inquiryInput.parse({
      name: "Example Buyer",
      company: "Example Studio",
      email: "Buyer@example.com",
      source: "campaign-a",
      phone: "08031234567",
      phoneCountry: "NG",
      message: "We would like an introduction.",
    });
    const other = {
      ...inquiry,
      name: "Another Buyer",
      email: "another@example.com",
    };
    await assert.rejects(
      intake.capture(inquiry),
      (error) => error instanceof IntakeError && error.status === 503,
    );
    const manuallyAdded = await store.save("leads", {
      name: "Existing contact",
      company: "Manual Company",
      email: other.email,
      status: "New",
      value: 200,
      tags: ["VIP"],
    });
    const meeting = {
      method: "video",
      url: "https://meet.example.com/introduction",
    } as const;
    await store.settings({ ...defaultSettings, intakeEnabled: true, meeting });
    await Promise.all([
      intake.capture(inquiry),
      intake.capture(inquiry),
      intake.capture(other),
    ]);
    let snapshot = await store.snapshot();
    assert.equal(snapshot.leads.length, 2);
    assert.equal(
      snapshot.leads.find((lead) => lead.email === inquiry.email)?.phone,
      "+2348031234567",
    );
    assert.equal(
      snapshot.leads.find((lead) => lead.email === inquiry.email)?.source,
      "campaign-a",
    );
    assert.equal(
      snapshot.leads.find((lead) => lead.email === inquiry.email)?.origin,
      "inquiry",
    );
    const updated = snapshot.leads.find((lead) => lead.id === manuallyAdded.id);
    assert.equal(updated?.origin, "manual");
    assert.equal(updated?.inquirySource, "campaign-a");
    assert.equal(updated?.name, "Existing contact");
    assert.deepEqual(updated?.tags, ["VIP"]);
    const sent: IntakeMessage[] = [];
    const worker = new IntakeMail(db.pool, async (job) => {
      sent.push(job);
      return { providerId: `resend-${job.id}` };
    });
    await Promise.all([worker.process(), worker.process(), worker.process()]);
    assert.equal(sent.length, 2);
    for (const [, question] of qualificationQuestions) {
      assert.ok(sent.every((job) => job.message.includes(question)));
    }
    const tokenFor = (email: string) => {
      const message = sent.find((job) => job.email === email);
      assert.ok(message);
      const link = message.message
        .split("\n")
        .find((line) => line.startsWith("http://"));
      assert.ok(link);
      return { id: message.id, token: new URL(link).hash.slice(1) };
    };
    const first = tokenFor(inquiry.email);
    const second = tokenFor(other.email);

    const payload = JSON.stringify({
      type: "email.delivered",
      data: { email_id: `resend-${first.id}` },
    });
    const key = randomBytes(24);
    const secret = `whsec_${key.toString("base64")}`;
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", key)
      .update(`event.${timestamp}.${payload}`)
      .digest("base64");
    const headers = {
      "svix-id": "event",
      "svix-timestamp": timestamp,
      "svix-signature": `v1,${signature}`,
    };
    assert.equal(
      await recordDelivery(db.pool, payload + " ", headers, secret),
      401,
    );
    assert.equal(await recordDelivery(db.pool, payload, headers, secret), 200);
    assert.equal(await recordDelivery(db.pool, payload, headers, secret), 200);
    snapshot = await store.snapshot();
    assert.equal(
      snapshot.activities?.filter((activity) =>
        activity.text.includes("Delivered to receiving mail server"),
      ).length,
      1,
    );

    await assert.rejects(
      intake.availability(first.token.replace(/.$/, "!")),
      (error) => error instanceof IntakeError && error.status === 404,
    );
    const slots = (await intake.availability(first.token)).slots;
    const startsAt = slots.find(
      (slot) => Date.parse(slot) > Date.now() + 25 * 3600000,
    );
    assert.ok(startsAt);
    await assert.rejects(
      intake.book(first.token, startsAt),
      (error) =>
        error instanceof IntakeError &&
        error.status === 409 &&
        error.message.includes("pre-call"),
    );
    const answers = qualificationInput.parse({
      needs: "Landing page and lead tracking",
      budget: "USD 2,000–3,000",
      timeline: "Launch next month",
    });
    await Promise.all([
      intake.qualify(first.token, answers),
      intake.qualify(first.token, answers),
      intake.qualify(second.token, { ...answers, budget: "Not decided" }),
    ]);
    const availability = await intake.availability(first.token);
    assert.equal(availability.qualificationSubmitted, true);
    assert.equal(availability.startsAt, null);
    assert.equal(Object.hasOwn(availability, "answers"), false);
    snapshot = await store.snapshot();
    const firstLead = snapshot.leads.find(
      (lead) => lead.email === inquiry.email,
    );
    const stored = snapshot.activities?.filter(
      (activity) =>
        activity.leadId === firstLead?.id && activity.kind === "qualification",
    );
    assert.equal(stored?.length, 1);
    assert.deepEqual(stored[0]?.qualification, answers);

    const outcomes = await Promise.allSettled([
      intake.book(first.token, startsAt),
      intake.book(second.token, startsAt),
    ]);
    assert.equal(
      outcomes.filter((result) => result.status === "fulfilled").length,
      1,
    );
    const blocked = outcomes.find((result) => result.status === "rejected");
    assert.ok(
      blocked?.reason instanceof IntakeError && blocked.reason.status === 409,
    );
    const winner =
      outcomes[0]?.status === "fulfilled" ? first.token : second.token;
    assert.deepEqual(await intake.book(winner, startsAt), {
      startsAt,
      meeting,
    });
    await worker.process();
    assert.equal(sent.length, 3);
    assert.ok(
      sent.some(
        (job) =>
          job.subject === "Your introduction is booked" &&
          job.message.includes(meeting.url),
      ),
    );
    const state = await db.pool.query<{ state: string; count: number }>(
      "SELECT state,count(*)::int AS count FROM crm_intake_mail WHERE kind='booking-reminder' GROUP BY state ORDER BY state",
    );
    assert.deepEqual(state.rows, [
      { state: "cancelled", count: 1 },
      { state: "queued", count: 1 },
    ]);
    await db.pool.query(
      "UPDATE crm_intake_mail SET next_attempt=now() WHERE kind='booking-reminder' AND state='queued'",
    );
    await worker.process();
    await worker.process();
    assert.equal(sent.length, 4);
    const reminder = sent.find(
      (job) => job.subject === "Choose a time for your introduction",
    );
    const loser = winner === first.token ? second.token : first.token;
    assert.ok(reminder?.message.includes(loser));
    assert.ok(!reminder?.message.includes(winner));
    snapshot = await store.snapshot();
    assert.equal(snapshot.appointments?.length, 1);
    const appointment = snapshot.appointments?.[0];
    assert.ok(appointment);
    assert.deepEqual(appointment.meeting, meeting);
    assert.equal(appointment.contactPhone, "+2348031234567");
    assert.equal(
      snapshot.deals.find((deal) => deal.id === appointment.dealId)?.leadId,
      appointment.leadId,
    );
    assert.ok(
      snapshot.activities?.some(
        (activity) =>
          activity.dealId === appointment.dealId && activity.kind === "meeting",
      ),
    );
    const newLocation = {
      method: "in-person",
      address: "10 Example Street",
    } as const;
    await intake.updateMeeting(appointment.leadId, newLocation, true);
    const updatedBooking = await intake.availability(winner);
    assert.ok(updatedBooking.startsAt !== null);
    assert.deepEqual(updatedBooking.meeting, newLocation);
    await worker.process();
    assert.ok(
      sent.some(
        (job) =>
          job.subject === "Updated details for your introduction" &&
          job.message.includes(newLocation.address),
      ),
    );

    const later = (await intake.rescheduleSlots(appointment.leadId)).find(
      (slot) => Date.parse(slot) > Date.parse(startsAt) + 3600000,
    );
    assert.ok(later);
    await intake.changeBooking(appointment.leadId, {
      action: "reschedule",
      expected: startsAt,
      startsAt: later,
      email: false,
    });
    assert.equal((await intake.availability(winner)).startsAt, later);
    const reminders = await db.pool.query<{ state: string }>(
      "SELECT state FROM crm_intake_mail WHERE kind='meeting-reminder' ORDER BY created_at",
    );
    assert.deepEqual(
      reminders.rows.map((row) => row.state),
      ["cancelled", "queued"],
    );
    await intake.changeBooking(appointment.leadId, {
      action: "cancel",
      expected: later,
      email: false,
    });
    assert.equal((await store.snapshot()).appointments?.length, 0);
    assert.ok(
      (await intake.availability(winner)).slots.some((slot) => slot === later),
    );
    await intake.book(winner, startsAt);
    await worker.process();
    const past = new Date(Date.now() - 3600000).toISOString();
    await db.pool.query(
      "UPDATE crm_inquiries SET appointment_at=$1 WHERE lead_id=$2",
      [past, appointment.leadId],
    );
    await intake.changeBooking(appointment.leadId, {
      action: "outcome",
      expected: past,
      outcome: "attended",
      followUp: { text: "Send proposal", dueDate: "2030-01-01" },
    });
    const attended = await store.snapshot();
    assert.equal(attended.appointments?.[0]?.outcome, "attended");
    assert.ok(
      attended.activities?.some(
        (activity) =>
          activity.kind === "task" && activity.text === "Send proposal",
      ),
    );

    await db.pool.query(
      'INSERT INTO "user"(id,name,email,"emailVerified","createdAt","updatedAt") VALUES($1,$2,$3,true,now(),now())',
      ["other-owner", "Other owner", "other-owner@example.com"],
    );
    const otherWorkspace = await new Workspaces(db.pool).create(
      "other-owner",
      "Separate sales team",
    );
    const separateStore = new Store(db.pool, otherWorkspace.id);
    const separateIntake = new Intake(
      db.pool,
      "http://localhost:3000",
      testSecret,
      otherWorkspace.id,
    );
    await separateStore.settings({
      ...defaultSettings,
      workspaceName: "Separate sales team",
      intakeEnabled: true,
      meeting,
    });
    await separateIntake.capture(inquiry);
    await worker.process();
    const separateEmail = sent.at(-1);
    assert.equal(separateEmail?.subject, "We received your inquiry");
    const separateLink = separateEmail?.message
      .split("\n")
      .find((line) => line.startsWith("http://"));
    assert.ok(separateLink);
    const separateToken = new URL(separateLink).hash.slice(1);
    assert.notEqual(separateToken, first.token);
    await intake.qualify(separateToken, answers);
    assert.ok(
      (await intake.availability(separateToken)).slots.some(
        (slot) => slot === startsAt,
      ),
    );
    await intake.book(separateToken, startsAt);
    const separate = await separateStore.snapshot();
    assert.equal(separate.leads.length, 1);
    assert.equal(separate.appointments?.[0]?.startsAt, startsAt);
    assert.ok(
      separate.activities?.some(
        (activity) => activity.kind === "qualification",
      ),
    );
    assert.equal((await store.snapshot()).leads.length, 2);
  } finally {
    await db.close();
  }
});
