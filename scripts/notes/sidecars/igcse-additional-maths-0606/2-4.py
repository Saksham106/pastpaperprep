"""SymPy assertions for 0606 lesson 2.4 (solving quadratic equations). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: two examples have two parts and no single verify kind reads both.
- ex-cts-hence: (a) a completed-square form of the question's quadratic, (b) every root of the equation.
- ex-context-show: (a) a "show that" whose answer is the printed equation, (b) the one root a width allows.

How the truths are built (no final answer is typed in): the completed-square piece must expand to the question's
quadratic and use x once, inside a squared bracket; the roots come from solveset on the question's own equation;
the "show that" target is derived from the area statement x(x + 2*sqrt(3)) = 6, and the published equation must be
that equation AND the one the question prints; the width is the positive root of the derived equation.
"""
import re
import sys
from pathlib import Path

from sympy import Eq, Interval, Pow, S, expand, oo, preorder_traversal, simplify, solveset, sqrt, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_same_equation, parse_answer, parse_equation, parse_list  # noqa: E402

x = symbols("x")


def pieces(tex):
    found = re.findall(r"\$(.+?)\$", tex, re.S)
    if not found:
        raise ValueError(f"no maths in {tex!r}")
    return found


def check_completed_square(piece, f):
    """`lhs = a(x + p)^2 + q`: the left side (if any) is f, the right side equals f and uses x once, squared."""
    sides = piece.split("=")
    if len(sides) > 2:
        raise ValueError(f"{piece!r} has more than one =")
    rhs_tex = sides[-1]
    if len(sides) == 2 and simplify(parse_answer(sides[0]) - f) != 0:
        raise AssertionError(f"{sides[0]!r} is not the quadratic in the question")
    rhs = parse_answer(rhs_tex)
    if simplify(expand(rhs) - f) != 0:
        raise AssertionError(f"{rhs_tex!r} is not identical to {f}")
    squared = any(isinstance(node, Pow) and node.exp == 2 and node.base.has(x) for node in preorder_traversal(rhs))
    if rhs_tex.count("x") != 1 or not squared:
        raise AssertionError(f"{rhs_tex!r} is not in completed-square form")


def check_roots(piece, truth):
    """`x = ...` listing every root (\\pm allowed), each matched to exactly one true root."""
    if not re.match(r"\s*x\s*=", piece):
        raise AssertionError(f"{piece!r} should give x = ...")
    try:
        published = parse_list(piece)
    except ValueError as error:
        if "single answer" not in str(error):
            raise
        published = [parse_answer(re.sub(r"^\s*x\s*=", "", piece))]
    truth = list(truth)
    if len(published) != len(truth):
        raise AssertionError(f"{piece!r} gives {len(published)} value(s), {len(truth)} expected")
    remaining = list(truth)
    for value in published:
        match = next((i for i, want in enumerate(remaining) if simplify(value - want) == 0), None)
        if match is None:
            raise AssertionError(f"{value} in {piece!r} is not a root")
        remaining.pop(match)


# ------------------------------------------------------------------------------------------------ the questions

CTS_F = 3 * x**2 + 12 * x + 7


def check_cts_hence(tex):
    got = pieces(tex)
    if len(got) != 2:
        raise ValueError(f"{tex!r}: give the completed square and the roots ({len(got)} pieces)")
    check_completed_square(got[0], CTS_F)
    check_roots(got[1], solveset(Eq(CTS_F, 0), x, S.Reals))


def context_equation():
    """Width x, length x + 2*sqrt(3), area 6: x(x + 2*sqrt(3)) - 6 = 0, expanded."""
    return expand(x * (x + 2 * sqrt(3)) - 6)


CONTEXT_PRINTED = r"x^2 + 2\sqrt{3}x - 6 = 0"


def check_context(tex):
    got = pieces(tex)
    if len(got) != 2:
        raise ValueError(f"{tex!r}: give the shown equation and x = ... ({len(got)} pieces)")
    derived = context_equation()
    check_same_equation(CONTEXT_PRINTED, derived)  # the question prints the right equation
    check_same_equation(got[0], derived)
    if simplify(parse_equation(got[0]) - parse_equation(CONTEXT_PRINTED)) != 0:
        raise AssertionError(f"{got[0]!r} does not end at the equation the question prints")
    widths = list(solveset(derived, x, Interval.open(0, oo)))
    if len(widths) != 1:
        raise RuntimeError(f"expected one positive width, got {widths}")
    check_roots(got[1], widths)


CHECKS = {
    "ex-cts-hence": check_cts_hence,
    "ex-context-show": check_context,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    print(solveset(Eq(CTS_F, 0), x, S.Reals), context_equation(), solveset(context_equation(), x, Interval.open(0, oo)))
