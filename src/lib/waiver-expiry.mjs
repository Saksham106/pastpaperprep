// Gate waivers expire. A bank built under a waiver (scripts/cbse-runtime-builder.mjs records each one in the runtime's
// `gateWaivers`, with its expiry date) may be switched on only while every waiver it was built under is still valid.
// After that the waiver must be renewed (or the toolkit fix it waits for lands and the bank is rebuilt without it), or
// the bank stays held.
//
// Enforced in the un-hold path (scripts/check-bank-activation.mjs) and the test suite (waiver-expiry.test.ts), which
// fails CI for a live bank with an expired waiver. Never in the Next build: an expiry date must not break a deploy.

/** Today's date (UTC) as YYYY-MM-DD. */
export function todayUtc(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

/**
 * The waivers of one runtime that have expired by `today` (a waiver no longer holds on its expiry date).
 * @param {string} bank
 * @param {{ gateWaivers?: { gate: string, expires: string, papers?: string[] }[] }} runtime
 * @param {string} today YYYY-MM-DD
 * @returns {{ bank: string, gate: string, expires: string, papers: number }[]}
 */
export function expiredWaivers(bank, runtime, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error(`Bad date ${today}`);
  return (runtime.gateWaivers ?? []).flatMap((waiver) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(waiver.expires))) throw new Error(`${bank}: waiver ${waiver.gate} has no expiry date`);
    return waiver.expires <= today ? [{ bank, gate: waiver.gate, expires: waiver.expires, papers: waiver.papers?.length ?? 0 }] : [];
  });
}

/** One line per expired waiver, naming the bank, gate and date. */
export function describeExpired(expired) {
  return expired.map((entry) => `${entry.bank}: waiver ${entry.gate} (${entry.papers} papers) expired on ${entry.expires}. Renew it (re-check the papers) or rebuild without it once the toolkit fix lands; until then keep ${entry.bank} held.`);
}

/**
 * Throws when any of `banks` (being switched on, or already live) was built under an expired waiver.
 * @param {string[]} banks
 * @param {(bank: string) => { gateWaivers?: { gate: string, expires: string, papers?: string[] }[] }} readRuntime
 * @param {string} today
 */
export function assertActivatable(banks, readRuntime, today) {
  const expired = banks.flatMap((bank) => expiredWaivers(bank, readRuntime(bank), today));
  if (expired.length) throw new Error(describeExpired(expired).join("\n"));
}
