import "server-only";

/**
 * Transactional email through Resend's HTTP API (the provider already behind Supabase's auth
 * mail). No SDK: one fetch with a timeout and an idempotency key, so a retried send within
 * Resend's 24-hour window never delivers twice.
 */

export type EmailPayload = { to: string; subject: string; text: string; html: string; headers?: Record<string, string> };
export type EmailMessage = EmailPayload & { idempotencyKey: string };
/**
 * `rejected`: the provider definitely refused it (bad address, bad key) and nothing was sent.
 * `unknown`: it may or may not have gone out (timeout, network, 409 key conflict or concurrent
 * request, 429, 5xx). Only a resend of the identical payload under the same key is safe.
 */
export type EmailResult = { ok: true } | { ok: false; outcome: "rejected" | "unknown" };

const RESEND_URL = "https://api.resend.com/emails";
// Our own domains only: pastpaperprep.com or the updates. sending subdomain (both verified in Resend).
const FROM = /^[^\r\n<>]{0,80}<[^\s@<>]+@(?:updates\.)?pastpaperprep\.com>$|^[^\s@<>]+@(?:updates\.)?pastpaperprep\.com$/;

export function transactionalEmailConfig(env: Record<string, string | undefined> = process.env) {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.ACCESS_END_REMINDER_FROM?.trim();
  if (!apiKey || !apiKey.startsWith("re_") || !from || !FROM.test(from)) return null;
  return { apiKey, from };
}

export async function sendTransactionalEmail(
  message: EmailMessage,
  config: { apiKey: string; from: string },
  fetchImpl: typeof fetch = fetch,
): Promise<EmailResult> {
  if (!message.to.includes("@") || /[\r\n]/.test(message.to) || /[\r\n]/.test(message.subject)) return { ok: false, outcome: "rejected" };
  if (message.headers && Object.entries(message.headers).some(([name, value]) => !/^[A-Za-z][A-Za-z0-9-]{0,63}$/.test(name) || /[\r\n]/.test(value))) return { ok: false, outcome: "rejected" };
  try {
    const response = await fetchImpl(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": message.idempotencyKey,
      },
      body: JSON.stringify({ from: config.from, to: [message.to], subject: message.subject, text: message.text, html: message.html, reply_to: "hello@pastpaperprep.com", ...(message.headers ? { headers: message.headers } : {}) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return { ok: true };
    // 409: the key was already used (with this or another payload) or is in flight, so an earlier
    // attempt may have been accepted. 429/5xx may still succeed. Any other 4xx is a definite no.
    if (response.status === 409 || response.status === 429 || response.status >= 500) return { ok: false, outcome: "unknown" };
    return { ok: false, outcome: "rejected" };
  } catch {
    // Timeout or network error: the email may have gone out.
    return { ok: false, outcome: "unknown" };
  }
}
