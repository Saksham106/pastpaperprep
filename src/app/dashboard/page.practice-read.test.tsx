import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Reply = { data: unknown; error: unknown };
const mocks = vi.hoisted(() => ({
  reads: [] as string[],
  attempts: { data: [], error: null } as Reply,
  strip: vi.fn(),
  home: vi.fn(),
}));

const query = (reply: () => Reply) => {
  const q: Record<string, unknown> = { then: (resolve: (value: unknown) => unknown) => resolve(reply()) };
  for (const method of ["select", "eq", "gt", "order", "limit", "maybeSingle"]) q[method] = () => q;
  return q;
};

vi.mock("@/lib/server-error-tracking", () => ({ captureServerException: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({
  auth: { getClaims: async () => ({ data: { claims: { sub: "student" } } }) },
  from: (table: string) => {
    mocks.reads.push(`from:${table}`);
    return query(() => (table === "attempts" ? mocks.attempts : { data: table === "parent_access_passes" ? null : [], error: null }));
  },
  rpc: (name: string) => {
    mocks.reads.push(`rpc:${name}`);
    return Promise.resolve({ data: name === "my_ambassador_application_status" ? "none" : [], error: null });
  },
}) }));
vi.mock("@/lib/dashboard-practice", () => ({
  dashboardPractice: (...args: unknown[]) => mocks.strip(...args),
  dashboardSubjectLines: () => undefined,
}));
vi.mock("@/components/DashboardContent", () => ({ DashboardContent: () => <div>Plain dashboard</div> }));
vi.mock("@/components/HomeContent", () => ({ HomeContent: (props: unknown) => { mocks.home(props); return <div>Home</div>; } }));
import DashboardPage from "@/app/dashboard/page";

const practiceProp = () => (mocks.home.mock.calls.at(-1)?.[0] as { practice?: unknown }).practice;

beforeEach(() => {
  mocks.reads.length = 0;
  mocks.attempts = { data: [], error: null };
  mocks.strip.mockReset().mockResolvedValue({ bank: "strip" });
  mocks.home.mockReset();
});

describe("dashboard practice read", () => {
  it("asks the database five times in the first batch, with one read of attempts", async () => {
    await DashboardPage();
    expect(mocks.reads.filter((read) => read === "from:attempts")).toHaveLength(1);
    expect(mocks.reads).toHaveLength(5);
  });

  it("still shows the Continue strip when the only practice is in an unknown or retired bank", async () => {
    mocks.attempts = { data: [{ bank_slug: "retired-bank" }], error: null };
    const html = renderToStaticMarkup(await DashboardPage());
    expect(html).toContain("Home");
    expect(mocks.strip).toHaveBeenCalledOnce();
    expect(practiceProp()).toBeDefined();
  });

  it("shows no strip for a student who has not practised", async () => {
    renderToStaticMarkup(await DashboardPage());
    expect(mocks.strip).not.toHaveBeenCalled();
    expect(practiceProp()).toBeUndefined();
  });

  it("shows no strip but still renders when the practice read fails", async () => {
    mocks.attempts = { data: null, error: { code: "57014", message: "timeout" } };
    const html = renderToStaticMarkup(await DashboardPage());
    expect(html).toContain("Home");
    expect(mocks.strip).not.toHaveBeenCalled();
    expect(practiceProp()).toBeUndefined();
  });
});
