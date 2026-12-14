// npm test — the Edge Function's copies (supabase/functions/_shared) must match src.
// Fix with: npm run edge:sync
import { it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EDGE_SHARED_FILES } from "../../scripts/sync-edge-shared.mjs";

it("supabase/functions/_shared is up to date (npm run edge:sync)", () => {
  const root = new URL("../../", import.meta.url);
  for (const file of EDGE_SHARED_FILES) {
    const src = readFileSync(new URL(`src/${file}`, root), "utf8");
    const copy = readFileSync(new URL(`supabase/functions/_shared/${file}`, root), "utf8");
    assert.equal(copy, src, `${file} differs: run npm run edge:sync`);
  }
});
