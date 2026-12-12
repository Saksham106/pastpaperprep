import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ query: vi.fn(), rpc: vi.fn(), getClaims: vi.fn(), capture: vi.fn() }));
const emptyQuery = vi.hoisted(() => () => {
  const query: Record<string, unknown> = { then: (resolve: (value: unknown) => unknown) => resolve({ data: [], error: null }) };
  for (const method of ["select", "eq", "gt", "order", "limit"]) query[method] = () => query;
  return query;
});
vi.mock("@/lib/server-error-tracking", () => ({ captureServerException: mocks.capture }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({
  auth: { getClaims: mocks.getClaims, getUser: async () => ({ data: { user: { email: "student@example.com" } } }) },
  // Saved-worksheet titles (used only to number default names) are not part of the entitlement retry.
  from: (table: string) => table === "saved_worksheets"
    ? { select: () => ({ eq: async () => ({ data: [], error: null }) }) }
    // Pepper credits on /account are read after access and are not part of the entitlement retry either.
    // So is the dashboard's "has practised" check, which only decides whether to hold the continue row's space.
    // The parent-pay practice pass is a separate, best-effort read: a failure is just "no pass".
    : table.startsWith("helper_") || table === "attempts" || table === "parent_access_passes" ? emptyQuery()
      : { select: () => ({ eq: mocks.query }) },
  rpc: mocks.rpc,
}) }));
vi.mock("@/app/auth/actions", () => ({ signOut: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/components/DashboardContent", () => ({ DashboardContent: () => <div>Normal dashboard</div> }));
vi.mock("@/components/HomeContent", () => ({ HomeContent: () => <div>Normal dashboard</div> }));
vi.mock("@/components/AccountBillingHub", () => ({ AccountBillingHub: () => <div>Normal billing</div> }));
vi.mock("@/components/PaperBuilder", () => ({ PaperBuilder: () => <div>Normal builder</div> }));
import DashboardPage from "@/app/dashboard/page";
import AccountPage from "@/app/account/page";
import BillingPage from "@/app/account/billing/page";
import BuildPage from "@/app/worksheets/build/page";
const futureJwt = { code: "PGRST303", message: "JWT issued at future" };
beforeEach(() => {
  mocks.capture.mockReset();
  mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "owner" } } });
  mocks.query.mockReset().mockResolvedValue({ data: null, error: futureJwt });
  mocks.rpc.mockReset().mockResolvedValue({ data: [], error: null });
});
afterEach(() => vi.useRealTimers());
const NORMAL: Record<string, string> = {
  "dashboard": "Normal dashboard", "account": "Your plan",
  "account/billing": "Normal billing", "worksheets/build": "Normal builder",
};
describe.each([
  ["dashboard", "/dashboard", () => DashboardPage()],
  ["account", "/account", () => AccountPage({ searchParams: Promise.resolve({ checkout: "success" }) })],
  ["account/billing", "/account/billing", () => BillingPage()],
  // The retry keeps the requested bank so the builder reopens where the student was.
  ["worksheets/build", "/worksheets/build?bank=ib-economics-hl", () => BuildPage({ searchParams: Promise.resolve({ bank: "ib-economics-hl" }) })],
] as const)("%s access recovery", (route, retryPath, page) => {
  it("shows only manual recovery after the real read retry budget is exhausted", async () => {
    vi.useFakeTimers();
    const pending = page();
    // Attach immediately so the original throwing implementation has no unhandled rejection.
    const settled = pending.then(value => ({ value, error: null }), error => ({ value: null, error }));
    await vi.runAllTimersAsync();
    const result = await settled;
    expect(result.error).toBeNull();
    const html = renderToStaticMarkup(result.value);
    expect(html).toContain("We couldn&#x27;t check your access");
    expect(html).toContain(`href="${retryPath}"`);
    expect(html).toContain("Try again");
    expect(html).not.toMatch(/Checkout|Finishing your plan|Normal (?:dashboard|billing|builder)|unpaid|Upgrade|student@example.com/);
    expect(mocks.query).toHaveBeenCalledTimes(3);
    // The entitlement read's retries only (the dashboard also asks once whether this is an ambassador).
    expect(mocks.rpc.mock.calls.filter(([name]) => name !== "my_ambassador_application_status")).toHaveLength(3);
    expect(mocks.capture).toHaveBeenCalledExactlyOnceWith(expect.any(Error), {
      route: `/${route}`, route_type: "render", stage: "entitlement",
      storage_provider: "supabase", error_code: "PGRST303", user_id: "owner",
    });
    expect(JSON.stringify(mocks.capture.mock.calls)).not.toMatch(/student@example.com/);
  });

  it.each([
    { code: "42501", message: "permission denied" },
    { code: "PGRST303", message: "JWT expired" },
    { code: "PGRST303", message: "JWT issued at future " },
    "JWT issued at future",
  ])("preserves unrelated or malformed failures: %j", async (failure) => {
    mocks.query.mockResolvedValue({ data: null, error: failure });
    await expect(page()).rejects.toEqual(failure);
    expect(mocks.query).toHaveBeenCalledTimes(1);
  });

  it("preserves an unrelated parallel error rather than offering clock recovery", async () => {
    const denied = { code: "42501", message: "permission denied" };
    mocks.rpc.mockResolvedValue({ data: null, error: denied });
    await expect(page()).rejects.toEqual(denied);
    expect(mocks.query).toHaveBeenCalledTimes(1);
  });

  it("rejects a malformed parallel response instead of showing recovery", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null });
    await expect(page()).rejects.toThrow("Invalid billing access response");
    expect(mocks.query).toHaveBeenCalledTimes(1);
  });

  it("renders normal content after a successful retry without reporting exhausted recovery", async () => {
    vi.useFakeTimers();
    mocks.query.mockResolvedValueOnce({ data: null, error: futureJwt }).mockResolvedValue({ data: [], error: null });
    const pending = page();
    await vi.runAllTimersAsync();
    const html = renderToStaticMarkup(await pending);
    expect(html).toContain(NORMAL[route]);
    expect(html).not.toContain("We couldn&#x27;t check your access");
    expect(mocks.query).toHaveBeenCalledTimes(2);
    expect(mocks.capture).not.toHaveBeenCalled();
  });

  it("renders the normal page after successful empty reads", async () => {
    mocks.query.mockResolvedValue({ data: [], error: null });
    const html = renderToStaticMarkup(await page());
    expect(html).not.toContain("We couldn&#x27;t check your access");
    expect(html).toContain(NORMAL[route]);
  });
});
