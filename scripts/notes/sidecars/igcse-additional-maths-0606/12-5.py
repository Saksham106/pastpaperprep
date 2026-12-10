"""SymPy assertions for 0606 lesson 12.5 (convergence and infinite geometric sums). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar:
  - ex-explain-sum and ex-no-sum answer "explain whether it has a sum to infinity" in words plus values (the common
    ratio, its size, and for ex-explain-sum the sum itself). No declarative kind reads a conclusion word with values.
    The truth works out every consecutive ratio of the given terms (asserting they are equal), decides convergence
    from -1 < r < 1, and computes S_inf = a / (1 - r).
  - ex-remainder is a "show that" plus a solve: part (a) must be the identity asked for, proved with SymPy from the
    sum formulas; part (b) lists (r, a) pairs, solved from the question's data.
  - ex-exp-ratio has an inequality part and an exact part.
  - ex-cos-ratio is a set of angles in degrees (the `inequality` kind does not read degree signs).
  - check-which-converges has sequences as options: each option's ratios are worked out and the option is right
    exactly when the terms form a GP with -1 < r < 1.
"""
import re
import sys
from pathlib import Path

from sympy import (
    Abs, Eq, Interval, Rational, S, Symbol, cos, exp, oo, pi, simplify, solve, solveset, symbols,
)

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_same_set, parse_answer  # noqa: E402

x = Symbol("x")
theta = Symbol("theta")


# ---------------------------------------------------------------------------------------------------- truths

def ratio_of(terms):
    """The common ratio of the given terms; RuntimeError if they are not a geometric progression."""
    ratios = [simplify(b / a) for a, b in zip(terms, terms[1:])]
    if any(simplify(q - ratios[0]) != 0 for q in ratios):
        raise RuntimeError(f"{terms} is not a geometric progression")
    return ratios[0]


def converges(r):
    return bool(-1 < r < 1)


EXPLAIN_TERMS = [S(50), S(-20), S(8)]
NO_SUM_TERMS = [S(9), S(-12), S(16)]


def remainder_truth():
    """(a) S_inf - S_n for symbolic a, r, n; (b) every (r, a) with S_inf = 45 and the terms after the 4th adding to 5/9."""
    a, r, n = symbols("a r n")
    s_inf = a / (1 - r)
    s_n = a * (1 - r**n) / (1 - r)
    gap = simplify(s_inf - s_n)
    pairs = []
    for root in solve(Eq(45 - 45 * (1 - r**4), Rational(5, 9)), r):
        if root.is_real and converges(root):
            pairs.append((root, 45 * (1 - root)))
    return gap, pairs, (a, r, n, s_inf)


def exp_truths():
    ratio = ratio_of([S(4), exp(x), exp(2 * x) / 4])
    region = solveset(Abs(ratio) < 1, x, S.Reals)
    value = solveset(Eq(4 / (1 - ratio), 6), x, S.Reals)
    return region, value


def cos_truth():
    ratio = (3 + 2 * cos(theta * pi / 180)) / 4  # second term over first term, 4
    return solveset(Abs(ratio) < 1, theta, Interval(0, 360))


# ---------------------------------------------------------------------------------------------------- readers

def maths(text):
    return re.findall(r"\$([^$]+)\$", text)


def named(segment, name):
    left, sep, right = segment.rpartition("=")
    if not sep:
        raise ValueError(f"{segment!r}: write {name} = ...")
    if name not in left.replace(" ", ""):
        raise AssertionError(f"{segment!r} does not give {name}")
    return parse_answer(right.strip())


def says_exists(text):
    lowered = text.lower()
    negative = re.search(r"\bno sum to infinity\b|\bdoes not have\b|\bhas no\b|\bdoes not exist\b", lowered)
    positive = re.search(r"\bsum to infinity exists\b|\bhas a sum to infinity\b", lowered)
    if bool(negative) == bool(positive):
        raise ValueError(f"{text!r}: conclude clearly whether the sum to infinity exists")
    return bool(positive)


def check_explained(text, terms, with_sum):
    r = ratio_of(terms)
    segments = maths(text)
    if not segments:
        raise ValueError(f"no maths in {text!r}")
    published_r = named(segments[0], "r")
    if simplify(published_r - r) != 0:
        raise AssertionError(f"r is {r}, not {published_r}")
    exists = converges(r)
    if says_exists(text) != exists:
        raise AssertionError(f"{text!r}: with r = {r} the sum to infinity {'exists' if exists else 'does not exist'}")
    size = [s for s in segments[1:] if "rvert" in s or "|" in s]
    if not size:
        raise ValueError(f"{text!r}: compare |r| with 1")
    for s in size:
        relation = ">" if ">" in s else "<" if "<" in s else None
        if relation is None:
            raise ValueError(f"{s!r}: compare |r| with 1")
        if (relation == "<") != exists:
            raise AssertionError(f"{s!r}: |r| = {Abs(r)}")
        value = re.search(r"=\s*([^<>]+?)\s*[<>]", s)
        if value and simplify(parse_answer(value.group(1)) - Abs(r)) != 0:
            raise AssertionError(f"{s!r}: |r| is {Abs(r)}")
    if with_sum:
        published = named(segments[-1], "S_\\infty")
        if simplify(published - terms[0] / (1 - r)) != 0:
            raise AssertionError(f"S_inf is {terms[0] / (1 - r)}, not {published}")


