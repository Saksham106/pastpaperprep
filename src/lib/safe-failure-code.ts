/**
 * A failure code that is safe to log: a Postgres SQLSTATE (42501 = permission denied), a PostgREST
 * code, or a Stripe error type. Anything else is "other": error messages can carry personal data.
 */
export function safeFailureCode(error: unknown): string {
  const record = error && typeof error === "object" ? error as { code?: unknown; type?: unknown } : {};
  if (typeof record.code === "string" && /^(?:[0-9A-Z]{5}|PGRST\d{3})$/.test(record.code)) return record.code;
  if (typeof record.type === "string" && /^Stripe[A-Za-z]{2,40}$/.test(record.type)) return record.type;
  return "other";
}
