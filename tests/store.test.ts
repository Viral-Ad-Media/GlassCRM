import { test } from "node:test";
import assert from "node:assert/strict";
import { migrate } from "../server/migrate.js";
import { Store } from "../server/store.js";
import { database } from "./helpers.js";
import {
  leadInput,
  dealInput,
  currency,
  metrics,
  type Lead,
  type Deal,
} from "../shared.js";
test("PostgreSQL stores records, enforces relationships, and rolls back failed activity writes", async () => {
  const db = await database();
  const store = new Store(db.pool);
  try {
    const lead = (await store.save("leads", {
      name: "Alice",
      company: "Acme",
      email: "alice@example.com",
      status: "New",
      value: 12345.67,
    })) as Lead;
    assert.equal(lead.origin, "manual");
    await store.tagLeads([lead.id], "Fitness", "add");
    await store.tagLeads([lead.id], "fitness", "add");
    assert.deepEqual((await store.snapshot()).leads[0]?.tags, ["Fitness"]);
    await store.save(
      "leads",
      {
        name: lead.name,
        company: lead.company,
        email: lead.email,
        status: "Contacted",
        value: lead.value,
        origin: "inquiry",
      },
      lead.id,
    );
    assert.equal((await store.snapshot()).leads[0]?.origin, "manual");
    assert.deepEqual((await store.snapshot()).leads[0]?.tags, ["Fitness"]);
    await store.tagLeads([lead.id], "FITNESS", "remove");
    assert.deepEqual((await store.snapshot()).leads[0]?.tags, []);
    const deal = (await store.save("deals", {
      leadId: lead.id,
      title: "Contract",
      stageId: "new",
      value: 12345.67,
      probability: 20,
    })) as Deal;
    await assert.rejects(store.remove("leads", lead.id), /linked deals/);
    await assert.rejects(
      store.save("deals", {
        leadId: "142f8128-6941-42a6-a8c0-07e1ae748e2b",
        title: "Orphan",
        stageId: "new",
        value: 1,
        probability: 1,
      }),
      /existing lead/,
    );
    await store.save(
      "deals",
      {
        leadId: lead.id,
        title: deal.title,
        stageId: "won",
        value: deal.value,
        probability: 100,
      },
      deal.id,
    );
    await store.settings({
      workspaceName: "Acme",
      supportEmail: "",
      appearance: "dark",
    });
    const reopened = new Store(db.pool);
    const snapshot = await reopened.snapshot();
    assert.equal(snapshot.deals[0]?.stageId, "won");
    assert.equal(snapshot.settings.appearance, "dark");
    assert.equal(metrics(snapshot.deals, 30).revenue, 12345.67);
    assert.equal(currency(12345.67), "$12,345.67");
    await db.pool.query(
      "CREATE FUNCTION reject_event() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'activity unavailable'; END; $$ LANGUAGE plpgsql; CREATE TRIGGER reject_event BEFORE INSERT ON crm_events FOR EACH ROW EXECUTE FUNCTION reject_event()",
    );
    await assert.rejects(
      store.save("leads", {
        name: "Fail",
        company: "Acme",
        email: "fail@example.com",
        status: "New",
        value: 1,
      }),
      /activity unavailable/,
    );
    assert.equal((await store.snapshot()).leads.length, 1);
    await db.pool.query("DROP TRIGGER reject_event ON crm_events");
    await store.remove("deals", deal.id);
    await store.remove("leads", lead.id);
    assert.equal((await store.snapshot()).leads.length, 0);
  } finally {
    await db.close();
  }
});
test("shared validation rejects invalid records", () => {
  const lead = {
    name: "A",
    company: "B",
    email: "a@example.com",
    status: "New",
    value: 1,
  };
  assert.equal(leadInput.safeParse({ ...lead, value: -1 }).success, false);
  assert.equal(leadInput.safeParse({ ...lead, email: "bad" }).success, false);
  assert.equal(
    leadInput.safeParse({ ...lead, ownerId: "other" }).success,
    false,
  );
  assert.equal(
    dealInput.safeParse({
      title: "X",
      leadId: "142f8128-6941-42a6-a8c0-07e1ae748e2b",
      stageId: "invalid",
      value: 1,
      probability: 101,
    }).success,
    false,
  );
});

test("the tag library backfills legacy tags and keeps tags without assigned leads", async () => {
  const db = await database();
  try {
    const store = new Store(db.pool);
    const lead = (await store.save("leads", {
      name: "Legacy contact",
      company: "Lead Studio",
      email: "legacy-tags@example.com",
      status: "New",
      value: 0,
      tags: ["Prospect"],
    })) as Lead;
    await db.pool.query("DROP TABLE crm_tags");
    await migrate(db.pool, db.auth);
    assert.deepEqual((await store.snapshot()).tags, [
      { key: "prospect", name: "Prospect" },
    ]);

    await Promise.all([
      store.createTag("New audience"),
      store.createTag("new audience"),
    ]);
    let snapshot = await store.snapshot();
    assert.equal(
      snapshot.tags?.filter(({ key }) => key === "new audience").length,
      1,
    );
    assert.deepEqual(snapshot.leads[0]?.tags, ["Prospect"]);
    await store.tagLeads([lead.id], "New audience", "add");
    snapshot = await store.snapshot();
    assert.deepEqual(snapshot.leads[0]?.tags, ["Prospect", "New audience"]);
    await store.tagLeads([lead.id], "NEW AUDIENCE", "remove");
    await migrate(db.pool, db.auth);
    snapshot = await store.snapshot();
    assert.ok(snapshot.tags?.some(({ key }) => key === "new audience"));
    assert.deepEqual(snapshot.leads[0]?.tags, ["Prospect"]);
  } finally {
    await db.close();
  }
});
