"""SymPy assertions for 0606 lesson 12.3 (recognising arithmetic and geometric progressions). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar:
  - ex-classify and check-classify answer with a word (AP, GP, neither) plus a named value (d = ..., r = ...). No
    declarative kind reads a word and a value together. The truth tests every consecutive pair of the given terms:
    all differences equal -> AP with that d; no zero term and all ratios equal -> GP with that r; otherwise neither.
  - ex-lg-show is a "show that": the answer claims the terms form an AP and gives d. The truth works out both
    differences of the logarithms, asserts they are equal (so the set-up really is an AP), and compares the published
    d with them.
"""
import re
import sys
from pathlib import Path

from sympy import Rational, log, simplify, sqrt

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer  # noqa: E402


# ---------------------------------------------------------------------------------------------------- truths

def classify(terms):
    """('AP', d), ('GP', r), ('both', None) or ('neither', None), testing every consecutive pair."""
    diffs = [simplify(b - a) for a, b in zip(terms, terms[1:])]
    is_ap = all(simplify(x - diffs[0]) == 0 for x in diffs)
    is_gp = False
    if all(t != 0 for t in terms):
        ratios = [simplify(b / a) for a, b in zip(terms, terms[1:])]
        is_gp = all(simplify(x - ratios[0]) == 0 for x in ratios)
    if is_ap and is_gp:
        return "both", None
    if is_ap:
        return "AP", diffs[0]
    if is_gp:
        return "GP", ratios[0]
    return "neither", None


SEQUENCES = {
    "a": [23, 16, 9, 2],
    "b": [40, -10, Rational(5, 2), Rational(-5, 8)],
    "c": [3, 6, 12, 21],
}
CHECK_SEQUENCE = [2 + sqrt(3), 1, 2 - sqrt(3)]


def lg_differences():
    """lg 5, lg 15, lg 45: both consecutive differences."""
    terms = [log(5, 10), log(15, 10), log(45, 10)]
    return [simplify(b - a) for a, b in zip(terms, terms[1:])]


# ---------------------------------------------------------------------------------------------------- readers

def maths(text):
    return re.findall(r"\$([^$]+)\$", text)


def claimed_type(text):
    lowered = text.lower()
    if "neither" in lowered:
        return "neither"
    has_ap = "arithmetic" in lowered or re.search(r"\bAP\b", text)
    has_gp = "geometric" in lowered or re.search(r"\bGP\b", text)
    if has_ap and has_gp:
        return "both"
    if has_ap:
        return "AP"
    if has_gp:
        return "GP"
    raise ValueError(f"no progression type named in {text!r}")


def named_value(segment):
    name, sep, rhs = segment.partition("=")
    if not sep:
        raise ValueError(f"{segment!r}: write the value as d = ... or r = ...")
    return name.strip(), parse_answer(rhs.strip())


def check_one(text, terms):
    want_type, want_value = classify(terms)
    got_type = claimed_type(text)
    if got_type != want_type:
        raise AssertionError(f"{text!r} says {got_type}; the terms {terms} form {want_type}")
    segments = maths(text)
    if want_type in ("AP", "GP"):
        if len(segments) != 1:
            raise ValueError(f"{text!r}: give exactly one value, d = ... or r = ...")
        name, value = named_value(segments[0])
        want_name = "d" if want_type == "AP" else "r"
        if name != want_name:
            raise AssertionError(f"{text!r}: an {want_type} is described by {want_name}, not {name}")
        if simplify(value - want_value) != 0:
            raise AssertionError(f"{text!r}: {want_name} is {want_value}, not {value}")
    elif segments:
        raise AssertionError(f"{text!r}: a sequence that is {want_type} has no single d or r")


def check_classify_example(text):
    parts = re.split(r"\(([a-c])\)", text)
    found = {parts[i]: parts[i + 1] for i in range(1, len(parts) - 1, 2)}
    if set(found) != set(SEQUENCES):
        raise ValueError(f"{text!r}: answer parts (a), (b) and (c)")
    for label, terms in SEQUENCES.items():
        check_one(found[label], terms)


def check_lg_show(text):
    first, second = lg_differences()
    if simplify(first - second) != 0:
        raise RuntimeError("the set-up no longer gives an AP")
    if claimed_type(text) != "AP":
        raise AssertionError(f"{text!r} must conclude that the terms form an arithmetic progression")
    segments = maths(text)
    if not segments:
        raise ValueError(f"no maths in {text!r}")
    name, value = named_value(segments[-1])
    if name != "d":
        raise AssertionError(f"{text!r}: give the common difference as d = ...")
    if simplify(value - first) != 0:
        raise AssertionError(f"{text!r}: d is {first}, not {value}")
    for segment in segments[:-1]:
        if simplify(parse_answer(segment) - first) != 0:
            raise AssertionError(f"{text!r}: each difference is {first}, not {segment}")


# ---------------------------------------------------------------------------------------------------- the checks

CHECKS = {
    "ex-classify": check_classify_example,
    "check-classify": lambda text: check_one(text, CHECK_SEQUENCE),
    "ex-lg-show": check_lg_show,
}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    for label, terms in SEQUENCES.items():
        print(label, classify(terms))
    print("check", classify(CHECK_SEQUENCE))
    print("lg", lg_differences())
