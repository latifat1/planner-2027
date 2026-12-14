// npm run test:e2e — reminders sending, WITHOUT any real e-mail:
//   * the test account is flagged is_test_account (seed): the function marks the
//     send "skipped / adresse de test" and never calls Brevo. The test refuses to
//     click if the flag is missing (a fake address must never be e-mailed);
//   * the Brevo logic itself is covered by npm test (fake Brevo).
// Needs `npm run dev` with APP_URL in .env.local, and e2e.local.json.
// Against Vercel: E2E_BASE_URL=https://….vercel.app npm run test:e2e (the test button is
// dev-only: there the test checks that it is absent).
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";

process.loadEnvFile(new URL("../.env.local", import.meta.url));
const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const creds = JSON.parse(readFileSync(new URL("../e2e.local.json", import.meta.url), "utf8"));

let browser;
let storageState;

before(async () => {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/connexion`);
  await page.fill('input[name="email"]', creds.email);
  await page.fill('input[name="password"]', creds.password);
  await Promise.all([page.waitForURL("**/accueil", { timeout: 60_000 }), page.click('button[type="submit"]')]);
  storageState = await ctx.storageState();
  await ctx.close();
});

after(async () => {
  await browser?.close();
});

describe("lien des e-mails /r/<token>", () => {
  it("jeton inconnu, non connectée : passe par la connexion puis /rappels", async () => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto(`${BASE}/r/00000000-0000-4000-8000-000000000000`);
    const url = new URL(page.url());
    assert.equal(url.pathname, "/connexion");
    assert.equal(url.searchParams.get("next"), "/rappels");
    await ctx.close();
  });

  it("jeton invalide, connectée : /rappels", async () => {
    const ctx = await browser.newContext({ storageState });
    const page = await ctx.newPage();
    await page.goto(`${BASE}/r/pas-un-jeton`);
    assert.equal(new URL(page.url()).pathname, "/rappels");
    await ctx.close();
  });
});

// Dev server (localhost / local network) vs deployed site (Vercel). E2E_PRODUCTION=1 forces
// "deployed" for a local production build (next start).
const IS_DEV_SERVER = !process.env.E2E_PRODUCTION && /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+)$/.test(new URL(BASE).hostname);

describe("bouton « M'envoyer un rappel test » (développement)", () => {
  it("absent du site déployé", { skip: IS_DEV_SERVER && "serveur de développement" }, async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, storageState });
    const page = await ctx.newPage();
    try {
      await page.goto(`${BASE}/rappels`, { waitUntil: "networkidle" });
      await page.getByRole("heading", { level: 1 }).first().waitFor();
      assert.equal(await page.getByRole("button", { name: "M'envoyer un rappel test" }).count(), 0);
    } finally {
      await ctx.close();
    }
  });

  it("compte de test : rien n'est envoyé (adresse de test)", { skip: !IS_DEV_SERVER && "site déployé : bouton absent" }, async (t) => {
    // Safety first: the fake address must be flagged before anything is triggered.
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
    });
    const { data: auth } = await sb.auth.signInWithPassword(creds);
    const { data: profile, error } = await sb.from("profiles").select("is_test_account").eq("id", auth.user.id).single();
    if (error) return t.skip("migration reminder_sending non appliquée");
    assert.equal(profile.is_test_account, true, "compte de test non marqué : lance le seed avant ce test");

    const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, storageState });
    const page = await ctx.newPage();
    try {
      await page.goto(`${BASE}/rappels`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "M'envoyer un rappel test" }).click();
      const msg = page.getByRole("status").or(page.getByRole("alert")).filter({ hasText: /./ }).last();
      await msg.waitFor({ timeout: 40_000 });
      const text = await msg.textContent();
      if (/pas encore déployée|APP_URL manquant|injoignable/.test(text)) return t.skip(text);
      assert.match(text, /Non envoyé : adresse de test|par heure maximum/);
    } finally {
      await ctx.close();
    }
  });
});
