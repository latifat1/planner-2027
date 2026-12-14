// npm run test:e2e — needs `npm run dev` (or E2E_BASE_URL), Google Chrome installed,
// and e2e.local.json ({ "email", "password" } of the TEST account, git-ignored).
// Opens the theme popover on several pages (desktop rail + phone header), changes
// the theme, then checks that the day-label quick menu still opens.
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright-core";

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

const VIEWPORTS = [
  { name: "ordinateur", viewport: { width: 1366, height: 650 } },
  { name: "mobile", viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true },
];

async function open(vp, path) {
  const ctx = await browser.newContext({ ...vp, storageState });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  return { ctx, page, errors };
}

const themeDialog = (page) => page.getByRole("dialog", { name: "Thème" });

/** Clicks a theme and waits for its Server Action (profile save) to answer. */
async function pickTheme(page, name) {
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && !!r.request().headers()["next-action"]);
  await themeDialog(page).getByRole("button", { name }).click();
  await saved;
}

for (const vp of VIEWPORTS) {
  describe(`popover du thème (${vp.name})`, () => {
    for (const path of ["/accueil", "/calendrier", "/vision"]) {
      it(`s'ouvre et change le thème sur ${path}`, async () => {
        const { ctx, page, errors } = await open(vp, path);
        try {
          const button = page.getByRole("button", { name: "Changer de thème" }).filter({ visible: true });
          await button.click();
          await themeDialog(page).waitFor({ state: "visible", timeout: 5_000 });
          assert.equal(await button.getAttribute("aria-expanded"), "true");

          const ocean = themeDialog(page).getByRole("button", { name: "Océan" });
          await pickTheme(page, "Océan");
          await page.waitForFunction(() => document.documentElement.dataset.theme === "ocean");
          assert.equal(await ocean.getAttribute("aria-pressed"), "true");
          assert.ok(await themeDialog(page).isVisible(), "le popover reste ouvert après le choix");

          // Back to the default theme (also saved in the profile).
          await pickTheme(page, "Terracotta");
          await page.waitForFunction(() => document.documentElement.dataset.theme === "terracotta");
          await page.keyboard.press("Escape");
          await themeDialog(page).waitFor({ state: "hidden" });
          // The native dialog closes at once; React updates aria-expanded right after.
          await button.and(page.locator('[aria-expanded="false"]')).waitFor({ timeout: 5_000 });
          assert.deepEqual(errors, []);
        } finally {
          await ctx.close();
        }
      });
    }
  });
}

describe("menu rapide des étiquettes", () => {
  it("clic droit sur un jour (ordinateur)", async () => {
    const { ctx, page, errors } = await open(VIEWPORTS[0], "/calendrier?mois=2026-12");
    try {
      await page.getByRole("button", { name: /^Ouvrir le mercredi 16 décembre/ }).click({ button: "right", position: { x: 6, y: 6 } }); // corner: the day's tasks are clickable labels
      await page.getByRole("menu").waitFor({ state: "visible", timeout: 5_000 });
      assert.ok((await page.getByRole("menuitemradio").count()) >= 2);
      await page.keyboard.press("Escape");
      await page.getByRole("menu").waitFor({ state: "hidden" });
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });

  it("appui long sur un jour (mobile), sans ouvrir le panneau du jour", async () => {
    const { ctx, page, errors } = await open(VIEWPORTS[1], "/calendrier?mois=2026-12");
    try {
      const day = page.getByRole("button", { name: /^Mercredi 16 décembre/ });
      const box = await day.boundingBox();
      const point = { pointerType: "touch", isPrimary: true, bubbles: true, clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
      await day.dispatchEvent("pointerdown", point);
      await page.getByRole("menu").waitFor({ state: "visible", timeout: 5_000 });
      await day.dispatchEvent("pointerup", point);
      await day.dispatchEvent("click", { bubbles: true });
      assert.equal(await page.locator("dialog[open]").count(), 0);
      await page.keyboard.press("Escape");
      await page.getByRole("menu").waitFor({ state: "hidden" });
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
});
