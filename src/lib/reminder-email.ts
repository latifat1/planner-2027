// Reminder e-mail (HTML + text), in French, with the app colors (Terracotta).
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
  /** Button target: {APP_URL}/r/<token>. */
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

export function buildReminderEmail(input: ReminderEmailInput): ReminderEmail {
  const c = (THEMES.find((t) => t.id === DEFAULT_THEME) ?? THEMES[0]).colors;
  const when = formatOccurrence(input.occurrence, input.timeZone, input.now);
  const linkLabel = input.link ? `${input.link.kind === "task" ? "Tâche liée" : "Objectif lié"} : ${input.link.title}` : null;
  const subject = `${input.isTest ? "[Test] " : ""}Rappel : ${input.title}`;

  const text = [
    input.isTest ? "Ceci est un rappel de test." : null,
    `Rappel : ${input.title}`,
    when,
    linkLabel,
    "",
    `Ouvrir mon planner : ${input.openUrl}`,
    "",
    `Pour ne plus recevoir ce rappel, désactive-le dans Mes rappels : ${input.settingsUrl}`,
  ]
    .filter((l) => l !== null)
    .join("\n");

  const e = escapeHtml;
  const font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${e(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${c.background};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${e(when)}${linkLabel ? ` · ${e(linkLabel)}` : ""}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${c.background};">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
    <tr><td style="padding:0 4px 16px;${font}font-size:13px;letter-spacing:2px;text-transform:uppercase;color:${c["text-muted"]};">
      Planner<span style="color:${c.accent};">.</span>2027${input.isTest ? " · test" : ""}
    </td></tr>
    <tr><td style="background:${c.surface};border:1px solid ${c.border};border-radius:20px;padding:28px;">
      <p style="margin:0 0 8px;${font}font-size:12px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:${c["accent-text"]};">Rappel</p>
      <h1 style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.25;color:${c.text};">${e(input.title)}</h1>
      <p style="margin:0;${font}font-size:16px;color:${c.text};">${e(when)}</p>
      ${linkLabel ? `<p style="margin:12px 0 0;${font}font-size:14px;color:${c["text-muted"]};">${e(linkLabel)}</p>` : ""}
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:24px;">
        <tr><td style="border-radius:999px;background:${c.accent};">
          <a href="${e(input.openUrl)}" style="display:inline-block;padding:12px 24px;${font}font-size:15px;font-weight:600;color:${c["on-accent"]};text-decoration:none;border-radius:999px;">Ouvrir mon planner</a>
        </td></tr>
      </table>
    </td></tr>
    <tr><td style="padding:16px 4px 0;${font}font-size:12px;line-height:1.5;color:${c["text-muted"]};">
      ${input.isTest ? "Ceci est un rappel de test. " : ""}Pour ne plus recevoir ce rappel, désactive-le dans
      <a href="${e(input.settingsUrl)}" style="color:${c["accent-text"]};">Mes rappels</a>.
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;

  return { subject, html, text };
}
