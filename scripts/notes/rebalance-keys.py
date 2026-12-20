"""Spread multiple-choice keys evenly over the option positions, deterministically.

The renderer shows options in authored order, and writers put the key first ~95% of the time, so "always pick the
first" scored 622/655. This moves each key into a slot chosen per course: checks are grouped by option count, ordered
by a stable hash of "<item>:<check id>", and given slots round-robin, so positions are balanced overall but no single
check's slot is predictable from its place in a lesson. Distractors keep their relative order. All-numeric option sets
are sorted ascending instead (their order would otherwise hint at the key). Rewrites lesson files in place.

usage: python3 -I scripts/notes/rebalance-keys.py . <course slug> [--check]   (then validate-lesson --fix and write-receipts)
"""
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

NUM = re.compile(r"^\s*[-−]?\$?\d[\d,.]*\s*%?\s*\$?\s*$")


def checks_in(node, out):
    if isinstance(node, dict):
        options = node.get("options")
        if isinstance(options, list) and options and all(isinstance(o, dict) and "correct" in o for o in options):
            out.append(node)
        for value in node.values():
            checks_in(value, out)
    elif isinstance(node, list):
        for value in node:
            checks_in(value, out)
    return out


def number(text):
    return float(text.replace("−", "-").replace("$", "").replace("%", "").replace(",", "").strip())


def main():
    repo, slug = Path(sys.argv[1]), sys.argv[2]
    check_only = "--check" in sys.argv
    files = sorted((repo / "src/content/notes" / slug / "lessons").glob("*.json"))
    lessons = {path: json.loads(path.read_text()) for path in files}
    groups = defaultdict(list)
    numeric = []
    for path, lesson in lessons.items():
        for check in checks_in(lesson, []):
            keys = [i for i, option in enumerate(check["options"]) if option["correct"]]
            if len(keys) != 1:
                sys.exit(f"{path.name} {check.get('id')}: expected exactly one key, found {len(keys)}")
            if all(NUM.match(option["text"]) for option in check["options"]):
                numeric.append(check)
                continue
            digest = hashlib.sha256(f"{lesson['item']}:{check.get('id')}".encode()).hexdigest()
            groups[len(check["options"])].append((digest, check))
    before = Counter()
    after = Counter()
    for size, members in groups.items():
        for index, (_, check) in enumerate(sorted(members, key=lambda pair: pair[0])):
            options = check["options"]
            key = next(i for i, option in enumerate(options) if option["correct"])
            before[key] += 1
            target = index % size
            rest = [option for option in options if not option["correct"]]
            rest.insert(target, options[key])
            check["options"] = rest
            after[target] += 1
    for check in numeric:
        before[next(i for i, option in enumerate(check["options"]) if option["correct"])] += 1
        check["options"].sort(key=lambda option: number(option["text"]))
        after[next(i for i, option in enumerate(check["options"]) if option["correct"])] += 1
    total = sum(after.values())
    print(f"{slug}: {total} checks ({len(numeric)} numeric, sorted)")
    print("  before:", {k: f"{v / total:.0%}" for k, v in sorted(before.items())})
    print("  after: ", {k: f"{v / total:.0%}" for k, v in sorted(after.items())})
    if check_only:
        return
    for path, lesson in lessons.items():
        path.write_text(json.dumps(lesson, indent=2, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
