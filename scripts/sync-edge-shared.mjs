// Copies the pure modules used by the Edge Function into supabase/functions/_shared
// (same relative layout, so their ./x.ts and ../types/x.ts imports still work).
//   npm run edge:sync        → copy
//   (npm test checks that the copies are up to date)
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

export const EDGE_SHARED_FILES = [
  "lib/dates.ts",
  "lib/reminder-schedule.ts",
  "lib/themes.ts",
  "lib/reminder-email.ts",
  "lib/brevo.ts",
  "lib/reminder-dispatch.ts",
  "lib/reminder-store.ts",
  "types/database.ts",
];

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const file of EDGE_SHARED_FILES) {
    const to = join("supabase/functions/_shared", file);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(join("src", file), to);
  }
  console.log(`${EDGE_SHARED_FILES.length} fichiers copiés dans supabase/functions/_shared.`);
}
