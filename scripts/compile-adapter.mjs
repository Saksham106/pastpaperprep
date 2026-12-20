// The deployment adapter for the compile step only (see scripts/next-build.mjs).
//
// On Vercel, NEXT_ADAPTER_PATH names Vercel's adapter. Next applies its modifyConfig whenever it loads the config,
// and runs its onBuildComplete at the end of every `next build`, compile mode included. After compile mode the
// output is unfinished (no pages yet), so Vercel's onBuildComplete fails there. This adapter is Vercel's own with
// onBuildComplete left out: the compile step gets the same config, and the real hook runs once, after the generate
// step, with the finished build. Next skips the hook when an adapter has none (build/adapter/build-complete.js).
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { withoutBuildComplete } from "./next-build.mjs";

const realPath = process.env.PPP_REAL_ADAPTER_PATH;
if (!realPath) throw new Error("compile-adapter: PPP_REAL_ADAPTER_PATH is not set");
const loaded = await import(pathToFileURL(createRequire(import.meta.url).resolve(realPath)).href);
const real = loaded.default ?? loaded;

export default withoutBuildComplete(real);

