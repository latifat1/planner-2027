// npm test — day labels: readable tint in every theme + name validation.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { THEMES, contrast, type Token } from "./themes.ts";
import { DEFAULT_DAY_LABELS, LABEL_SOLID, LABEL_TINT, LABEL_TINT_ALPHA, normalizeLabelName } from "./day-labels.ts";

const COLORS = ["clay", "sage", "ocean", "umber", "taupe", "moss", "slate", "ink"] as const;

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** fg at `alpha` over an opaque bg, like the browser composites bg-x/14. */
const over = (fg: string, bg: string, alpha: number) =>
  "#" + rgb(fg).map((c, i) => Math.round(c * alpha + rgb(bg)[i] * (1 - alpha)).toString(16).padStart(2, "0")).join("");

describe("day labels", () => {
  for (const theme of THEMES) {
    it(`${theme.id}: text readable on every tinted day, stripe visible`, () => {
      const c = theme.colors;
      for (const color of COLORS) {
        const shade = c[`tile-${color}-text` as Token];
        const tinted = over(shade, c.surface, LABEL_TINT_ALPHA);
        for (const fg of ["text", "text-muted"] as const) {
          const r = contrast(c[fg], tinted);
          assert.ok(r >= 4.5, `${color}: ${fg} on tint ${r.toFixed(2)} < 4.5`);
        }
        const s = contrast(shade, c.surface);
        assert.ok(s >= 3, `${color}: stripe vs surface ${s.toFixed(2)} < 3`);
      }
    });
  }

  it("class maps cover every color and match the tint opacity", () => {
    for (const color of COLORS) {
      assert.equal(LABEL_TINT[color], `bg-tile-${color}-text/${Math.round(LABEL_TINT_ALPHA * 100)}`);
      assert.equal(LABEL_SOLID[color], `bg-tile-${color}-text`);
    }
  });

  it("default labels: 6, valid names, same as the migration", () => {
    assert.equal(DEFAULT_DAY_LABELS.length, 6);
    for (const l of DEFAULT_DAY_LABELS) assert.equal(normalizeLabelName(l.name), l.name);
    const sql = new URL("../../supabase/migrations/20261210000000_day_labels.sql", import.meta.url);
    const text = readFileSync(sql, "utf8");
    DEFAULT_DAY_LABELS.forEach((l, i) => assert.ok(text.includes(`(uid, '${l.name}', '${l.color}', ${i})`), l.name));
  });

  it("normalizeLabelName", () => {
    assert.equal(normalizeLabelName("  Rendez-vous  "), "Rendez-vous");
    assert.equal(normalizeLabelName("A   B"), "A B");
    assert.equal(normalizeLabelName("   "), null);
    assert.equal(normalizeLabelName("x".repeat(21)), null);
    assert.equal(normalizeLabelName("x".repeat(20)), "x".repeat(20));
    assert.equal(normalizeLabelName(42), null);
  });
});

