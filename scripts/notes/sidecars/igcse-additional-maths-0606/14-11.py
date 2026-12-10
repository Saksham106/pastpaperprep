"""SymPy assertions for 0606 lesson 14.11 (integrating powers and reciprocal functions). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text (an example's `answer`). Each entry must raise
AssertionError for a wrong answer.

Why a sidecar: ex-show-split-hence is a two-part "show that ... hence find" answer. No declarative kind reads both
parts. This entry checks
  (a) the published identity: its left side is the question's fraction, its right side is the question's split form,
      and the two are proved equal (so the "show that" is true and is the one asked);
  (b) the published antiderivative: its derivative is proved equal to the integrand (mathparse.check_antiderivative),
      it ends with + c, the log terms are one single logarithm, and it has the asked form px + ln f(x) + c.
"""
import re
import sys
from pathlib import Path

from sympy import Symbol, log, simplify, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_antiderivative, parse_answer, proves_zero  # noqa: E402

x = symbols("x", real=True)


def as_x(expr):
    """The parsed expression with any symbol named x replaced by the real x used here."""
    return expr.subs({s: x for s in expr.free_symbols if s.name == "x"})


def ex_show_split_hence(text):
    """(6x^2 + 11x + 5) / (x(3x + 1)) = 2 + 5/x - 6/(3x + 1); hence its integral for x > 0."""
    fraction = (6 * x**2 + 11 * x + 5) / (x * (3 * x + 1))
    split = 2 + 5 / x - 6 / (3 * x + 1)
    if not proves_zero(fraction - split):
        raise RuntimeError("the question's identity is false")
    pieces = re.findall(r"\$([^$]+)\$", text)
    if len(pieces) != 2:
        raise AssertionError("the answer must give (a) the identity and (b) the integral, each in its own $...$")
    sides = pieces[0].split("=")
    if len(sides) != 2:
        raise AssertionError("part (a) must be one identity, left = right")
    left, right = (as_x(parse_answer(side)) for side in sides)
    if not proves_zero(left - fraction):
        raise AssertionError(f"part (a)'s left side is not the question's fraction: {sides[0]}")
    if not proves_zero(right - split):
        raise AssertionError(f"part (a)'s right side is not the question's split form: {sides[1]}")
    integral = pieces[1]
    if not re.search(r"\+\s*c\s*$", integral):
        raise AssertionError("an indefinite integral must end with + c")
    rhs = integral.split("=")[-1]
    check_antiderivative(rhs, fraction)
    if rhs.count("\\ln") != 1:
        raise AssertionError("the log terms must be combined into a single logarithm")
    expr = as_x(parse_answer(re.sub(r"\+\s*c\s*$", "", rhs)))
    logs = [term for term in expr.as_ordered_terms() if term.has(log)]
    rest = simplify(expr - sum(logs))
    if len(logs) != 1 or simplify(rest - 2 * x) != 0:
        raise AssertionError(f"the answer is not in the form px + ln f(x) + c: {rhs}")


CHECKS = {
    "ex-show-split-hence": ex_show_split_hence,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)
