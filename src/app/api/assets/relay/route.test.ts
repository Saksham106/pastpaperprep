import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { log } = vi.hoisted(() => ({ log: vi.fn() }));
vi.mock("@/lib/server-logs", () => ({ serverLog: log }));

import { GET } from "@/app/api/assets/relay/route";

const ACCOUNT = "0123456789abcdef0123456789abcdef";
const R2 = `https://${ACCOUNT}.r2.cloudflarestorage.com/pastpaperprep-assets/0654/q1.webp?X-Amz-Signature=abc`;
const relay = (link: string) => new NextRequest(`https://pastpaperprep.com/api/assets/relay?u=${encodeURIComponent(link)}`);

describe("GET /api/assets/relay", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubEnv("R2_ACCOUNT_ID", ACCOUNT);
    vi.stubEnv("R2_BUCKET_NAME", "pastpaperprep-assets");
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    log.mockClear();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("streams the signed object back as a private WebP", async () => {
    fetchMock.mockResolvedValue(new Response("webp-bytes", { status: 200, headers: { "content-type": "application/octet-stream", "content-length": "10" } }));
    const response = await GET(relay(R2));
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("webp-bytes");
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("cache-control")).toBe("private, max-age=3600");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe(R2);
    expect(init).toMatchObject({ redirect: "error", cache: "no-store" });
  });

  it("refuses links outside our bucket without fetching", async () => {
    const response = await GET(relay("https://evil.example/pastpaperprep-assets/q1.webp?X-Amz-Signature=abc"));
    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("passes an expired link's 403 on so the page signs again", async () => {
    fetchMock.mockResolvedValue(new Response("<Error/>", { status: 403 }));
    const response = await GET(relay(R2));
    expect(response.status).toBe(403);
    expect(await response.text()).toBe("");
    expect(log).toHaveBeenCalledWith("warn", "asset_relay", expect.objectContaining({ outcome: "upstream_error", status: 403 }));
  });

  it("answers 502 when storage is unreachable or too large", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect((await GET(relay(R2))).status).toBe(502);
    fetchMock.mockResolvedValueOnce(new Response("x", { status: 200, headers: { "content-length": String(30 * 1024 * 1024) } }));
    expect((await GET(relay(R2))).status).toBe(502);
    fetchMock.mockResolvedValueOnce(new Response("x", { status: 500 }));
    expect((await GET(relay(R2))).status).toBe(502);
  });
});
