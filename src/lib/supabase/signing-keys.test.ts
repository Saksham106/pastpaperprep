// @vitest-environment node
import http from "node:http";
import type { AddressInfo } from "node:net";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The installed @supabase/ssr and auth-js run for real against a local Auth server, with keys made
// here. Each case runs twice: with the key shipped, and as before (nothing shipped for the project).
type PublicKey = JsonWebKey & { kid: string };
const { shipped, jar } = vi.hoisted(() => ({
  shipped: { projectUrl: "", keys: [] as unknown[] },
  jar: { cookies: [] as { name: string; value: string }[], set: [] as string[] },
}));
vi.mock("@/lib/supabase/signing-keys.json", () => ({ default: shipped }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => jar.cookies, set: (name: string) => { jar.set.push(name); } }),
}));
import { updateSession } from "@/lib/supabase/proxy";
import { createClient } from "@/lib/supabase/server";

const USER = "00000000-0000-4000-8000-000000000001";
const now = () => Math.floor(Date.now() / 1000);
const b64 = (value: unknown) => Buffer.from(typeof value === "string" ? value : JSON.stringify(value)).toString("base64url");

let server: http.Server;
let origin = "";
let log: string[] = [];
let published: PublicKey[] = [];
let validTokens = new Set<string>();
let refreshStatus = 200;
let refreshedToken = "";
let jwksMode: "ok" | "down" | "cut" = "ok";
let current: CryptoKeyPair, other: CryptoKeyPair, currentJwk: PublicKey, nextJwk: PublicKey;
let project = 0;

const makePair = () => crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const publicJwk = async (pair: CryptoKeyPair, kid: string): Promise<PublicKey> =>
  ({ ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid, alg: "ES256", use: "sig", key_ops: ["verify"] });

async function sign(signer: CryptoKey, header: object, claims: object = {}) {
  const body = `${b64({ typ: "JWT", alg: "ES256", ...header })}.${b64({ sub: USER, role: "authenticated", exp: now() + 3600, ...claims })}`;
  return `${body}.${Buffer.from(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, signer, Buffer.from(body))).toString("base64url")}`;
}