def parts(text, labels):
    pieces = re.split(r"\(([a-z])\)", text)
    found = {pieces[i]: pieces[i + 1] for i in range(1, len(pieces) - 1, 2)}
    if set(found) != set(labels):
        raise ValueError(f"{text!r}: answer parts {labels}")
    return found


def check_remainder(text):
    gap, pairs, (a, r, n, s_inf) = remainder_truth()
    found = parts(text, ["a", "b"])
    seg_a = maths(found["a"])
    if len(seg_a) != 1:
        raise ValueError(f"{found['a']!r}: give the identity as one equation")
    lhs, sep, rhs = seg_a[0].partition("=")
    if not sep:
        raise ValueError("part (a) must be an equation")
    sub = {"S_\\infty": "Q", "S_n": "P"}
    lhs_t, rhs_t = lhs, rhs
    for k, v in sub.items():
        lhs_t, rhs_t = lhs_t.replace(k, v), rhs_t.replace(k, v)
    if lhs_t.replace(" ", "") != "Q-P":
        raise AssertionError(f"part (a) must show S_inf - S_n = ..., not {lhs!r}")
    claimed = parse_answer(rhs_t).subs({Symbol("Q"): s_inf, Symbol("P"): a * (1 - r**n) / (1 - r)})
    if simplify(claimed - gap) != 0:
        raise AssertionError(f"part (a): S_inf - S_n is {gap}, not {rhs!r}")
    if simplify(parse_answer(rhs_t).subs(Symbol("Q"), s_inf) - r**n * s_inf) != 0:
        raise AssertionError("part (a) must be written as r^n S_inf, the identity the question asks for")
    seg_b = maths(found["b"])
    if len(seg_b) != 1:
        raise ValueError(f"{found['b']!r}: give the pairs in one maths segment")
    options = re.split(r"\\text\{\s*or\s*\}", seg_b[0])
    got = []
    for option in options:
        values = {}
        for piece in option.split(","):
            name, sep, value = piece.partition("=")
            if not sep:
                raise ValueError(f"{piece!r}: write r = ..., a = ...")
            values[name.strip()] = parse_answer(value.strip())
        if set(values) != {"r", "a"}:
            raise AssertionError(f"{option!r}: give r and a")
        got.append((values["r"], values["a"]))
    if len(got) != len(pairs):
        raise AssertionError(f"{len(pairs)} pairs expected, {len(got)} given")
    for want in pairs:
        if not any(simplify(g[0] - want[0]) == 0 and simplify(g[1] - want[1]) == 0 for g in got):
            raise AssertionError(f"missing the pair r = {want[0]}, a = {want[1]}")


def check_exp(text):
    region, value = exp_truths()
    found = parts(text, ["a", "b"])
    seg_a, seg_b = maths(found["a"]), maths(found["b"])
    if len(seg_a) != 1 or len(seg_b) != 1:
        raise ValueError("one maths segment per part")
    check_same_set(seg_a[0], region, "x")
    (want,) = list(value)
    if simplify(named(seg_b[0], "x") - want) != 0:
        raise AssertionError(f"part (b): x = {want}")


def check_cos(text):
    segments = maths(text)
    if len(segments) != 1:
        raise ValueError("one maths segment")
    body = segments[0]
    numbers = re.findall(r"-?\d+(?:\.\d+)?(\^\{\\circ\})?", body)
    if not numbers or any(not deg for deg in numbers):
        raise ValueError(f"{body!r}: every angle needs ^{{\\circ}}")
    plain = body.replace("^{\\circ}", "")
    check_same_set(plain, cos_truth(), "theta")


def split_terms(option):
    segments = maths(option)
    if len(segments) != 1:
        raise ValueError(f"{option!r}: one maths segment of terms")
    pieces = [p.strip() for p in segments[0].split(",")]
    if pieces[-1] not in ("\\ldots", "\\dots"):
        raise ValueError(f"{option!r}: end the terms with \\ldots")
    return [parse_answer(p) for p in pieces[:-1]]


def check_which(option):
    terms = split_terms(option)
    r = ratio_of(terms)
    if not converges(r):
        raise AssertionError(f"{option!r} has r = {r}, so no sum to infinity")


# ---------------------------------------------------------------------------------------------------- the checks

CHECKS = {
    "ex-explain-sum": lambda text: check_explained(text, EXPLAIN_TERMS, with_sum=True),
    "ex-no-sum": lambda text: check_explained(text, NO_SUM_TERMS, with_sum=False),
    "ex-remainder": check_remainder,
    "ex-exp-ratio": check_exp,
    "ex-cos-ratio": check_cos,
    "check-which-converges": check_which,
}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    print("explain", ratio_of(EXPLAIN_TERMS), EXPLAIN_TERMS[0] / (1 - ratio_of(EXPLAIN_TERMS)))
    print("no sum", ratio_of(NO_SUM_TERMS))
    print("remainder", remainder_truth()[:2])
    print("exp", exp_truths())
    print("cos", cos_truth())
