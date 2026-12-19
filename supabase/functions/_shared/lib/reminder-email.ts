// Reminder e-mail (HTML + text), in French. Deliberately plain and "transactional"
// (Gmail Primary rather than Promotions): short precise subject, plain text on white,
// one text link, no button, no image, no marketing words, careful text version.
// Pure module: used by the Edge Function "send-reminders" (copied to
// supabase/functions/_shared by `npm run edge:sync`) and by `npm test`.
import { formatRelativeDateTime } from "./dates.ts";
import { DEFAULT_THEME, THEMES } from "./themes.ts";

export type ReminderEmailInput = {
  title: string;
  /** Occurrence instant (UTC ISO), shown in `timeZone`. */
  occurrence: string;
  timeZone: string;
  link: { kind: "task" | "goal"; title: string } | null;
  /** "Ouvrir mon planner" link: {APP_URL}/r/<token>. */
  openUrl: string;
  /** {APP_URL}/rappels, to turn the reminder off. */
  settingsUrl: string;
  isTest?: boolean;
  now?: Date;
};

export type ReminderEmail = { subject: string; html: string; text: string };

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** "Aujourd'hui à 18h00", "Demain à 6h30", "Dim. à 18h00", "1er janv. à 9h00". */
export function formatOccurrence(iso: string, timeZone: string, now = new Date()): string {
  return formatRelativeDateTime(iso, timeZone, now).replace(" · ", " à ");
}

/** "18h00" in the user's timezone. */
export function formatTime(iso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("fr-FR", { timeZone, hour: "numeric", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const hour = parts.find((p) => p.type === "hour")?.value ?? "0";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${Number(hour)}h${minute}`;
}

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function buildReminderEmail(input: ReminderEmailInput): ReminderEmail {
  const c = (THEMES.find((t) => t.id === DEFAULT_THEME) ?? THEMES[0]).colors;
  // "aujourd'hui à 18h00", "demain à 6h30", "dim. à 18h00", "le 1er janv. à 9h00"
  const relative = lowerFirst(formatOccurrence(input.occurrence, input.timeZone, input.now));
  const when = /^\d/.test(relative) ? `le ${relative}` : relative;
  const subject = `${input.isTest ? "[Test] " : ""}Rappel : ${input.title} à ${formatTime(input.occurrence, input.timeZone)}`;
  const linkLabel = input.link ? `${input.link.kind === "task" ? "Tâche liée" : "Objectif lié"} : ${input.link.title}` : null;
  const intro = "Voici ton rappel :";
  const footer = "Tu reçois ce message parce que tu as programmé ce rappel dans Planner 2027.";

  const text = [
    "Bonjour,",
    "",
    input.isTest ? "Ceci est un rappel de test." : null,
    input.isTest ? "" : null,
    intro,
    input.title,
    `Prévu ${when}.`,
    linkLabel,
    "",
    "Ouvrir mon planner :",
    input.openUrl,
    "",
    "--",
    footer,
    "Pour ne plus le recevoir, désactive-le dans Mes rappels :",
    input.settingsUrl,
  ]
    .filter((l) => l !== null)
    .join("\n");

  const e = escapeHtml;
  const font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
  const p = (content: string, extra = "") =>
    `<p style="margin:0 0 16px;${font}font-size:15px;line-height:1.5;color:${c.text};${extra}">${content}</p>`;
  const a = (href: string, label: string) => `<a href="${e(href)}" style="color:${c["accent-text"]};text-decoration:underline;">${label}</a>`;
  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="max-width:560px;margin:0 auto;padding:24px 16px;">
${p("Bonjour,")}
${input.isTest ? p("Ceci est un rappel de test.") : ""}
${p(`${intro}<br><strong>${e(input.title)}</strong><br>Prévu ${e(when)}.${linkLabel ? `<br>${e(linkLabel)}` : ""}`)}
${p(a(input.openUrl, "Ouvrir mon planner"))}
<p style="margin:24px 0 0;padding-top:12px;border-top:1px solid ${c.border};${font}font-size:13px;line-height:1.5;color:${c["text-muted"]};">
${footer}<br>Pour ne plus le recevoir, désactive-le dans ${a(input.settingsUrl, "Mes rappels")}.
</p>
</div>
</body>
</html>`;

  return { subject, html, text };
}
