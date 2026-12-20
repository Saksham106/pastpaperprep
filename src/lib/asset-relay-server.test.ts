import { describe, expect, it } from "vitest";
import { relayUpstream } from "@/lib/asset-relay-server";

const ACCOUNT = "0123456789abcdef0123456789abcdef";
const ENV = {
  R2_ACCOUNT_ID: ACCOUNT,
  R2_BUCKET_NAME: "pastpaperprep-assets",
  NEXT_PUBLIC_SUPABASE_URL: "https://wrigscheuwsooyvayclz.supabase.co",
};
const R2 = `https://${ACCOUNT}.r2.cloudflarestorage.com/pastpaperprep-assets/0654/q1.webp?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=abc`;
const SUPABASE = "https://wrigscheuwsooyvayclz.supabase.co/storage/v1/object/sign/question-assets/0610/q1.webp?token=t";

describe("relayUpstream", () => {
  it("accepts signed links into our own private bucket, typed by object name", () => {
    expect(relayUpstream(R2, ENV)).toEqual({ url: new URL(R2), contentType: "image/webp" });
    expect(relayUpstream(SUPABASE, ENV)?.contentType).toBe("image/webp");
    const explanation = R2.replace("0654/q1.webp", "explanations/igcse-coordinated-sciences-0654/q1.json");
    expect(relayUpstream(explanation, ENV)?.contentType).toBe("application/json");
  });

  it("refuses every other host, bucket, object type or unsigned link", () => {
    const refused = [
      null,
      "",
      "not a url",
      R2.replace("https:", "http:"),
      R2.replace(ACCOUNT, "f".repeat(32)),
      R2.replace("pastpaperprep-assets", "someone-else"),
      R2.replace("&X-Amz-Signature=abc", ""),
      R2.replace("q1.webp", "q1.html"),
      R2.replace("0654/q1.webp", "0654/%2e%2e/q1.webp"),
      R2.replace("0654/q1.webp", "0654%2fq1.webp"),
      R2.replace(".com/", ".com:8443/"),
      R2.replace("https://", "https://user:pass@"),
      `https://evil.example/pastpaperprep-assets/q1.webp?X-Amz-Signature=abc`,
      `https://${ACCOUNT}.r2.cloudflarestorage.com.evil.example/pastpaperprep-assets/q1.webp?X-Amz-Signature=abc`,
      SUPABASE.replace("question-assets", "avatars"),
      SUPABASE.replace("/sign/", "/public/"),
      SUPABASE.replace("?token=t", ""),
      SUPABASE.replace("wrigscheuwsooyvayclz", "otherproject"),
      `${R2}${"a".repeat(5000)}`,
    ];
    for (const raw of refused) expect(relayUpstream(raw, ENV), String(raw)).toBeNull();
  });

  it("refuses R2 links when the account isn't configured", () => {
    expect(relayUpstream(R2, { ...ENV, R2_ACCOUNT_ID: undefined })).toBeNull();
    expect(relayUpstream(R2, { ...ENV, R2_BUCKET_NAME: undefined })).toBeNull();
  });
});
