// ISO week math (pure, timezone-free: works on calendar dates).
// Weeks run Monday → Sunday. ISO week 1 is the week containing January 4th.

export type WeekKey = { year: number; week: number };

/** Navigable range: first week of December 2026 → last week of 2027. */
export const FIRST_WEEK: WeekKey = { year: 2026, week: 49 }; // 30 nov. – 6 déc. 2026
export const LAST_WEEK: WeekKey = { year: 2027, week: 52 }; // 27 déc. 2027 – 2 janv. 2028

const DAY_MS = 86_400_000;
const toIso = (t: number) => new Date(t).toISOString().slice(0, 10);
const parseIso = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

/** Monday of an ISO week, as a UTC timestamp. */
function mondayTime({ year, week }: WeekKey): number {
  const jan4 = Date.UTC(year, 0, 4);
  const jan4Weekday = (new Date(jan4).getUTCDay() + 6) % 7; // 0 = Monday
  return jan4 - jan4Weekday * DAY_MS + (week - 1) * 7 * DAY_MS;
}

/** "YYYY-MM-DD" of the Monday. */
export const weekStart = (k: WeekKey) => toIso(mondayTime(k));
export const weekEnd = (k: WeekKey) => toIso(mondayTime(k) + 6 * DAY_MS);

/** ISO week containing a "YYYY-MM-DD" date. */
export function weekOf(iso: string): WeekKey {
  const t = parseIso(iso);
  const weekday = (new Date(t).getUTCDay() + 6) % 7;
  const thursday = new Date(t + (3 - weekday) * DAY_MS); // the week belongs to its Thursday's year
  const year = thursday.getUTCFullYear();
  const dayOfYear = (thursday.getTime() - Date.UTC(year, 0, 1)) / DAY_MS;
  return { year, week: 1 + Math.floor(dayOfYear / 7) };
}

export const weeksInYear = (year: number) => weekOf(`${year}-12-28`).week; // Dec 28 is always in the last week

const order = (k: WeekKey) => mondayTime(k);
export const sameWeek = (a: WeekKey, b: WeekKey) => order(a) === order(b);
export const canGoPrevWeek = (k: WeekKey) => order(k) > order(FIRST_WEEK);
export const canGoNextWeek = (k: WeekKey) => order(k) < order(LAST_WEEK);
export const addWeeks = (k: WeekKey, n: number) => weekOf(toIso(mondayTime(k) + n * 7 * DAY_MS));

export function clampWeek(k: WeekKey): WeekKey {
  if (order(k) < order(FIRST_WEEK)) return FIRST_WEEK;
  if (order(k) > order(LAST_WEEK)) return LAST_WEEK;
  return k;
}

/** "2027-W01" → WeekKey, or null if malformed / nonexistent. */
export function parseWeekParam(value: unknown): WeekKey | null {
  if (typeof value !== "string") return null;
  const m = /^(\d{4})-W(\d{2})$/.exec(value);
  if (!m) return null;
  const k = { year: Number(m[1]), week: Number(m[2]) };
  if (k.week < 1 || k.week > weeksInYear(k.year)) return null;
  return k;
}

export const weekParam = (k: WeekKey) => `${k.year}-W${String(k.week).padStart(2, "0")}`;

export type WeekDay = { iso: string; day: number; weekday: number /* 1 = lundi */; short: string; long: string };

const SHORT = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const LONG = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];

export function weekDays(k: WeekKey): WeekDay[] {
  const monday = mondayTime(k);
  return Array.from({ length: 7 }, (_, i) => {
    const iso = toIso(monday + i * DAY_MS);
    return { iso, day: Number(iso.slice(8)), weekday: i + 1, short: SHORT[i], long: LONG[i] };
  });
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** "4 — 10 janvier", or "28 déc. — 3 janv." across two months. */
export function weekTitle(k: WeekKey): string {
  const [first, last] = [weekStart(k), weekEnd(k)];
  const m1 = Number(first.slice(5, 7)) - 1;
  const m2 = Number(last.slice(5, 7)) - 1;
  const d1 = Number(first.slice(8));
  const d2 = Number(last.slice(8));
  return m1 === m2 ? `${d1} — ${d2} ${MONTHS[m1]}` : `${d1} ${MONTHS_SHORT[m1]} — ${d2} ${MONTHS_SHORT[m2]}`;
}

/** Month shown by "← Mois": the month of the week's Thursday, as "2027-01". */
export function weekMonthParam(k: WeekKey): string {
  return toIso(mondayTime(k) + 3 * DAY_MS).slice(0, 7);
}

/** Name of that month, for the back link: "Janvier". */
export function weekMonthName(k: WeekKey): string {
  const m = Number(weekMonthParam(k).slice(5, 7)) - 1;
  return MONTHS[m].charAt(0).toUpperCase() + MONTHS[m].slice(1);
}
