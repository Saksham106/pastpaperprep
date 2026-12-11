"""SymPy assertions for 0606 lesson 4.1 (modulus equations). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer` (must pass).

Why a sidecar: ex-show-squared is a two-part answer, "show that the equation becomes a quadratic" plus "hence solve".
No declarative kind reads both parts, so this file checks
  (a) the published quadratic equals (3x + 1)^2 - (2(x - 2))^2 = 0 up to a non-zero constant factor, built from the
      question's two sides, and
  (b) the published solution list equals solveset(|3x + 1| = 2|x - 2|) over the reals, computed from the ORIGINAL
      modulus equation (not from the quadratic), with the values in increasing order.
"""
import re
import sys
from pathlib import Path

from sympy import Abs, Eq, N, S, Symbol, expand, simplify, solveset, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_same_equation, parse_answer  # noqa: E402

x = symbols("x", real=True)

LEFT = 3 * x + 1
RIGHT_FACTOR, RIGHT_INSIDE = 2, x - 2


def show_squared_target():
    """Both sides are non-negative, so squaring gives an equivalent equation: LEFT^2 - (2 * inside)^2 = 0."""
    return expand(LEFT**2 - (RIGHT_FACTOR * RIGHT_INSIDE) ** 2)


def show_squared_solutions():
    found = solveset(Eq(Abs(LEFT), RIGHT_FACTOR * Abs(RIGHT_INSIDE)), x, S.Reals)
    return sorted(found, key=lambda v: float(N(v)))


def same_list(tex, truth):
    body = tex.strip().strip("$").strip()
    body = re.sub(r"^\\[;,:!]\s*", "", body).strip()
    parts = re.split(r"\\text\{\s*or\s*\}", body)
    values = []
    for part in parts:
        match = re.fullmatch(r"\s*x\s*=\s*(.+?)\s*", part, re.S)
        if not match:
            raise AssertionError(f"cannot read {part!r}: write each value as `x = ...`")
        values.append(parse_answer(match.group(1)))
    if len(values) != len(truth):
        raise AssertionError(f"{tex!r} gives {len(values)} value(s), {len(truth)} expected")
    for got, want in zip(values, truth):
        if simplify(got - want) != 0:
            raise AssertionError(f"{got} is not {want} (values must be in increasing order)")


def check_show_squared(tex):
    first, _, second = tex.strip().strip("$").partition(";")
    if not second:
        raise ValueError(f"{tex!r}: give both parts, separated by ;")
    # check_same_equation compares against plain (non-real) symbols, so hand it the target in a plain x
    check_same_equation(first, show_squared_target().subs(x, Symbol("x")))
    same_list(second, show_squared_solutions())


CHECKS = {
    "ex-show-squared": check_show_squared,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    print(show_squared_target(), show_squared_solutions())
    check_show_squared("$5x^2 + 22x - 15 = 0; \\; x = -5 \\text{ or } x = \\frac{3}{5}$")
    for bad in ["$5x^2 + 22x + 15 = 0; \\; x = -5 \\text{ or } x = \\frac{3}{5}$",
                "$5x^2 + 22x - 15 = 0; \\; x = 5 \\text{ or } x = -\\frac{3}{5}$",
                "$5x^2 + 22x - 15 = 0; \\; x = -5$"]:
        try:
            check_show_squared(bad)
            print("WRONGLY PASSED", bad)
        except AssertionError as error:
            print("rejected:", error)
