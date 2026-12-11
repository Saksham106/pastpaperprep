"""SymPy assertions for 0606 lesson 3.1 (remainder and factor theorems). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text (an example's `answer`). Every other example
and check in the lesson uses a declarative verify block; only the two "show that" examples need this sidecar.

Why a sidecar: a factor-theorem "show that" publishes a substitution and a conclusion
(`p(5/2) = 0, so 2x - 5 is a factor`), and a two-part question publishes a derived relation plus the values of a and
b. No declarative kind reads either.

Truths are computed from the question's data by polynomial division (sympy.rem), not by substituting, so the
remainder theorem itself is not assumed.
"""
import re
import sys
from pathlib import Path

from sympy import Eq, Rational, rem, simplify, solve, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_assignments, check_same_equation, parse_answer  # noqa: E402

x, a, b = symbols("x a b")

MATH = re.compile(r"\$([^$]+)\$")


def clean(tex):
    tex = tex.replace("\\left", "").replace("\\right", "").replace("\\mathrm{p}", "p")
    return tex.replace("\\tfrac", "\\frac").replace("\\dfrac", "\\frac").strip()


# ------------------------------------------------------------------------------------------------ show that x - k is a factor

def show_factor(tex, poly, divisor):
    """The published text substitutes the root of `divisor`, states p(root) = 0 and concludes that `divisor` is a factor.
    Truth: the remainder on dividing `poly` by `divisor` (polynomial division) is 0."""
    if rem(poly, divisor, x) != 0:
        raise RuntimeError("the question's divisor is not a factor; fix the question")
    pieces = MATH.findall(tex)
    if len(pieces) < 2:
        raise ValueError(f"{tex!r}: state p(...) = 0 and name the factor, each in $...$")
    match = re.fullmatch(r"\s*p\s*\((.+)\)\s*=\s*(.+?)\s*", clean(pieces[0]))
    if not match:
        raise ValueError(f"{pieces[0]!r}: write the substitution as p(value) = 0")
    point, value = parse_answer(match.group(1)), parse_answer(match.group(2))
    root = solve(Eq(divisor, 0), x)[0]
    if simplify(point - root) != 0:
        raise AssertionError(f"substituted {point}, but the root of {divisor} = 0 is {root}")
    if simplify(value - poly.subs(x, point)) != 0 or value != 0:
        raise AssertionError(f"p({point}) is {poly.subs(x, point)}, not {value}")
    named = parse_answer(pieces[1])
    ratio = simplify(named / divisor)
    if ratio.free_symbols or ratio == 0:
        raise AssertionError(f"the conclusion names {named}, not {divisor}")
    if "is a factor" not in tex:
        raise AssertionError(f"{tex!r}: conclude that the divisor is a factor")


# ------------------------------------------------------------------------------------------------ equal remainders, then a factor

P6 = 3 * x**3 + a * x**2 + b * x - 4


def equal_remainders(tex):
    """(a) Same remainder on division by x - 1 and by x + 3: the published relation must be the target the question gives
    (2a - b = 21) and must follow from the data (rem(P, x - 1) = rem(P, x + 3)). (b) With 3x - 1 a factor too: a and b."""
    first, sep, second = tex.strip().strip("$").partition(";")
    if not sep:
        raise ValueError(f"{tex!r}: give both parts, separated by ;")
    derived = rem(P6, x - 1, x) - rem(P6, x + 3, x)
    target_in_question = 2 * a - b - 21
    check_same_equation(first, derived)
    check_same_equation(first, target_in_question)
    values = solve([Eq(rem(P6, x - 1, x), rem(P6, x + 3, x)), Eq(rem(P6, 3 * x - 1, x), 0)], [a, b], dict=True)
    if len(values) != 1:
        raise RuntimeError("expected one solution for a and b")
    check_assignments(second, values[0])


CHECKS = {
    "ex-show-factor": lambda tex: show_factor(tex, 2 * x**3 - 3 * x**2 - 11 * x + 15, 2 * x - 5),
    "ex-equal-remainders": equal_remainders,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    print(rem(2 * x**3 - 3 * x**2 - 11 * x + 15, 2 * x - 5, x), Rational(5, 2))
    print(solve([Eq(rem(P6, x - 1, x), rem(P6, x + 3, x)), Eq(rem(P6, 3 * x - 1, x), 0)], [a, b], dict=True))
