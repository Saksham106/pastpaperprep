import { relative, sep } from "node:path";
import { BaseSequencer, type TestSpecification } from "vitest/node";
import slowFiles from "./slow-test-files.json";
import { splitByTime } from "./split-by-time";

/** `vitest run --shard i/n` splits by path hash, which left one CI shard with 60% more work than another. */
export default class ShardSequencer extends BaseSequencer {
  async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
    const { shard, root } = this.ctx.config;
    if (!shard) return files;
    const byPath = new Map(files.map((spec) => [relative(root, spec.moduleId).split(sep).join("/"), spec]));
    // One project, so one spec per file. If that changes, fail rather than drop a spec.
    if (byPath.size !== files.length) throw new Error("shard-sequencer: two test specifications share a path");
    return splitByTime([...byPath.keys()], shard.count, slowFiles)[shard.index - 1].map((path) => byPath.get(path)!);
  }

  /** Slowest files first, so a runner doesn't end on one long file with its other cores idle. */
  async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    const seconds: Readonly<Record<string, number>> = slowFiles;
    const cost = (spec: TestSpecification) => seconds[relative(this.ctx.config.root, spec.moduleId).split(sep).join("/")] ?? 0;
    return (await super.sort(files)).sort((a, b) => cost(b) - cost(a));
  }
}
