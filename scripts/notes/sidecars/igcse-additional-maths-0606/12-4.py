"""SymPy assertions for 0606 lesson 12.4 (progression terms and finite sums). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`.

Why a sidecar: these examples have several parts, each answered with a named value (u_20 = ..., S_6 = ..., n = ...),
some exact and some rounded, and one part is a "show that" whose answer is an expression in n. No declarative kind
reads named values with subscripts part by part, so every part is checked here.

How the truths are built (no final answer is typed in): each truth is computed from the question's own data with the
nth-term and sum formulas, by solving the stated conditions, or (for "least number of terms") by adding terms one at a
time until the total passes the target.

Published answers are read part by part: `(a) $u_{20} = -19$ (b) $S_{20} = 190$`. Each part holds one or more maths
segments `name = value` (exact) or `name \\approx value` (rounded half-up to the part's precision). The set of names in
a part must be exactly the expected set.
"""
import re
import sys
from pathlib import Path

from sympy import Rational, expand_log, log, simplify, solve, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_rounded, parse_answer  # noqa: E402

n, r, a, d = symbols("n r a d")


# ---------------------------------------------------------------------------------------------------- formulas

def ap_term(first, diff, k):
    return first + (k - 1) * diff


def ap_sum(first, diff, k):
    return Rational(1, 2) * k * (2 * first + (k - 1) * diff)


def gp_term(first, ratio, k):
    return first * ratio ** (k - 1)


def gp_sum(first, ratio, k):
    return first * (1 - ratio**k) / (1 - ratio)


def least_terms(term, target):
    """Smallest whole k with u_1 + ... + u_k > target, by adding the terms one at a time."""
    total, k = 0, 0
    while total <= target:
        k += 1
        total += term(k)
        if k > 10_000:
            raise RuntimeError("the sum never passes the target")
    return k


# ---------------------------------------------------------------------------------------------------- truths

def ex_ap_basics():
    """38, 35, 32, ...: the 20th term, the sum of the first 20 terms, and which term is -22."""
    first, diff = 38, 35 - 38
    which = [k for k in solve(ap_term(first, diff, n) + 22, n) if k.is_integer and k > 0]
    if len(which) != 1:
        raise RuntimeError("-22 is not exactly one term of the progression")
    return {"a": [("u_20", ap_term(first, diff, 20), None)],
            "b": [("S_20", ap_sum(first, diff, 20), None)],
            "c": [("n", which[0], None)]}


def ex_ln_show():
    """Terms ln 25, ln 125, ln 625: S_n as an expression in n; then n with S_n = 22 ln 25."""
    terms = [log(25), log(125), log(625)]
    first = terms[0]
    diffs = [expand_log(t2 - t1, force=True) for t1, t2 in zip(terms, terms[1:])]
    if simplify(diffs[0] - diffs[1]) != 0:
        raise RuntimeError("the terms are not an arithmetic progression")
    s_n = ap_sum(first, diffs[0], n)
    roots = [k for k in solve(expand_log(s_n - 22 * log(25), force=True), n) if k.is_integer and k > 0]
    if len(roots) != 1:
        raise RuntimeError(f"expected one positive whole n, got {roots}")
    return {"a": [("S_n", s_n, None)], "b": [("n", roots[0], None)]}


def ex_gp_two_terms():
    """2nd term 54, 5th term -16: r and a, then the exact sum of the first 6 terms."""
    real = [s for s in solve([a * r - 54, a * r**4 + 16], [a, r], dict=True) if s[r].is_real]
    if len(real) != 1:
        raise RuntimeError(f"expected one real ratio, got {real}")
    first, ratio = real[0][a], real[0][r]
    return {"a": [("r", ratio, None), ("a", first, None)], "b": [("S_6", gp_sum(first, ratio, 6), None)]}


def ex_gp_sum_three():
    """First term 5, sum of the first three terms 65, all terms positive: r and the sum of the first 6 terms."""
    first = 5
    ratios = [k for k in solve(gp_sum(first, r, 3) - 65, r) if k.is_real and k > 0]
    if len(ratios) != 1:
        raise RuntimeError(f"expected one positive ratio, got {ratios}")
    return {"": [("r", ratios[0], None), ("S_6", gp_sum(first, ratios[0], 6), None)]}


def ex_reading():
    """15 pages on day 1, 2 more each day: pages on day 20; first day the total is above 480."""
    first, diff = 15, 2
    return {"a": [("u_20", ap_term(first, diff, 20), None)],
            "b": [("n", least_terms(lambda k: ap_term(first, diff, k), 480), None)]}


def ex_donations():
    """500 in month 1, 6% more each month: month 12 to 3 s.f.; first month the total is over 10 000."""
    first, ratio = 500, Rational(106, 100)
    return {"a": [("u_12", gp_term(first, ratio, 12), 3)],
            "b": [("n", least_terms(lambda k: gp_term(first, ratio, k), 10_000), None)]}


# ---------------------------------------------------------------------------------------------------- reading answers

PART = re.compile(r"\(([a-z])\)")
SEGMENT = re.compile(r"\$([^$]+)\$")


def parts_of(text):
    pieces = PART.split(text)
    if len(pieces) == 1:
        return {"": text}
    if pieces[0].strip():
        raise ValueError(f"{text!r}: text before part (a)")
    return {pieces[i]: pieces[i + 1] for i in range(1, len(pieces) - 1, 2)}


def norm(name):
    return re.sub(r"[\s{}]", "", name).replace("\\", "")


def check_segment(segment, truth, sf, tex):
    if "\\approx" in segment:
        if sf is None:
            raise AssertionError(f"{segment!r}: this value is exact, so write it with =")
        check_rounded("\\approx " + segment.split("\\approx", 1)[1], truth, sf=sf)
        return
    value = parse_answer(segment)
    if sf is not None:
        raise AssertionError(f"{segment!r}: give this value rounded, with \\approx")
    if simplify(expand_log(value - truth, force=True)) != 0:
        raise AssertionError(f"{segment!r} in {tex!r} is not {truth}")


def check_parts(text, want):
    got = parts_of(text)
    if set(got) != set(want):
        raise AssertionError(f"{text!r}: parts {sorted(got)} given, {sorted(want)} expected")
    for label, expected in want.items():
        segments = SEGMENT.findall(got[label])
        named = {}
        for segment in segments:
            name = re.split(r"=|\\approx", segment, maxsplit=1)[0]
            named[norm(name)] = segment
        names = {name for name, _, _ in expected}
        if set(named) != names:
            raise AssertionError(f"{text!r} part ({label}): names {sorted(named)} given, {sorted(names)} expected")
        for name, truth, sf in expected:
            check_segment(named[name], truth, sf, text)


# ---------------------------------------------------------------------------------------------------- the checks

CHECKS = {
    "ex-ap-basics": lambda text: check_parts(text, ex_ap_basics()),
    "ex-ln-show": lambda text: check_parts(text, ex_ln_show()),
    "ex-gp-two-terms": lambda text: check_parts(text, ex_gp_two_terms()),
    "ex-gp-sum-three": lambda text: check_parts(text, ex_gp_sum_three()),
    "ex-reading": lambda text: check_parts(text, ex_reading()),
    "ex-donations": lambda text: check_parts(text, ex_donations()),
}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    for name in ("ex_ap_basics", "ex_ln_show", "ex_gp_two_terms", "ex_gp_sum_three", "ex_reading", "ex_donations"):
        print(name, globals()[name]())
