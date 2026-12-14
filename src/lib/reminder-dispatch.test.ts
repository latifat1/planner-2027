// npm test — sending logic with an in-memory store and a FAKE Brevo (no real call).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_TESTS_PER_HOUR,
  SKIP_TEST_ADDRESS,
  emailSkipReason,
  isAllowedAppUrl,
  maskEmail,
  processDue,
  sendTest,
  type DeliveryPatch,
  type DeliveryRow,
  type ReminderPatch,
  type ReminderStore,
  type Senders,
} from "./reminder-dispatch.ts";
import type { ClaimedReminderRow, ReminderChannel } from "../types/database.ts";

const NOW = new Date("2026-12-14T18:00:30Z"); // Abidjan = UTC
const OCC = "2026-12-14T18:00:00+00:00";
const APP = "https://planner.example.app";

type Delivery = DeliveryRow & {
  reminder_id: string;
  user_id: string;
  scheduled_for: string | null;
  is_test: boolean;
  error?: string | null;
  provider_message_id?: string | null;
  created_at: string;
};

function reminder(over: Partial<ClaimedReminderRow> = {}): ClaimedReminderRow {
  return {
    id: "r1",
    user_id: "u1",
    title: "Revue de la semaine",
    schedule: { type: "weekly", time: "18:00", days: [1] },
    channels: ["email"],
    next_run_at: OCC,
    retry_count: 0,
    goal_title: null,
    task_title: "Préparer la démo",
    task_due_date: "2026-12-15",
    email: "marie@planner-mail.fr",
    timezone: "Africa/Abidjan",
    phone: null,
    whatsapp_consent: false,
    is_test_account: false,
    ...over,
  };
}

function memoryStore(due: ClaimedReminderRow[], deliveries: Delivery[] = []) {
  const finished: { id: string; expected: string; patch: ReminderPatch }[] = [];
  let n = deliveries.length;
  const store: ReminderStore = {
    async claimDue() {
      return due.splice(0);
    },
    async listDeliveries(reminderId, scheduledFor) {
      return deliveries.filter((d) => d.reminder_id === reminderId && d.scheduled_for === scheduledFor && !d.is_test);
    },
    async createDelivery(row) {
      if (!row.is_test && deliveries.some((d) => !d.is_test && d.reminder_id === row.reminder_id && d.channel === row.channel && d.scheduled_for === row.scheduled_for)) {
        return null;
      }
      const d: Delivery = { ...row, id: `d${++n}`, status: "pending", open_token: `tok${n}`, created_at: NOW.toISOString() };
      deliveries.push(d);
      return d;
    },
    async updateDelivery(id, patch: DeliveryPatch) {
      Object.assign(deliveries.find((d) => d.id === id)!, patch);
    },
    async finishReminder(id, expected, patch) {
      finished.push({ id, expected, patch });
    },
    async countRecentTests(userId) {
      return deliveries.filter((d) => d.is_test && d.user_id === userId).length;
    },
    async nextReminderForTest() {
      return reminder();
    },
  };
  return { store, deliveries, finished };
}

function fakeBrevo(results: ("ok" | "fail")[] = []) {
  const sent: { to: string; subject: string; html: string; text: string }[] = [];
  const senders: Senders = {
    whatsappEnabled: false,
    async sendEmail(m) {
      const r = results.shift() ?? "ok";
      if (r === "fail") return { ok: false, error: "Brevo 503" };
      sent.push(m);
      return { ok: true, messageId: `<msg${sent.length}@brevo>` };
    },
    async sendWhatsApp() {
      throw new Error("WhatsApp must not be called");
    },
  };
  return { senders, sent };
}

const opts = { appUrl: APP, now: () => NOW };

