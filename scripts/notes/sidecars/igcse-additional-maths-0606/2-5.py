"""SymPy assertions for 0606 lesson 2.5 (quadratic inequalities). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar:
- check-repeated-root: the solution set is a single value (or, for distractors, "no value" or inequality pieces),
  which the `inequality` kind can't read in one option list. Each option is read as a set (x = a, no value, or
  inequality pieces) and compared with solveset of the question's own inequality.
- check-no-divide: same reader, so the options share one parser (the truth is solveset of 3x^2 > 4x).
- ex-hence-square: two parts. (a) the completed form must equal the question's quadratic, use x once, inside a squared
  bracket, and have the shape p - (x - q)^2; (b) the solution set must equal solveset of the question's inequality.
- ex-show-k: a "show that" plus a set in k. The shown inequality must be the printed target AND a positive multiple of
  the discriminant (in k) of the quadratic got by substituting the line into the curve, with the sign ">" that two
  distinct points need; the set must equal solveset of that discriminant > 0 over k.
"""
import re
import sys
from pathlib import Path

from sympy import Eq, FiniteSet, Pow, S, discriminant, expand, preorder_traversal, simplify, solveset, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer, parse_set  # noqa: E402

x, k = symbols("x k")


def pieces(tex):
    return re.findall(r"\$(.+?)\$", tex, re.S)


def published_set(tex, var="x"):
    """`x = a` -> {a}; `No value of x` -> empty; otherwise inequality pieces joined by \\text{ or }."""
    plain = re.sub(r"\$.+?\$", " ", tex).strip().lower()
    if plain.startswith("no value"):
        return S.EmptySet
    found = pieces(tex)
    if len(found) != 1:
        raise ValueError(f"cannot read {tex!r}")
    body = found[0]
    point = re.fullmatch(r"\s*%s\s*=\s*(.+?)\s*" % var, body)
    if point:
        return FiniteSet(parse_answer(point.group(1)))
    return parse_set(body, var)


def same_set(tex, truth, var="x"):
    got = published_set(tex, var)
    if got.symmetric_difference(truth) != S.EmptySet:
        raise AssertionError(f"published set {got} is not {truth}")


def set_check(relation, var=x):
    truth = solveset(relation, var, S.Reals)
    return lambda tex: same_set(tex, truth, var.name)


HENCE_F = 7 + 4 * x - x**2
HENCE_REL = HENCE_F > 3


def check_hence_square(tex):
    got = pieces(tex)
    if len(got) != 2:
        raise ValueError(f"{tex!r}: give the completed form and the solution set ({len(got)} pieces)")
    sides = got[0].split("=")
    if len(sides) != 2:
        raise ValueError(f"{got[0]!r} should read 7 + 4x - x^2 = p - (x - q)^2")
    if simplify(parse_answer(sides[0]) - HENCE_F) != 0:
        raise AssertionError(f"{sides[0]!r} is not the quadratic in the question")
    rhs = parse_answer(sides[1])
    if simplify(expand(rhs) - HENCE_F) != 0:
        raise AssertionError(f"{sides[1]!r} is not identical to {HENCE_F}")
    squared = any(isinstance(node, Pow) and node.exp == 2 and node.base.has(x) for node in preorder_traversal(rhs))
    if sides[1].count("x") != 1 or not squared or not re.search(r"-\s*\(", sides[1]):
        raise AssertionError(f"{sides[1]!r} is not in the form p - (x - q)^2")
    same_set(f"${got[1]}$", solveset(HENCE_REL, x, S.Reals))


SHOW_K_TARGET = k**2 - 8 * k - 20  # printed in the question
SHOW_K_QUAD = expand(x**2 + 4 * x + 9 - k * x)  # curve minus line, = 0 where they meet


def check_show_k(tex):
    got = pieces(tex)
    if len(got) != 2:
        raise ValueError(f"{tex!r}: give the shown inequality and the set of k ({len(got)} pieces)")
    shown = re.fullmatch(r"\s*(.+?)\s*>\s*0\s*", got[0])
    if not shown:
        raise AssertionError(f"{got[0]!r} should be the strict inequality ... > 0")
    lhs = parse_answer(shown.group(1))
    lhs = lhs.subs({s: k for s in lhs.free_symbols if s.name == "k"})
    if simplify(lhs - SHOW_K_TARGET) != 0:
        raise AssertionError(f"{got[0]!r} is not the printed result")
    disc = discriminant(SHOW_K_QUAD, x)
    ratio = simplify(lhs / disc)
    if ratio.free_symbols or not ratio > 0:
        raise AssertionError(f"{lhs} > 0 is not the two-distinct-points condition {disc} > 0")
    same_set(f"${got[1]}$", solveset(disc > 0, k, S.Reals), "k")


CHECKS = {
    "check-repeated-root": set_check(9 * x**2 + 1 <= 6 * x),
    "check-no-divide": set_check(3 * x**2 > 4 * x),
    "ex-hence-square": check_hence_square,
    "ex-show-k": check_show_k,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    print(solveset(9 * x**2 + 1 <= 6 * x, x, S.Reals), solveset(3 * x**2 > 4 * x, x, S.Reals))
    print(solveset(HENCE_REL, x, S.Reals), discriminant(SHOW_K_QUAD, x), solveset(discriminant(SHOW_K_QUAD, x) > 0, k, S.Reals))
