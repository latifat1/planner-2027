// npm test — reminder e-mail template + Brevo client (fake fetch, no real call).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildReminderEmail, formatOccurrence } from "./reminder-email.ts";
import { createBrevo } from "./brevo.ts";
import { THEMES } from "./themes.ts";

const NOW = new Date("2026-12-14T10:00:00Z");
const base = {
  title: "Revue de la semaine",
  occurrence: "2026-12-14T18:00:00.000Z",
  timeZone: "Africa/Abidjan",
  link: { kind: "goal" as const, title: "Lancer mon planner" },
  openUrl: "https://app.test/r/abc",
  settingsUrl: "https://app.test/rappels",
  now: NOW,
};

describe("reminder e-mail", () => {
  it("French content: title, time, linked goal, button, text version", () => {
    const m = buildReminderEmail(base);
    assert.equal(m.subject, "Rappel : Revue de la semaine");
    assert.match(m.html, /Aujourd&#39;hui à 18h00/);
    assert.match(m.html, /Objectif lié : Lancer mon planner/);
    assert.match(m.html, /href="https:\/\/app\.test\/r\/abc"[^>]*>Ouvrir mon planner</);
    assert.match(m.html, /lang="fr"/);
    assert.match(m.text, /Revue de la semaine\nAujourd'hui à 18h00\nObjectif lié : Lancer mon planner/);
    assert.match(m.text, /Ouvrir mon planner : https:\/\/app\.test\/r\/abc/);
  });

  it("uses the Terracotta colors from themes.ts", () => {
    const c = THEMES.find((t) => t.id === "terracotta")!.colors;
    const m = buildReminderEmail(base);
    assert.ok(m.html.includes(`background:${c.accent}`));
    assert.ok(m.html.includes(`color:${c["on-accent"]}`));
  });

  it("escapes HTML in titles", () => {
    const m = buildReminderEmail({ ...base, title: `<script>alert("x")</script> & co`, link: null });
    assert.ok(!m.html.includes("<script>"));
    assert.match(m.html, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt; &amp; co/);
    assert.ok(!/lié/.test(m.text));
  });

  it("test e-mails are labelled", () => {
    const m = buildReminderEmail({ ...base, isTest: true });
    assert.match(m.subject, /^\[Test\] /);
    assert.match(m.text, /^Ceci est un rappel de test\./);
  });

  it("formatOccurrence in the user's timezone", () => {
    assert.equal(formatOccurrence("2026-12-15T05:30:00Z", "Africa/Abidjan", NOW), "Demain à 5h30");
    assert.equal(formatOccurrence("2026-12-14T17:00:00Z", "Europe/Paris", NOW), "Aujourd'hui à 18h00");
  });
});

describe("Brevo client (fake fetch)", () => {
  type Call = { url: string; init: RequestInit };
  const fakeFetch = (status: number, body: unknown, calls: Call[]) =>
    (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init! });
      return new Response(JSON.stringify(body), { status });
    }) as typeof fetch;

  it("POST /v3/smtp/email with the sender, both versions and the key header", async () => {
    const calls: Call[] = [];
    const brevo = createBrevo({ apiKey: "k", senderEmail: "rappels@mon-domaine.fr", senderName: "Planner 2027", fetch: fakeFetch(201, { messageId: "<id@brevo>" }, calls) });
    const r = await brevo.sendEmail({ to: "a@b.fr", subject: "S", html: "<p>H</p>", text: "T" });
    assert.deepEqual(r, { ok: true, messageId: "<id@brevo>" });
    assert.equal(calls[0].url, "https://api.brevo.com/v3/smtp/email");
    assert.equal((calls[0].init.headers as Record<string, string>)["api-key"], "k");
    const body = JSON.parse(String(calls[0].init.body));
    assert.deepEqual(body.sender, { email: "rappels@mon-domaine.fr", name: "Planner 2027" });
    assert.deepEqual(body.to, [{ email: "a@b.fr" }]);
    assert.equal(body.htmlContent, "<p>H</p>");
    assert.equal(body.textContent, "T");
  });

  it("errors are returned, without the key", async () => {
    const brevo = createBrevo({ apiKey: "secret-key", senderEmail: "s@x.fr", senderName: "P", fetch: fakeFetch(401, { message: "Key not found" }, []) });
    const r = await brevo.sendEmail({ to: "a@b.fr", subject: "S", html: "H", text: "T" });
    assert.equal(r.ok, false);
    assert.ok(!r.ok && r.error === "Brevo 401 : Key not found");
    assert.ok(!JSON.stringify(r).includes("secret-key"));
  });

  it("WhatsApp: disabled without sender + template, then POST /v3/whatsapp/sendMessage", async () => {
    const off = createBrevo({ apiKey: "k", senderEmail: "s@x.fr", senderName: "P", fetch: fakeFetch(201, {}, []) });
    assert.equal(off.whatsappEnabled, false);
    assert.deepEqual(await off.sendWhatsApp({ to: "+2250700000000", params: {} }), { ok: false, error: "WhatsApp non configuré" });

    const calls: Call[] = [];
    const on = createBrevo({ apiKey: "k", senderEmail: "s@x.fr", senderName: "P", whatsappSender: "+33600000000", whatsappTemplateId: "12", fetch: fakeFetch(201, { messageId: "w1" }, calls) });
    assert.equal(on.whatsappEnabled, true);
    await on.sendWhatsApp({ to: "+2250700000000", params: { titre: "T", heure: "18h00" } });
    assert.equal(calls[0].url, "https://api.brevo.com/v3/whatsapp/sendMessage");
    assert.deepEqual(JSON.parse(String(calls[0].init.body)), {
      templateId: 12,
      senderNumber: "+33600000000",
      contactNumbers: ["2250700000000"],
      params: { titre: "T", heure: "18h00" },
    });
  });
});
