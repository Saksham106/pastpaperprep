import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

// Continue is free: a reply Pepper wound down before the job was done comes with a signed ticket naming that message's
// charge. When the student presses Continue and the continuation reaches them, that first charge is given back, so the
// two together cost one message. The refund RPC releases a charge only once, which makes the ticket single-use.

/** How long a ticket stays good after the reply that issued it. */
export const CONTINUE_TICKET_TTL_MS = 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TICKET = /^([0-9a-f-]{36})\.(\d{10,14})\.([A-Za-z0-9_-]{43})$/;

const sign = (secret: string, userId: string, chargeId: string, expires: number) =>
  createHmac("sha256", secret).update(`ppp-pepper-continue-v1:${userId}:${chargeId}:${expires}`).digest();

/** A ticket for this user's charge, or null without the server secret. */
export function issueContinueTicket(userId: string, chargeId: string, now = Date.now(), secret = process.env.SUPABASE_SECRET_KEY): string | null {
  if (!secret || !UUID.test(chargeId)) return null;
  const expires = now + CONTINUE_TICKET_TTL_MS;
  return `${chargeId}.${expires}.${sign(secret, userId, chargeId, expires).toString("base64url")}`;
}

/** The charge a ticket names, when it was issued to this user and hasn't expired; otherwise null. */
export function readContinueTicket(ticket: string, userId: string, now = Date.now(), secret = process.env.SUPABASE_SECRET_KEY): string | null {
  const match = secret ? TICKET.exec(ticket) : null;
  if (!match || !secret || !UUID.test(match[1])) return null;
  const expires = Number(match[2]);
  if (!Number.isSafeInteger(expires) || expires < now || expires > now + CONTINUE_TICKET_TTL_MS) return null;
  const expected = sign(secret, userId, match[1], expires);
  const given = Buffer.from(match[3], "base64url");
  return given.length === expected.length && timingSafeEqual(given, expected) ? match[1] : null;
}
