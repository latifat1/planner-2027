// Reminder schedules: validation, next run, French labels.
// Pure module (no React, no Supabase): used by Server Actions, client
// components, the seed script and `npm test` (hence the ./dates.ts import).
import { zonedTimeToUtc, zonedToday, type CalendarDate } from "./dates.ts";
import type { ReminderChannel, ReminderSchedule, TileColor } from "../types/database.ts";

export type ScheduleType = ReminderSchedule["type"];

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/**
 * Channels actually sent today, the only ones that can be chosen. Push notifications,
 * WhatsApp, SMS and calls: later ("Bientôt").
 */
export const AVAILABLE_CHANNELS: ReminderChannel[] = ["email"];
/** Default channels of a new reminder. */
export const DEFAULT_CHANNELS: ReminderChannel[] = ["email"];
export const NO_CHANNEL_ERROR =
  "Choisis au moins un canal disponible : pour l'instant, seul l'e-mail est envoyé (notifications et WhatsApp arrivent bientôt).";

/** Keeps the available channels only (e.g. an old reminder saved with "push"). */
export const availableChannels = (channels: readonly string[]): ReminderChannel[] =>
  AVAILABLE_CHANNELS.filter((c) => channels.includes(c));
export const CHANNEL_LABELS: Record<ReminderChannel, string> = {
  push: "Notification",
  email: "E-mail",
  whatsapp: "WhatsApp",
  sms: "SMS",
  call: "Appel",
};

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const isRealDate = (s: string) => {
  if (!DATE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};

/** Untrusted input → normalized schedule, or null if invalid. */
export function parseSchedule(input: unknown): ReminderSchedule | null {
  if (!input || typeof input !== "object") return null;
  const s = input as Record<string, unknown>;
  const time = typeof s.time === "string" ? s.time.slice(0, 5) : "";
  switch (s.type) {
    case "once": {
      const at = typeof s.at === "string" ? s.at.slice(0, 16) : "";
      const [date, t] = at.split("T");
      return date && t && isRealDate(date) && TIME.test(t) ? { type: "once", at: `${date}T${t}` } : null;
    }
    case "daily":
      return TIME.test(time) ? { type: "daily", time } : null;
    case "weekly": {
      if (!TIME.test(time) || !Array.isArray(s.days)) return null;
      if (!s.days.length || !s.days.every((d) => Number.isInteger(d) && d >= 1 && d <= 7)) return null;
      const days = [...new Set(s.days as number[])].sort((a, b) => a - b);
      return { type: "weekly", time, days };
    }
    case "monthly": {
      if (!TIME.test(time)) return null;
      if (s.day === "last") return { type: "monthly", time, day: "last" };
      return Number.isInteger(s.day) && (s.day as number) >= 1 && (s.day as number) <= 28
        ? { type: "monthly", time, day: s.day as number }
        : null;
    }
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Next run
// ---------------------------------------------------------------------------

const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

function addDays(d: CalendarDate, n: number): CalendarDate {
  const t = new Date(Date.UTC(d.year, d.month - 1, d.day) + n * DAY_MS);
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() };
}

/** ISO weekday, 1 = Monday … 7 = Sunday. */
const isoWeekday = (d: CalendarDate) => new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay() || 7;

const iso = (d: CalendarDate) =>
  `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;

/**
 * Next send instant (UTC ISO string) strictly after `now`, the schedule being
 * read in `timeZone`. null when a one-off reminder is past.
 */
export function nextRunAt(schedule: ReminderSchedule, timeZone: string, now: Date = new Date()): string | null {
  const after = (date: CalendarDate, time: string) => {
    const t = zonedTimeToUtc(iso(date), time, timeZone);
    return Date.parse(t) > now.getTime() ? t : null;
  };
  const today = zonedToday(timeZone, now);

  switch (schedule.type) {
    case "once": {
      const [date, time] = schedule.at.split("T");
      const [year, month, day] = date.split("-").map(Number);
      return after({ year, month, day }, time);
    }
    case "daily":
      return after(today, schedule.time) ?? after(addDays(today, 1), schedule.time);
    case "weekly":
      for (let i = 0; i <= 7; i++) {
        const d = addDays(today, i);
        if (schedule.days.includes(isoWeekday(d))) {
          const t = after(d, schedule.time);
          if (t) return t;
        }
      }
      return null;
    case "monthly":
      for (let i = 0; i <= 2; i++) {
        const m0 = today.month - 1 + i;
        const year = today.year + Math.floor(m0 / 12);
        const month = (m0 % 12) + 1;
        const day = schedule.day === "last" ? daysInMonth(year, month) : schedule.day;
        const t = after({ year, month, day }, schedule.time);
        if (t) return t;
      }
      return null;
  }
}

// ---------------------------------------------------------------------------
// French labels
// ---------------------------------------------------------------------------

const WEEKDAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const WEEKDAYS_SHORT = ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."];
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "18:00" → "18h00", "06:30" → "6h30". */
export const formatTime = (time: string) => `${Number(time.slice(0, 2))}h${time.slice(3, 5)}`;

/** "Chaque dimanche · 18h00", "Le 1er de chaque mois · 9h00", "Lun., mer., ven. · 6h30"… */
export function describeSchedule(s: ReminderSchedule): string {
  switch (s.type) {
    case "once": {
      const [date, time] = s.at.split("T");
      const d = new Date(`${date}T00:00:00Z`);
      const day = d.getUTCDate();
      const rest = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "numeric", timeZone: "UTC" }).format(d);
      return `Le ${day === 1 ? "1er" : day} ${rest} · ${formatTime(time)}`;
    }
    case "daily":
      return `Chaque jour · ${formatTime(s.time)}`;
    case "weekly": {
      const days = [...s.days].sort((a, b) => a - b);
      let label: string;
      if (days.length === 7) label = "Chaque jour";
      else if (days.length === 1) label = `Chaque ${WEEKDAYS[days[0] - 1]}`;
      else if (days.join() === "1,2,3,4,5") label = "Du lundi au vendredi";
      else if (days.join() === "6,7") label = "Le week-end";
      else {
        const short = days.map((d) => WEEKDAYS_SHORT[d - 1].toLowerCase());
        label = capitalize(short.join(", "));
      }
      return `${label} · ${formatTime(s.time)}`;
    }
    case "monthly":
      return s.day === "last"
        ? `Dernier jour du mois · ${formatTime(s.time)}`
        : `Le ${s.day === 1 ? "1er" : s.day} de chaque mois · ${formatTime(s.time)}`;
  }
}

/** "Dim. 6 déc. · 18h00" in the user's timezone; the year is added if not the current one. */
export function formatNextRun(isoString: string, timeZone: string, now: Date = new Date()): string {
  const date = new Date(isoString);
  const local = zonedToday(timeZone, date);
  const parts = new Intl.DateTimeFormat("fr-FR", { timeZone, hour: "numeric", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(date);
  const hh = parts.find((p) => p.type === "hour")?.value ?? "0";
  const mm = parts.find((p) => p.type === "minute")?.value ?? "00";
  const month = new Intl.DateTimeFormat("fr-FR", { timeZone, month: "short" }).format(date);
  const year = local.year !== zonedToday(timeZone, now).year ? ` ${local.year}` : "";
  return `${WEEKDAYS_SHORT[isoWeekday(local) - 1]} ${local.day === 1 ? "1er" : local.day} ${month}${year} · ${Number(hh)}h${mm}`;
}

// ---------------------------------------------------------------------------
// One-click suggestions (empty list)
// ---------------------------------------------------------------------------

export const SUGGESTIONS = {
  "weekly-review": {
    title: "Revue de la semaine",
    hint: "dimanche 18h",
    color: "clay",
    schedule: { type: "weekly", time: "18:00", days: [7] },
  },
  "vision-board": {
    title: "Relire mon vision board",
    hint: "le 1er du mois 9h",
    color: "umber",
    schedule: { type: "monthly", time: "09:00", day: 1 },
  },
  "month-review": {
    title: "Bilan de fin de mois",
    hint: "dernier jour 20h",
    color: "sage",
    schedule: { type: "monthly", time: "20:00", day: "last" },
  },
} satisfies Record<string, { title: string; hint: string; color: TileColor; schedule: ReminderSchedule }>;

export type SuggestionKey = keyof typeof SUGGESTIONS;
