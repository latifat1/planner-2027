// Calendar month math (pure, timezone-free: works on calendar dates).

export type MonthKey = { year: number; month: number }; // month 1–12

/** Navigable range: December 2026 → December 2027. */
export const FIRST_MONTH: MonthKey = { year: 2026, month: 12 };
export const LAST_MONTH: MonthKey = { year: 2027, month: 12 };

const index = (m: MonthKey) => m.year * 12 + (m.month - 1);
const fromIndex = (i: number): MonthKey => ({ year: Math.floor(i / 12), month: (i % 12) + 1 });

export function clampMonth(m: MonthKey): MonthKey {
  return fromIndex(Math.min(index(LAST_MONTH), Math.max(index(FIRST_MONTH), index(m))));
}

/** "2027-01" → MonthKey, or null if malformed. */
export function parseMonthParam(value: unknown): MonthKey | null {
  if (typeof value !== "string") return null;
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return { year: Number(m[1]), month };
}

export const monthParam = (m: MonthKey) => `${m.year}-${String(m.month).padStart(2, "0")}`;
/** First day as a Postgres date: "2027-01-01". */
export const monthStart = (m: MonthKey) => `${monthParam(m)}-01`;
export const daysInMonth = (m: MonthKey) => new Date(Date.UTC(m.year, m.month, 0)).getUTCDate();
export const monthEnd = (m: MonthKey) => `${monthParam(m)}-${String(daysInMonth(m)).padStart(2, "0")}`;

export const addMonths = (m: MonthKey, n: number) => fromIndex(index(m) + n);
export const isSameMonth = (a: MonthKey, b: MonthKey) => index(a) === index(b);
export const canGoPrev = (m: MonthKey) => index(m) > index(FIRST_MONTH);
export const canGoNext = (m: MonthKey) => index(m) < index(LAST_MONTH);

/** All navigable months, in order. */
export function navigableMonths(): MonthKey[] {
  const out: MonthKey[] = [];
  for (let i = index(FIRST_MONTH); i <= index(LAST_MONTH); i++) out.push(fromIndex(i));
  return out;
}

const MONTH_NAMES = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];
const MONTH_SHORT = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août", "Sep", "Oct", "Nov", "Déc"];
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const monthName = (m: MonthKey) => capitalize(MONTH_NAMES[m.month - 1]);
export const monthShort = (m: MonthKey) => MONTH_SHORT[m.month - 1];

export type GridDay = { iso: string; day: number; weekday: number /* 1 = lundi */ };

/**
 * Weeks of the month, Monday → Sunday. Days outside the month are null
 * (blank cells, as in docs/maquette/janvier.png).
 */
export function monthWeeks(m: MonthKey): (GridDay | null)[][] {
  const first = new Date(Date.UTC(m.year, m.month - 1, 1));
  const offset = (first.getUTCDay() + 6) % 7; // 0 = Monday
  const total = daysInMonth(m);
  const cells: (GridDay | null)[] = Array(offset).fill(null);
  for (let d = 1; d <= total; d++) {
    cells.push({
      iso: `${monthParam(m)}-${String(d).padStart(2, "0")}`,
      day: d,
      weekday: ((offset + d - 1) % 7) + 1,
    });
  }
  while (cells.length % 7) cells.push(null);
  const weeks: (GridDay | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** ISO week number (1–53) of a "YYYY-MM-DD" date. */
export function isoWeek(iso: string): number {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + 3); // Thursday of this week
  const dayOfYear = (d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86_400_000; // 0-based
  return 1 + Math.floor(dayOfYear / 7);
}

/** "Vendredi 15 janvier 2027" */
export function formatLongDay(iso: string): string {
  const s = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
  return capitalize(s);
}

/** "15 janv." */
export function formatShortDay(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${iso}T00:00:00Z`));
}

/** "18:30:00" → "18h30" */
export function formatTime(time: string | null): string | null {
  if (!time) return null;
  const [h, m] = time.split(":");
  return `${Number(h)}h${m}`;
}
