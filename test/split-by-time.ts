/** What a file costs besides its own tests (environment, setup, imports), in the same seconds as slow-test-files.json. */
const BASE_SECONDS = 2;

/**
 * Splits test files into `count` groups of about equal time: slowest first, each to the lightest group so far. Every
 * path lands in exactly one group, and the split depends only on the set of paths and the recorded times, so runners
 * that never talk to each other agree on it. A file with no recorded time only makes the split less even.
 */
export function splitByTime(paths: readonly string[], count: number, seconds: Readonly<Record<string, number>>): string[][] {
  const cost = (path: string) => BASE_SECONDS + (seconds[path] ?? 0);
  const groups = Array.from({ length: count }, () => ({ total: 0, paths: [] as string[] }));
  for (const path of [...paths].sort((a, b) => cost(b) - cost(a) || (a < b ? -1 : 1))) {
    const lightest = groups.reduce((best, group) => (group.total < best.total ? group : best));
    lightest.paths.push(path);
    lightest.total += cost(path);
  }
  return groups.map((group) => group.paths);
}
