// npm run test:e2e — sign-up password field: rules, strength meter, show / hide.
// Never creates an account: only weak passwords are submitted (refused before sending).
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const VIEWPORTS = [
  { name: "ordinateur", viewport: { width: 1366, height: 900 } },
  { name: "mobile", viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true },
];

let browser;
before(async () => {
  browser = await chromium.launch({ channel: "chrome", headless: true });
});
after(async () => {
  await browser?.close();
});

for (const vp of VIEWPORTS) {
  describe(`mot de passe à l'inscription (${vp.name})`, () => {
    it("règles, force, afficher / masquer, refus côté formulaire", async () => {
      const ctx = await browser.newContext(vp);
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      const signUpCalls = [];
      page.on("request", (r) => r.url().includes("/auth/v1/signup") && signUpCalls.push(r.url()));
      try {
        await page.goto(`${BASE}/inscription`);
        const pw = page.getByLabel("Mot de passe", { exact: true });
        const meter = page.getByRole("meter", { name: "Force du mot de passe" });
        await page.getByLabel("Prénom").fill("Test");
        await page.getByLabel("E-mail").fill("lea.martin@example.com");

        await pw.fill("abc");
        assert.equal(await meter.getAttribute("aria-valuetext"), "faible");
        await page.getByText("Ajoute au moins une majuscule (A–Z).").waitFor();
        await page.getByText("Ajoute au moins un chiffre.").waitFor();

        await pw.fill("LeaMartin2026x");
        await page.getByText("N'utilise pas ton adresse e-mail dans ton mot de passe.").waitFor();
        await pw.fill("MonPlanner42x");
        await page.getByText("Évite les mots trop évidents comme « planner ».").waitFor();

        await pw.fill("Riviere42b");
        assert.equal(await meter.getAttribute("aria-valuetext"), "moyen");
        await pw.fill("Riviere42bleue");
        assert.equal(await meter.getAttribute("aria-valuetext"), "solide");

        // Show / hide.
        assert.equal(await pw.getAttribute("type"), "password");
        await page.getByRole("button", { name: "Afficher le mot de passe" }).click();
        assert.equal(await pw.getAttribute("type"), "text");
        await page.getByRole("button", { name: "Masquer le mot de passe" }).click();
        assert.equal(await pw.getAttribute("type"), "password");

        // A weak password is refused before anything is sent.
        await pw.fill("abcdefghij");
        await page.getByRole("button", { name: "Créer mon compte" }).click();
        const alert = page.getByRole("alert").filter({ hasText: "Mot de passe à renforcer" });
        await alert.waitFor();
        assert.match(await alert.textContent(), /Mot de passe à renforcer : Ajoute au moins une majuscule \(A–Z\)\. Ajoute au moins un chiffre\./);
        assert.equal(new URL(page.url()).pathname, "/inscription");
        assert.deepEqual(signUpCalls, []);
        assert.deepEqual(errors, []);
      } finally {
        await ctx.close();
      }
    });
  });
}

describe("connexion", () => {
  it("afficher / masquer, sans règles de force (anciens mots de passe acceptés)", async () => {
    const ctx = await browser.newContext(VIEWPORTS[1]);
    const page = await ctx.newPage();
    try {
      await page.goto(`${BASE}/connexion`);
      const pw = page.getByLabel("Mot de passe", { exact: true });
      await pw.fill("ancien");
      assert.equal(await page.getByRole("meter").count(), 0);
      await page.getByRole("button", { name: "Afficher le mot de passe" }).click();
      assert.equal(await pw.getAttribute("type"), "text");
    } finally {
      await ctx.close();
    }
  });
});
