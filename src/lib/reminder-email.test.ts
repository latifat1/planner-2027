// npm test — reminder e-mail template + Brevo client (fake fetch, no real call).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildReminderEmail, formatOccurrence, formatTime } from "./reminder-email.ts";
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
  it("short precise subject: title and time", () => {
    assert.equal(buildReminderEmail(base).subject, "Rappel : Revue de la semaine à 18h00");
    const paris = buildReminderEmail({ ...base, timeZone: "Europe/Paris" });
    assert.equal(paris.subject, "Rappel : Revue de la semaine à 19h00");
  });

  it("French content: title, time, linked goal, text link, text version", () => {
    const m = buildReminderEmail(base);
    assert.match(m.html, /aujourd&#39;hui à 18h00/);
    assert.match(m.html, /Objectif lié : Lancer mon planner/);
    assert.match(m.html, /href="https:\/\/app\.test\/r\/abc"[^>]*>Ouvrir mon planner</);
    assert.match(m.html, /lang="fr"/);
    assert.equal(
      m.text,
      [
        "Bonjour,",
        "",
        "Voici ton rappel :",
        "Revue de la semaine",
        "Prévu aujourd'hui à 18h00.",
        "Objectif lié : Lancer mon planner",
        "",
        "Ouvrir mon planner :",
        "https://app.test/r/abc",
        "",
        "--",
        "Tu reçois ce message parce que tu as programmé ce rappel dans Planner 2027.",
        "Pour ne plus le recevoir, désactive-le dans Mes rappels :",
        "https://app.test/rappels",
      ].join("\n"),
    );
  });

  it("transactional look: white, plain text link, no button, no image, few colors", () => {
    const c = THEMES.find((t) => t.id === "terracotta")!.colors;
    const m = buildReminderEmail(base);
    assert.match(m.html, /<body style="[^"]*background:#ffffff/);
    assert.ok(!/<img|<table|<button|border-radius|display:none/i.test(m.html));
    assert.ok(!m.html.includes(`background:${c.accent}`), "pas de bouton coloré");
    const colors = new Set(m.html.match(/#[0-9a-f]{6}\b/gi)!.map((x) => x.toLowerCase()));
    assert.ok(colors.size <= 5, `trop de couleurs : ${[...colors]}`);
    assert.ok(!/gratuit|offre|promo|découvr|profite|exclusi|!/i.test(m.text + m.subject), "aucun mot marketing");
  });

  it("dates further away read naturally", () => {
    const m = buildReminderEmail({ ...base, occurrence: "2027-01-01T09:00:00Z" });
    assert.match(m.text, /Prévu le 1er janv\. à 9h00\./);
    assert.equal(m.subject, "Rappel : Revue de la semaine à 9h00");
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
    assert.match(m.text, /^Bonjour,\n\nCeci est un rappel de test\./);
  });

  it("formatOccurrence / formatTime in the user's timezone", () => {
    assert.equal(formatTime("2026-12-15T05:30:00Z", "Africa/Abidjan"), "5h30");
    assert.equal(formatTime("2026-12-14T17:00:00Z", "Europe/Paris"), "18h00");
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
