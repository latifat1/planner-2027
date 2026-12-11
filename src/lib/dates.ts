// Timezone-aware date helpers based on Intl (no library).
// All "today" computations use the user's profiles.timezone.

export const DEFAULT_TIMEZONE = "Africa/Abidjan";

const DAY_MS = 86_400_000;

/** Returns a valid IANA timezone, falling back to the app default. */
export function safeTimezone(tz: string | null | undefined): string {
  if (!tz) return DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat("fr-FR", { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

export type CalendarDate = { year: number; month: number; day: number };

/** Calendar date (year, month 1–12, day) of `now` in the given timezone. */
export function zonedToday(timeZone: string, now = new Date()): CalendarDate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

/** "YYYY-MM-DD", matching Postgres `date` columns. */
export function toIsoDate({ year, month, day }: CalendarDate): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const utc = ({ year, month, day }: CalendarDate) => Date.UTC(year, month - 1, day);

/** 1-based day of the year (1 January = 1). */
export function dayOfYear(date: CalendarDate): number {
  return Math.round((utc(date) - Date.UTC(date.year, 0, 1)) / DAY_MS) + 1;
}

/** Whole days from `date` until 1 January of `targetYear` (0 on that day). */
export function daysUntilYear(date: CalendarDate, targetYear: number): number {
  return Math.round((Date.UTC(targetYear, 0, 1) - utc(date)) / DAY_MS);
}

export function daysInYear(year: number): number {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Janvier", "Février"… for the current month in the timezone. */
export function currentMonthName(timeZone: string, now = new Date()): string {
  return capitalize(
    new Intl.DateTimeFormat("fr-FR", { timeZone, month: "long" }).format(now),
  );
}

/** "dim. 3 janv., 18h00" in the given timezone. */
export function formatDateTimeShort(iso: string, timeZone: string): string {
  const date = new Date(iso);
  const day = new Intl.DateTimeFormat("fr-FR", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${day}, ${hour}h${minute}`;
}

/** "MERCREDI 2 DÉCEMBRE 2026" style (caller uppercases via CSS): "mercredi 2 décembre 2026". */
export function formatLongDate(timeZone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
}

const addDays = (d: CalendarDate, n: number): CalendarDate => {
  const t = new Date(utc(d) + n * DAY_MS);
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() };
};

const WEEKDAY_LETTERS = ["L", "M", "M", "J", "V", "S", "D"];

export type WeekDay = CalendarDate & { letter: string; iso: string; isToday: boolean };

/** Monday → Sunday of the week containing `today`. */
export function currentWeek(today: CalendarDate): WeekDay[] {
  const isoWeekday = ((new Date(utc(today)).getUTCDay() + 6) % 7) + 1; // 1 = Monday
  const monday = addDays(today, 1 - isoWeekday);
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(monday, i);
    return {
      ...d,
      letter: WEEKDAY_LETTERS[i],
      iso: toIsoDate(d),
      isToday: i === isoWeekday - 1,
    };
  });
}

/** "30 nov." */
export function formatDayMonth(d: CalendarDate): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(utc(d)));
}

/**
 * Relative label for an upcoming reminder, in the user's timezone:
 * "Aujourd'hui · 18h00", "Demain · 6h30", "Dim. · 18h00" (≤ 6 days), "1er janv. · 9h00".
 */
export function formatRelativeDateTime(iso: string, timeZone: string, now = new Date()): string {
  const date = new Date(iso);
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "0";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  const time = `${Number(hour)}h${minute}`;

  const diff = Math.round(
    (utc(zonedToday(timeZone, date)) - utc(zonedToday(timeZone, now))) / DAY_MS,
  );

  let day: string;
  if (diff === 0) day = "Aujourd'hui";
  else if (diff === 1) day = "Demain";
  else if (diff > 1 && diff <= 6) {
    day = capitalize(
      new Intl.DateTimeFormat("fr-FR", { timeZone, weekday: "short" }).format(date),
    );
  } else {
    const { day: dd } = zonedToday(timeZone, date);
    const month = new Intl.DateTimeFormat("fr-FR", { timeZone, month: "short" }).format(date);
    day = `${dd === 1 ? "1er" : dd} ${month}`;
  }
  return `${day} · ${time}`;
}

/** Offset (ms) of `timeZone` from UTC at instant `t`: local wall time − UTC. */
function zoneOffset(timeZone: string, t: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(t));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - Math.floor(t / 1000) * 1000;
}

/**
 * Local date + time in `timeZone` → UTC ISO string.
 * "2027-03-28", "09:30", "Europe/Paris" → "2027-03-28T07:30:00.000Z".
 * Handles DST changes by re-evaluating the offset at the result.
 */
export function zonedTimeToUtc(dateIso: string, time: string, timeZone: string): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  let t = wall - zoneOffset(timeZone, wall);
  t = wall - zoneOffset(timeZone, t); // second pass: offset at the actual instant
  return new Date(t).toISOString();
}

/** French plural: 0 and 1 are singular. */
export function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count <= 1 ? singular : pluralForm}`;
}