describe("processDue", () => {
  it("sends the e-mail, records it and advances next_run_at", async () => {
    const { store, deliveries, finished } = memoryStore([reminder()]);
    const { senders, sent } = fakeBrevo();
    const s = await processDue(store, senders, opts);
    assert.deepEqual(s, { claimed: 1, sent: 1, failed: 0, skipped: 0, uncertain: 0, retried: 0, errors: 0 });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, "marie@planner-mail.fr");
    assert.match(sent[0].html, /https:\/\/planner\.example\.app\/r\/tok1/);
    assert.match(sent[0].text, /Tâche liée : Préparer la démo/);
    assert.equal(deliveries[0].status, "sent");
    assert.equal(deliveries[0].scheduled_for, OCC);
    assert.equal(deliveries[0].provider_message_id, "<msg1@brevo>");
    assert.deepEqual(finished[0].patch, { next_run_at: "2026-12-21T18:00:00.000Z", retry_count: 0, locked_until: null });
  });

  it("a one-off reminder is turned off after sending", async () => {
    const { store, finished } = memoryStore([reminder({ schedule: { type: "once", at: "2026-12-14T18:00" } })]);
    await processDue(store, fakeBrevo().senders, opts);
    assert.deepEqual(finished[0].patch, { next_run_at: null, is_active: false, retry_count: 0, locked_until: null });
  });

  it("test account: never sent, status skipped « adresse de test » (cron too)", async () => {
    const { store, deliveries, finished } = memoryStore([reminder({ is_test_account: true })]);
    const { senders, sent } = fakeBrevo();
    const s = await processDue(store, senders, opts);
    assert.equal(sent.length, 0);
    assert.equal(s.skipped, 1);
    assert.equal(deliveries[0].status, "skipped");
    assert.equal(deliveries[0].error, SKIP_TEST_ADDRESS);
    assert.equal(finished[0].patch.next_run_at, "2026-12-21T18:00:00.000Z");
  });

  it("failure: retried 2 min later, then 10 min, then next occurrence", async () => {
    const deliveries: Delivery[] = [];
    // 1st attempt fails → retry_count 1, locked 2 min
    let m = memoryStore([reminder()], deliveries);
    await processDue(m.store, fakeBrevo(["fail"]).senders, opts);
    assert.equal(deliveries[0].status, "failed");
    assert.deepEqual(m.finished[0].patch, { next_run_at: OCC, retry_count: 1, locked_until: "2026-12-14T18:02:30.000Z" });
    // 2nd attempt fails → retry_count 2, locked 10 min (same delivery row reused)
    m = memoryStore([reminder({ retry_count: 1 })], deliveries);
    await processDue(m.store, fakeBrevo(["fail"]).senders, opts);
    assert.equal(deliveries.length, 1);
    assert.deepEqual(m.finished[0].patch, { next_run_at: OCC, retry_count: 2, locked_until: "2026-12-14T18:10:30.000Z" });
    // 3rd attempt fails → give up this occurrence
    m = memoryStore([reminder({ retry_count: 2 })], deliveries);
    const s = await processDue(m.store, fakeBrevo(["fail"]).senders, opts);
    assert.equal(s.retried, 0);
    assert.equal(deliveries[0].status, "failed");
    assert.deepEqual(m.finished[0].patch, { next_run_at: "2026-12-21T18:00:00.000Z", retry_count: 0, locked_until: null });
  });

  it("retry after a failure that then succeeds", async () => {
    const deliveries: Delivery[] = [];
    await processDue(memoryStore([reminder()], deliveries).store, fakeBrevo(["fail"]).senders, opts);
    const m = memoryStore([reminder({ retry_count: 1 })], deliveries);
    const { senders, sent } = fakeBrevo(["ok"]);
    await processDue(m.store, senders, opts);
    assert.equal(sent.length, 1);
    assert.equal(deliveries[0].status, "sent");
    assert.equal(m.finished[0].patch.retry_count, 0);
  });

  it("interrupted run (row still pending): marked uncertain, NOT re-sent", async () => {
    const deliveries: Delivery[] = [
      { id: "d1", reminder_id: "r1", user_id: "u1", channel: "email", scheduled_for: OCC, is_test: false, status: "pending", open_token: "t", created_at: NOW.toISOString() },
    ];
    const m = memoryStore([reminder()], deliveries);
    const { senders, sent } = fakeBrevo();
    const s = await processDue(m.store, senders, opts);
    assert.equal(sent.length, 0);
    assert.equal(s.uncertain, 1);
    assert.equal(deliveries[0].status, "uncertain");
    assert.equal(m.finished[0].patch.next_run_at, "2026-12-21T18:00:00.000Z");
  });

  it("already sent for this occurrence (e.g. two runs): no second e-mail", async () => {
    const deliveries: Delivery[] = [
      { id: "d1", reminder_id: "r1", user_id: "u1", channel: "email", scheduled_for: OCC, is_test: false, status: "sent", open_token: "t", created_at: NOW.toISOString() },
    ];
    const { senders, sent } = fakeBrevo();
    await processDue(memoryStore([reminder()], deliveries).store, senders, opts);
    assert.equal(sent.length, 0);
  });

  it("WhatsApp not configured / push only: skipped or ignored, never sent", async () => {
    const both: ReminderChannel[] = ["push", "email", "whatsapp"];
    const { store, deliveries } = memoryStore([reminder({ channels: both, phone: "+2250700000000", whatsapp_consent: true })]);
    const { senders, sent } = fakeBrevo();
    await processDue(store, senders, opts);
    assert.equal(sent.length, 1);
    assert.deepEqual(deliveries.map((d) => [d.channel, d.status, d.error ?? null]), [
      ["email", "sent", null],
      ["whatsapp", "skipped", "WhatsApp non configuré"],
    ]);
  });

  it("a store error on one reminder does not stop the others", async () => {
    const m = memoryStore([reminder({ id: "bad" }), reminder({ id: "r2" })]);
    const orig = m.store.listDeliveries;
    m.store.listDeliveries = async (id, s) => (id === "bad" ? Promise.reject(new Error("db")) : orig(id, s));
    const s = await processDue(m.store, fakeBrevo().senders, opts);
    assert.equal(s.errors, 1);
    assert.equal(s.sent, 1);
  });
});

