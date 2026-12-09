import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const hasAccess = vi.fn();
vi.mock("@/lib/custom-bundle-access", () => ({ fetchAccessEntitlements: vi.fn(async () => ({ rows: [], error: null })) }));
vi.mock("@/lib/access", async (original) => ({ ...await original<typeof import("@/lib/access")>(), hasBankAccess: () => hasAccess() }));
import { liveParentCheckoutDeps, settleLinkFromStripe, sweepParentSessions } from "@/lib/parent-pay-server";

type Call = { table: string; op: string; args: unknown[] };

/** A tiny stand-in for the Supabase query builder: records calls, answers selects with `rows`. */
function fakeAdmin(rows: unknown[] = []) {
  const calls: Call[] = [];
  const updates: { values: unknown; filters: unknown[][] }[] = [];
  const admin = {
    from(table: string) {
      let update: { values: unknown; filters: unknown[][] } | null = null;
      const builder: Record<string, unknown> = {};
      const chain = (op: string) => (...args: unknown[]) => { calls.push({ table, op, args }); if (update) update.filters.push([op, ...args]); return builder; };
      for (const op of ["select", "eq", "neq", "in", "not", "is", "limit"]) builder[op] = chain(op);
      builder.update = (values: unknown) => { update = { values, filters: [] }; updates.push(update); return builder; };
      builder.then = (resolve: (value: unknown) => void) => resolve(update ? { error: null } : { data: rows, error: null });
      return builder;
    },
  };
  return { admin: admin as never, calls, updates };
}

describe("sweepParentSessions", () => {
  it("expires sessions still open on closed links and records Stripe's confirmation", async () => {
    const { admin, updates } = fakeAdmin([{ id: "link-1", checkout_session_id: "cs_test_open" }, { id: "link-2", checkout_session_id: "cs_test_done" }]);
    const stripe = { checkout: { sessions: {
      retrieve: vi.fn(async (id: string) => ({ status: id === "cs_test_open" ? "open" : "complete" })),
      expire: vi.fn(async () => ({ status: "expired" })),
    } } };
    expect(await sweepParentSessions(admin, stripe, "user-1")).toBe(true);
    expect(stripe.checkout.sessions.expire).toHaveBeenCalledWith("cs_test_open");
    expect(stripe.checkout.sessions.expire).toHaveBeenCalledTimes(1);
    expect(updates).toHaveLength(2);
    expect(updates[0].filters).toContainEqual(["is", "checkout_closed_at", null]);
  });

  it("a Stripe timeout leaves the row unconfirmed and reports failure, so the caller can retry", async () => {
    const { admin, updates } = fakeAdmin([{ id: "link-1", checkout_session_id: "cs_test_open" }]);
    const stripe = { checkout: { sessions: {
      retrieve: vi.fn(async () => ({ status: "open" })),
      expire: vi.fn(async () => { throw Object.assign(new Error("timeout"), { code: "ETIMEDOUT" }); }),
    } } };
    expect(await sweepParentSessions(admin, stripe, "user-1")).toBe(false);
    expect(updates).toHaveLength(0);
  });

  it("looks only at the student's own closed links with an unconfirmed session", async () => {
    const { admin, calls } = fakeAdmin([]);
    const stripe = { checkout: { sessions: { retrieve: vi.fn(), expire: vi.fn() } } };
    expect(await sweepParentSessions(admin, stripe, "user-1")).toBe(true);
    expect(calls).toEqual(expect.arrayContaining([
      expect.objectContaining({ op: "eq", args: ["user_id", "user-1"] }),
      expect.objectContaining({ op: "in", args: ["status", ["cancelled", "expired"]] }),
      expect.objectContaining({ op: "is", args: ["checkout_closed_at", null] }),
    ]));
  });
});

describe("settleLinkFromStripe", () => {
  beforeEach(() => hasAccess.mockReset());
  const link = { id: "link-1", user_id: "user-1", product_id: "bundle_all", billing_interval: "monthly", selected_bank_ids: [], status: "open" as const, expires_at: "2099-01-01T00:00:00Z", checkout_session_id: "cs_test_1" };
  const stripeWith = (session: Record<string, unknown>) => ({ checkout: { sessions: { retrieve: vi.fn(async () => ({ status: "complete", metadata: { parent_link_id: "link-1" }, ...session })) } } }) as never;

  it("complete but unpaid, or paid before access lands, is settling, not paid", async () => {
    hasAccess.mockReturnValue(true);
    let fake = fakeAdmin();
    expect(await settleLinkFromStripe(fake.admin, stripeWith({ payment_status: "unpaid" }), link)).toBe("settling");
    expect(fake.updates).toHaveLength(0);
    hasAccess.mockReturnValue(false);
    fake = fakeAdmin();
    expect(await settleLinkFromStripe(fake.admin, stripeWith({ payment_status: "paid" }), link)).toBe("settling");
    expect(fake.updates).toHaveLength(0);
  });

  it("paid with access marks the link paid, even one the student cancelled meanwhile", async () => {
    hasAccess.mockReturnValue(true);
    const fake = fakeAdmin();
    expect(await settleLinkFromStripe(fake.admin, stripeWith({ payment_status: "paid" }), { ...link, status: "cancelled" })).toBe("paid");
    expect(fake.updates[0].values).toMatchObject({ status: "paid" });
  });
});

describe("liveParentCheckoutDeps", () => {
  const session = (id: string) => ({ id });
  it("expires every open session on the customer, page by page, and fails if one won't expire", async () => {
    const list = vi.fn()
      .mockResolvedValueOnce({ data: [session("cs_test_1"), session("cs_test_2")], has_more: true })
      .mockResolvedValueOnce({ data: [session("cs_test_3")], has_more: false });
    const expire = vi.fn(async (id: string) => ({ id, status: "expired" }));
    const stripe = { checkout: { sessions: { list, expire } } };
    await liveParentCheckoutDeps({} as never, stripe as never, {} as never).expireOpenSessions("cus_kid");
    expect(list).toHaveBeenNthCalledWith(2, { customer: "cus_kid", status: "open", limit: 100, starting_after: "cs_test_2" });
    expect(expire.mock.calls.map(([id]) => id)).toEqual(["cs_test_1", "cs_test_2", "cs_test_3"]);

    const paid = { checkout: { sessions: { list: vi.fn(async () => ({ data: [session("cs_test_paid")], has_more: false })), expire: vi.fn(async () => ({ status: "complete" })) } } };
    await expect(liveParentCheckoutDeps({} as never, paid as never, {} as never).expireOpenSessions("cus_kid")).rejects.toThrow("could not be expired");
  });

  it("reads what a session charges, so a pass session can be compared with today's price", async () => {
    const retrieve = vi.fn(async () => ({ id: "cs_test_1", status: "open", payment_status: "unpaid", url: "u", expires_at: 1, amount_total: 6300, metadata: {} }));
    const read = await liveParentCheckoutDeps({} as never, { checkout: { sessions: { retrieve } } } as never, {} as never).retrieveSession("cs_test_1");
    expect(read.amount_total).toBe(6300);
  });
});
