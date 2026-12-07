import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { CONTINUE_TICKET_TTL_MS, issueContinueTicket, readContinueTicket } from "@/lib/helper/continue-ticket";

const SECRET = "test-secret";
const CHARGE = "11111111-1111-4111-8111-111111111111";
const NOW = Date.UTC(2026, 11, 7, 12);

describe("continue tickets", () => {
  it("names the charge for the user it was issued to, until it expires", () => {
    const ticket = issueContinueTicket("user-1", CHARGE, NOW, SECRET)!;
    expect(readContinueTicket(ticket, "user-1", NOW + 1000, SECRET)).toBe(CHARGE);
    expect(readContinueTicket(ticket, "user-2", NOW, SECRET)).toBeNull();
    expect(readContinueTicket(ticket, "user-1", NOW + CONTINUE_TICKET_TTL_MS + 1, SECRET)).toBeNull();
    expect(readContinueTicket(ticket, "user-1", NOW, "other-secret")).toBeNull();
  });

  it("refuses edited or malformed tickets, and issues none without a secret", () => {
    const ticket = issueContinueTicket("user-1", CHARGE, NOW, SECRET)!;
    const [charge, expires, signature] = ticket.split(".");
    expect(readContinueTicket(`${charge}.${Number(expires) + 1000}.${signature}`, "user-1", NOW, SECRET)).toBeNull();
    expect(readContinueTicket(`22222222-2222-4222-8222-222222222222.${expires}.${signature}`, "user-1", NOW, SECRET)).toBeNull();
    expect(readContinueTicket("nonsense", "user-1", NOW, SECRET)).toBeNull();
    expect(issueContinueTicket("user-1", CHARGE, NOW, "")).toBeNull();
    expect(issueContinueTicket("user-1", "not-a-charge", NOW, SECRET)).toBeNull();
  });
});