describe("sendTest", () => {
  it("sends the next reminder by e-mail, marked as a test", async () => {
    const { store, deliveries } = memoryStore([]);
    const { senders, sent } = fakeBrevo();
    const r = await sendTest("u1", store, senders, { appUrl: "http://10.10.10.16:3000", now: () => NOW });
    assert.equal(r.status, "sent");
    assert.match(r.message, /m\*\*\*@planner-mail\.fr/);
    assert.match(sent[0].subject, /^\[Test\] Rappel : /);
    assert.match(sent[0].html, /http:\/\/10\.10\.10\.16:3000\/r\//);
    assert.equal(deliveries[0].is_test, true);
    assert.equal(deliveries[0].scheduled_for, null);
  });

  it(`at most ${MAX_TESTS_PER_HOUR} per hour`, async () => {
    const { store } = memoryStore([]);
    const { senders } = fakeBrevo();
    for (let i = 0; i < MAX_TESTS_PER_HOUR; i++) await sendTest("u1", store, senders, opts);
    const r = await sendTest("u1", store, senders, opts);
    assert.equal(r.error, true);
  });

  it("test account: skipped « adresse de test », no call to Brevo", async () => {
    const m = memoryStore([]);
    m.store.nextReminderForTest = async () => reminder({ is_test_account: true });
    const { senders, sent } = fakeBrevo();
    const r = await sendTest("u1", m.store, senders, opts);
    assert.equal(sent.length, 0);
    assert.equal(r.status, "skipped");
    assert.match(r.message, /adresse de test/);
  });
});

describe("rules", () => {
  it("emailSkipReason", () => {
    assert.equal(emailSkipReason("a@gmail.com", false), null);
    assert.equal(emailSkipReason("a@gmail.com", true), SKIP_TEST_ADDRESS);
    for (const e of ["a@example.com", "a@foo.test", "a@x.invalid", "a@localhost", "a@mail.example"]) {
      assert.equal(emailSkipReason(e, false), SKIP_TEST_ADDRESS, e);
    }
    assert.equal(emailSkipReason(null, false), "pas d'adresse e-mail");
  });

  it("isAllowedAppUrl", () => {
    assert.ok(isAllowedAppUrl("https://planner.example.app", APP));
    assert.ok(isAllowedAppUrl("http://localhost:3000", APP));
    assert.ok(isAllowedAppUrl("http://10.10.10.16:3000", APP));
    assert.ok(isAllowedAppUrl("http://192.168.1.20:3000", APP));
    assert.ok(!isAllowedAppUrl("https://evil.example.org", APP));
    assert.ok(!isAllowedAppUrl("javascript:alert(1)", APP));
    assert.ok(!isAllowedAppUrl(42, APP));
  });

  it("maskEmail", () => {
    assert.equal(maskEmail("marie@planner-mail.fr"), "m***@planner-mail.fr");
  });
});
