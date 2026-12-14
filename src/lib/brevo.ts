// Brevo API client (transactional e-mail + WhatsApp), fetch injected for tests.
// Pure module: used by the Edge Function (copied by `npm run edge:sync`).
// Never logs the API key or the message content.

export type SendResult = { ok: true; messageId: string | null } | { ok: false; error: string };

export type BrevoConfig = {
  apiKey: string;
  senderEmail: string;
  senderName: string;
  /** Both set → WhatsApp enabled. */
  whatsappSender?: string | null;
  whatsappTemplateId?: string | null;
  fetch?: typeof fetch;
  baseUrl?: string;
};

export type EmailMessage = { to: string; subject: string; html: string; text: string; tags?: string[] };
export type WhatsAppMessage = { to: string; params: Record<string, string> };

const TIMEOUT_MS = 15_000;

export function createBrevo(config: BrevoConfig) {
  const doFetch = config.fetch ?? fetch;
  const base = config.baseUrl ?? "https://api.brevo.com/v3";
  const templateId = Number(config.whatsappTemplateId);
  const whatsappEnabled = !!config.whatsappSender && Number.isInteger(templateId) && templateId > 0;

  async function post(path: string, body: unknown): Promise<SendResult> {
    try {
      const res = await doFetch(`${base}${path}`, {
        method: "POST",
        headers: { "api-key": config.apiKey, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const raw = await res.text();
      let json: Record<string, unknown> = {};
      try {
        json = raw ? JSON.parse(raw) : {};
      } catch {
        // non-JSON body: keep the status only
      }
      if (!res.ok) {
        const detail = typeof json.message === "string" ? json.message : raw.slice(0, 200);
        return { ok: false, error: `Brevo ${res.status}${detail ? ` : ${detail}` : ""}`.slice(0, 500) };
      }
      const id = json.messageId ?? (Array.isArray(json.messageIds) ? json.messageIds[0] : null);
      return { ok: true, messageId: id == null ? null : String(id) };
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      return { ok: false, error: name === "TimeoutError" ? "Brevo : délai dépassé" : "Brevo injoignable" };
    }
  }

  return {
    whatsappEnabled,

    /** POST /v3/smtp/email */
    sendEmail(m: EmailMessage): Promise<SendResult> {
      return post("/smtp/email", {
        sender: { email: config.senderEmail, name: config.senderName },
        to: [{ email: m.to }],
        subject: m.subject,
        htmlContent: m.html,
        textContent: m.text,
        tags: m.tags ?? ["rappel"],
      });
    },

    /** POST /v3/whatsapp/sendMessage (approved template). `to`: "+225…" */
    sendWhatsApp(m: WhatsAppMessage): Promise<SendResult> {
      if (!whatsappEnabled) return Promise.resolve({ ok: false, error: "WhatsApp non configuré" });
      return post("/whatsapp/sendMessage", {
        templateId,
        senderNumber: config.whatsappSender,
        contactNumbers: [m.to.replace(/^\+/, "")],
        params: m.params,
      });
    },
  };
}

export type Brevo = ReturnType<typeof createBrevo>;
