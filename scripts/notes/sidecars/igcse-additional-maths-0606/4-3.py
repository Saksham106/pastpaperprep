"""SymPy assertions for 0606 lesson 4.3 (equations using substitution). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: ex-show-exp is a "show that" plus "hence solve". Its answer is `<quadratic in u> = 0; <solutions>`,
and no declarative kind reads both parts. Part (a) must be the target quadratic, and the target is derived here from
the question's own equation; part (b) must be the full solution list, computed from the original equation.
"""
import re
import sys
from pathlib import Path

from sympy import Eq, S, exp, expand, simplify, solveset, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_same_equation, parse_answer  # noqa: E402

x, u = symbols("x u")


def show_exp_target():
    """3e^x + 2e^(-x) = 7 with u = e^x, multiplied by u (never zero): 3u^2 + 2 - 7u. Derived from the equation by
    substituting e^x = u and asserting the product is a polynomial in u alone."""
    lhs_minus_rhs = 3 * exp(x) + 2 * exp(-x) - 7
    derived = expand((lhs_minus_rhs * exp(x)).subs(exp(x), u).subs(exp(-x), 1 / u))
    derived = expand(simplify(derived))
    if derived.has(x):
        raise RuntimeError(f"substitution left x behind: {derived}")
    if simplify(derived - (3 * u**2 - 7 * u + 2)) != 0:
        raise RuntimeError(f"the question's quadratic is not the stated target: {derived}")
    return derived


def show_exp_solutions():
    """Every real x with 3e^x + 2e^(-x) = 7, from the original equation."""
    found = solveset(Eq(3 * exp(x) + 2 * exp(-x), 7), x, S.Reals)
    return sorted(found, key=lambda v: float(v.evalf()))


PIECE = re.compile(r"\s*x\s*=\s*(.+?)\s*\Z", re.S)


def check_show_exp(tex):
    first, _, second = tex.strip().strip("$").partition(";")
    if not second:
        raise ValueError(f"{tex!r}: give both parts, separated by ;")
    if "x" in first.replace("\\text", ""):
        raise AssertionError(f"{first!r} is not a quadratic in u alone")
    check_same_equation(first, show_exp_target())
    pieces = re.split(r"\\text\{\s*or\s*\}", second)
    truth = show_exp_solutions()
    if len(pieces) != len(truth):
        raise AssertionError(f"{second!r} gives {len(pieces)} value(s), {len(truth)} expected")
    values = []
    for piece, want in zip(pieces, truth):
        match = PIECE.match(piece)
        if not match:
            raise ValueError(f"cannot read {piece!r}: write each value as x = ...")
        value = parse_answer(match.group(1))
        if simplify(value - want) != 0:
            raise AssertionError(f"{piece!r} is not {want}")
        values.append(float(value.evalf()))
    if values != sorted(values):
        raise AssertionError(f"{second!r}: list the solutions in increasing order")


CHECKS = {
    "ex-show-exp": check_show_exp,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    print(show_exp_target(), show_exp_solutions())