beforeAll(async () => {
  [current, other] = [await makePair(), await makePair()];
  [currentJwk, nextJwk] = [await publicJwk(current, "current"), await publicJwk(other, "next")];
  server = http.createServer((request, response) => {
    const path = request.url!.replace("/auth/v1", "").split("?")[0];
    log.push(path);
    const reply = (status: number, body: unknown) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(body));
    };
    if (path === "/.well-known/jwks.json") {
      if (jwksMode === "down") return void request.socket.destroy();
      if (jwksMode === "cut") {
        response.writeHead(200, { "content-type": "application/json", "content-length": "500" });
        return void response.write('{"keys":[', () => response.destroy());
      }
      return reply(200, { keys: published });
    }
    if (path === "/user") {
      const known = validTokens.has((request.headers.authorization ?? "").replace("Bearer ", ""));
      return known ? reply(200, { id: USER }) : reply(403, { code: 403, error_code: "bad_jwt", msg: "invalid JWT" });
    }
    if (path === "/token") {
      return refreshStatus === 200
        ? reply(200, { access_token: refreshedToken, refresh_token: "rotated", token_type: "bearer", expires_in: 3600, user: { id: USER } })
        : reply(refreshStatus, { code: refreshStatus, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" });
    }
    reply(404, {});
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise((resolve) => server.close(resolve)));

beforeEach(async () => {
  published = [currentJwk];
  validTokens = new Set();
  refreshStatus = 200;
  refreshedToken = await sign(current.privateKey, { kid: "current" }, { exp: now() + 3601 });
  jwksMode = "ok";
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

/** auth-js caches keys per project name for the process, so every run gets a new project name. */
function newProject(keys: PublicKey[] | null) {
  const url = `https://project-${++project}.supabase.test`;
  Object.assign(shipped, keys ? { projectUrl: url, keys } : { projectUrl: "https://another-project.supabase.test", keys: [currentJwk] });
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "publishable-test-key");
  const realFetch = globalThis.fetch;
  vi.stubGlobal("fetch", (input: string, init?: RequestInit) => realFetch(String(input).replace(url, origin), init));
  log = [];
  return `sb-project-${project}-auth-token`;
}

const sessionCookie = (name: string, token: string, expiresAt: number) =>
  ({ name, value: `base64-${b64({ access_token: token, refresh_token: "r1", token_type: "bearer", expires_in: 3600, expires_at: expiresAt, user: { id: USER } })}` });

async function claimsFor(token: string, expiresAt = now() + 3600, jwt?: string) {
  jar.cookies = [sessionCookie(`sb-project-${project}-auth-token`, token, expiresAt)];
  jar.set = [];
  const client = await createClient();
  const outcome: { sub?: string | null; error?: unknown; thrown?: string } = await client.auth.getClaims(jwt).then(
    ({ data, error }) => ({ sub: data?.claims.sub ?? null, error: error && [error.name, error.status, error.message] }),
    (thrown: Error) => ({ thrown: thrown.name }),
  );
  return { ...outcome, cookies: jar.set.map((name) => name.replace(/\d+/, "N")) };
}

async function proxyFor(token: string, expiresAt = now() + 3600) {
  const { name, value } = sessionCookie(`sb-project-${project}-auth-token`, token, expiresAt);
  const response = await updateSession(new NextRequest("https://pastpaperprep.com/dashboard", { headers: { cookie: `${name}=${value}` } }));
  return response.cookies.getAll().map((cookie) => [cookie.name.replace(/\d+/, "N"), cookie.value !== "", cookie.maxAge, cookie.path, cookie.sameSite]);
}

/** Runs a case as before and with the key shipped; returns both, with the calls each made. */
async function both<T>(run: () => Promise<T>) {
  newProject(null);
  const before = { result: await run(), calls: log };
  newProject([currentJwk]);
  const after = { result: await run(), calls: log };
  return { before, after };
}
const JWKS = "/.well-known/jwks.json";

describe("shipped signing keys", () => {
  it("verifies a session in the proxy and in a route without any request", async () => {
    const token = await sign(current.privateKey, { kid: "current" });
    const { before, after } = await both(async () => { await proxyFor(token); return claimsFor(token); });
    expect(before).toEqual({ result: { sub: USER, error: null, cookies: [] }, calls: [JWKS] });
    expect(after).toEqual({ result: before.result, calls: [] });
  });

  it("still verifies when the key download fails or is cut off, where it failed before", async () => {
    const token = await sign(current.privateKey, { kid: "current" });
    for (jwksMode of ["down", "cut"] as const) {
      const { before, after } = await both(() => claimsFor(token));
      expect(before.result).toMatchObject({ sub: null, error: ["AuthRetryableFetchError", 0, expect.any(String)] });
      expect(after.result).toEqual({ sub: USER, error: null, cookies: [] });
    }
  });

  it("makes no download for requests that arrive together", async () => {
    const token = await sign(current.privateKey, { kid: "current" });
    const { before, after } = await both(() => Promise.all(Array.from({ length: 5 }, () => claimsFor(token))));
    expect(before.calls).toEqual(Array(5).fill(JWKS));
    expect(after).toEqual({ result: before.result, calls: [] });
  });

  it("downloads a rotated key once, then uses the library's cache", async () => {
    published = [nextJwk, currentJwk];
    const token = await sign(other.privateKey, { kid: "next" });
    const { before, after } = await both(async () => [await claimsFor(token), await claimsFor(token)]);
    expect(after).toEqual(before);
    expect(after.result[0].sub).toBe(USER);
    expect(after.calls).toEqual([JWKS]);
  });

  it("keeps trusting a revoked key until it is removed from the file and deployed", async () => {
    published = [nextJwk];
    const token = await sign(current.privateKey, { kid: "current" });
    const { before, after } = await both(() => claimsFor(token));
    expect(before.result.sub).toBeNull();
    expect(after.result.sub).toBe(USER);
    newProject([nextJwk]);
    expect(await claimsFor(token)).toEqual(before.result);
  });
});

describe("rejections match the library without a shipped key", () => {
  const cases: [string, () => Promise<string>, string | null][] = [
    ["forged signature under the shipped key id", () => sign(other.privateKey, { kid: "current" }), "AuthInvalidJwtError"],
    ["changed payload", async () => { const [head, , signature] = (await sign(current.privateKey, { kid: "current" })).split("."); return `${head}.${b64({ sub: "someone-else", exp: now() + 3600 })}.${signature}`; }, "AuthInvalidJwtError"],
    ["key id nobody published (another project's token)", () => sign(other.privateKey, { kid: "foreign" }, { iss: "https://foreign.supabase.co/auth/v1" }), "AuthApiError"],
    ["no key id", () => sign(other.privateKey, {}), "AuthApiError"],
    ["HS256 header naming the shipped key", () => sign(other.privateKey, { alg: "HS256", kid: "current" }), "AuthApiError"],
    ["alg none", () => sign(other.privateKey, { alg: "none", kid: "current" }), null],
    ["RS256 header naming the shipped EC key", () => sign(other.privateKey, { alg: "RS256", kid: "current" }), null],
    ["expired token whose cookie claims it is fresh", () => sign(current.privateKey, { kid: "current" }, { exp: now() - 10 }), "AuthInvalidJwtError"],
    ["token without exp", () => sign(current.privateKey, { kid: "current" }, { exp: undefined }), "AuthInvalidJwtError"],
  ];
  it.each(cases)("%s", async (_name, makeToken, errorName) => {
    const token = await makeToken();
    const { before, after } = await both(() => claimsFor(token));
    expect(after.result).toEqual(before.result);
    expect(after.calls.filter((path) => path !== JWKS)).toEqual(before.calls.filter((path) => path !== JWKS));
    if (errorName) expect(after.result).toMatchObject({ sub: null, error: [errorName, expect.anything(), expect.any(String)] });
    else expect(after.result).toHaveProperty("thrown");
  });

  it("does not check the issuer claim, as before: only the key decides", async () => {
    const token = await sign(current.privateKey, { kid: "current" }, { iss: "https://foreign.supabase.co/auth/v1" });
    const { before, after } = await both(() => claimsFor(token));
    expect(after.result).toEqual(before.result);
    expect(after.result.sub).toBe(USER);
  });

  it("asks the Auth server about an HS256 session and accepts its answer", async () => {
    const token = await sign(other.privateKey, { alg: "HS256" });
    validTokens.add(token);
    const { before, after } = await both(() => claimsFor(token));
    expect(after).toEqual(before);
    expect(after).toMatchObject({ result: { sub: USER }, calls: ["/user"] });
  });

  it("never offers the key to another project, and keeps options a caller passes", async () => {
    published = [nextJwk];
    const token = await sign(current.privateKey, { kid: "current" });
    newProject(null);
    expect((await claimsFor(token)).sub).toBeNull();
    newProject([currentJwk]);
    const client = await createClient();
    expect((await client.auth.getClaims(token, { jwks: { keys: [] } })).data).toBeNull();
    const expired = await sign(current.privateKey, { kid: "current" }, { exp: now() - 10 });
    expect((await client.auth.getClaims(expired)).data).toBeNull();
    expect((await client.auth.getClaims(expired, { allowExpired: true })).data?.claims.sub).toBe(USER);
  });
});

describe("refresh and cookies are unchanged", () => {
  it.each([
    ["expired session", -60, -60],
    ["inside the 90 second margin", 60, 60],
    ["device clock slow: cookie says expired, token is valid", 3600, -60],
  ])("%s is refreshed and written once", async (_name, tokenExp, cookieExp) => {
    const token = await sign(current.privateKey, { kid: "current" }, { exp: now() + tokenExp });
    const { before, after } = await both(async () => ({ proxy: await proxyFor(token, now() + cookieExp), route: await claimsFor(token, now() + cookieExp) }));
    expect(after.result).toEqual(before.result);
    expect(after.result.proxy).toEqual([["sb-project-N-auth-token", true, expect.any(Number), "/", "lax"]]);
    expect(after.result.route).toMatchObject({ sub: USER, cookies: ["sb-project-N-auth-token"] });
    expect(after.calls).toEqual(["/token", "/token"]);
    expect(before.calls).toEqual(["/token", JWKS, "/token"]);
  });

  it("device clock fast: cookie says fresh, token has expired, so it is rejected without a refresh", async () => {
    const token = await sign(current.privateKey, { kid: "current" }, { exp: now() - 60 });
    const { before, after } = await both(() => claimsFor(token, now() + 18 * 3600));
    expect(after).toEqual(before);
    expect(after).toMatchObject({ result: { sub: null, cookies: [] }, calls: [] });
  });

  it("a dead refresh token signs the session out and clears its cookie", async () => {
    refreshStatus = 400;
    const token = await sign(current.privateKey, { kid: "current" }, { exp: now() - 60 });
    const { before, after } = await both(async () => ({ proxy: await proxyFor(token, now() - 60), route: await claimsFor(token, now() - 60) }));
    expect(after).toEqual(before);
    expect(after.result.proxy).toEqual([["sb-project-N-auth-token", false, 0, "/", "lax"]]);
    expect(after.result.route.sub).toBeNull();
  });
});

describe("signing-keys.json", () => {
  it("holds only public verification keys for one https project", async () => {
    const { default: file } = await vi.importActual<{ default: { projectUrl: string; keys: Record<string, unknown>[] } }>("@/lib/supabase/signing-keys.json");
    expect(new URL(file.projectUrl).origin).toBe(file.projectUrl);
    expect(file.projectUrl).toMatch(/^https:\/\/[a-z]+\.supabase\.co$/);
    expect(file.keys.length).toBeGreaterThan(0);
    for (const key of file.keys) {
      expect(key).toMatchObject({ kty: "EC", crv: "P-256", alg: "ES256", use: "sig", key_ops: ["verify"], kid: expect.any(String) });
      expect(Object.keys(key).filter((field) => !["alg", "crv", "ext", "key_ops", "kid", "kty", "use", "x", "y"].includes(field))).toEqual([]);
      await crypto.subtle.importKey("jwk", key as JsonWebKey, { name: "ECDSA", namedCurve: "P-256" }, true, ["verify"]);
    }
  });
});
