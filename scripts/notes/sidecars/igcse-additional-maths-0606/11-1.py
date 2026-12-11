"""SymPy assertions for 0606 lesson 11.1 (permutations versus combinations). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError). A numeric check gets verify(id, value, tolerance=...)
and must declare its required precision in NUMERIC.

Why a sidecar: ex-talent-show has two labelled parts, (a) a permutation count and (b) a combination count. The `list`
kind would accept the two values swapped between the parts, so each part is read by its label and checked on its own.
Every other block uses a declarative verify kind.
"""
import re
import sys
from pathlib import Path

from sympy import binomial, ff, simplify

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer  # noqa: E402


def labelled_parts(tex, labels):
    """{label: SymPy value} for answers written `(a) $...$ (b) $...$`; each label must appear exactly once."""
    found = {}
    for label in labels:
        matches = re.findall(r"\(" + label + r"\)\s*\$([^$]+)\$", tex)
        if len(matches) != 1:
            raise ValueError(f"part ({label}) must appear exactly once in {tex!r}")
        found[label] = parse_answer(matches[0].replace("\\,", ""))
    if len(re.findall(r"\([a-z]\)", tex)) != len(labels):
        raise ValueError(f"unexpected parts in {tex!r}")
    return found


def same_parts(tex, truths):
    published = labelled_parts(tex, list(truths))
    for label, truth in truths.items():
        if simplify(published[label] - truth) != 0:
            raise AssertionError(f"part ({label}): published {published[label]} is not {truth}")


# 14 acts: (a) ordered prizes 1st, 2nd, 3rd = falling factorial 14·13·12; (b) unranked finalists = 14 choose 3.
CHECKS = {
    "ex-talent-show": lambda tex: same_parts(tex, {"a": ff(14, 3), "b": binomial(14, 3)}),
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    verify("ex-talent-show", "(a) $2184$ (b) $364$")
    for wrong in ["(a) $364$ (b) $2184$", "(a) $2184$ (b) $728$", "(a) $2184$"]:
        try:
            verify("ex-talent-show", wrong)
        except (AssertionError, ValueError):
            continue
        raise SystemExit(f"accepted {wrong}")
    print("ok")
