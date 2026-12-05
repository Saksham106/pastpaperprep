import "server-only";

import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { sha256 } from "./bundle";
import type { BundledPaper, ManifestPaper } from "./catalog";

/** Paid predicted papers: bundled JSON in the private R2 bucket at this key, loaded only after the access check. */
export const privatePaperKey = (subject: string, slug: string) => `predicted-papers/${subject}/${slug}.json`;

export type ObjectReader = (key: string) => Promise<string | undefined>;

function r2Reader(): ObjectReader {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET_NAME?.trim();
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) throw new Error("R2 configuration is incomplete");
  const client = new S3Client({ region: "auto", endpoint: `https://${accountId}.r2.cloudflarestorage.com`, forcePathStyle: true, credentials: { accessKeyId, secretAccessKey } });
  return async (key) => {
    try {
      const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      return await object.Body?.transformToString("utf-8");
    } catch (error) {
      if ((error as { name?: string }).name === "NoSuchKey") return undefined;
      throw error;
    }
  };
}

/** Verified papers by sha256: a paper's bytes never change without a new manifest hash, so a hit is always current. */
const cache = new Map<string, BundledPaper>();

export class PaperIntegrityError extends Error {}

/** Loads a paid paper and checks its bytes against the manifest hash; undefined if the object is missing. */
export async function loadPrivatePaper(subject: string, entry: ManifestPaper, read: ObjectReader = r2Reader()): Promise<BundledPaper | undefined> {
  const hit = cache.get(entry.sha256);
  if (hit) return hit;
  const text = await read(privatePaperKey(subject, entry.slug));
  if (text === undefined) return undefined;
  if (sha256(text) !== entry.sha256) throw new PaperIntegrityError(`Predicted paper ${subject}/${entry.slug} does not match the manifest`);
  const paper = JSON.parse(text) as BundledPaper;
  cache.set(entry.sha256, paper);
  return paper;
}

export const clearPrivatePaperCache = () => cache.clear();
