// npm test — WCAG AA contrast of every theme + consistency with globals.css.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { THEMES, TOKENS, contrast, parsePrefs, resolveThemeId, serializePrefs, type Token } from "./themes.ts";

const AA = 4.5; // normal text
const LARGE = 3; // large / bold text (white words on tiles)

/** [foreground, background, minimum ratio] */
const PAIRS: [Token | "white", Token, number][] = [
  ["text", "background", AA],
  ["text", "surface", AA],
  ["text", "surface-muted", AA],
  ["text-muted", "background", AA],
  ["text-muted", "surface", AA],
  ["text-muted", "surface-muted", AA],
  ["accent-text", "background", AA],
  ["accent-text", "surface", AA],
  ["on-accent", "accent", AA],
  ["on-accent", "accent-hover", AA],
  ["on-secondary", "secondary", AA],
  ["inverse-text", "inverse", AA],
  ["success", "surface", AA],
  ["info", "surface", AA],
  ...(["clay", "sage", "ocean", "umber", "taupe", "moss", "slate", "ink"] as const).flatMap(
    (t): [Token | "white", Token, number][] => [
      [`tile-${t}-text`, "surface", AA],
      ["white", `tile-${t}`, LARGE],
    ],
  ),
];

describe("themes", () => {
  it("12 themes, unique ids, all tokens defined as #rrggbb", () => {
    assert.equal(THEMES.length, 12);
    assert.equal(new Set(THEMES.map((t) => t.id)).size, THEMES.length);
    for (const t of THEMES) {
      for (const k of TOKENS) assert.match(t.colors[k], /^#[0-9a-f]{6}$/, `${t.id}: ${k}`);
    }
  });

  for (const t of THEMES) {
    it(`contrast AA — ${t.name}`, () => {
      const failures = PAIRS.flatMap(([fg, bg, min]) => {
        const ratio = contrast(fg === "white" ? "#ffffff" : t.colors[fg], t.colors[bg]);
        return ratio < min ? [`${fg} on ${bg}: ${ratio.toFixed(2)} < ${min}`] : [];
      });
      assert.deepEqual(failures, []);
    });
  }

  it("globals.css @theme defaults = Terracotta (first paint without data-theme)", () => {
    const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
    const terracotta = THEMES.find((t) => t.id === "terracotta")!;
    for (const k of TOKENS) {
      const m = css.match(new RegExp(`--color-${k}:\\s*(#[0-9a-f]{6})`));
      assert.equal(m?.[1], terracotta.colors[k], `--color-${k}`);
    }
  });
});

describe("theme preferences", () => {
  it("round-trips and falls back on invalid values", () => {
    const p = { theme: "ocean", themeDark: "foret", followSystem: true };
    assert.deepEqual(parsePrefs(serializePrefs(p)), p);
    assert.deepEqual(parsePrefs("nope|ocean|1"), { theme: "terracotta", themeDark: "minuit", followSystem: true });
    assert.deepEqual(parsePrefs(undefined), { theme: "terracotta", themeDark: "minuit", followSystem: false });
  });
  it("follows the device only when asked", () => {
    const p = { theme: "sauge", themeDark: "bordeaux", followSystem: true };
    assert.equal(resolveThemeId(p, true), "bordeaux");
    assert.equal(resolveThemeId(p, false), "sauge");
    assert.equal(resolveThemeId({ ...p, followSystem: false }, true), "sauge");
  });
});

describe("themes are free for everyone", () => {
  it("12 themes, no Premium notion", () => {
    assert.equal(THEMES.length, 12);
    for (const t of THEMES) assert.ok(!("premium" in t), t.id);
    const picker = readFileSync(new URL("../components/layout/ThemePicker.tsx", import.meta.url), "utf8");
    assert.ok(!/premium/i.test(picker), "ThemePicker ne doit plus parler de Premium");
  });
});
