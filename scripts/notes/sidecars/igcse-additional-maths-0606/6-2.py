"""SymPy assertions for 0606 lesson 6.2 (laws of logarithms and change of base). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text (an example's `answer`, or every option of a
multiple-choice check). Each entry must raise AssertionError for a wrong answer.

Why a sidecar:
- "Write as a single logarithm" answers: the value must equal the question's expression AND be one log with nothing
  outside it, in the base the question names. The `exact` kind would accept the question typed back. The truth for
  the log's argument is base**(the question's expression), simplified with positive symbols.
- A formula with no logs (y in terms of x): the truth solves the question's log relation for y.
- A "show that ... hence solve" answer: the published identity must be the one the question asked, it must hold, and
  the hence-solution is solved from the question's equation.
"""
import re
import sys
from pathlib import Path

from sympy import E, Eq, Rational, Symbol, log, simplify, solve, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer  # noqa: E402

x, y, z = symbols("x y z", positive=True)
POSITIVE = {"x": x, "y": y, "z": z}


def positive(expr):
    """Swap the parser's plain symbols for the positive ones of the same name."""
    return expr.subs({s: POSITIVE.get(s.name, Symbol(s.name, positive=True)) for s in expr.free_symbols})


def after_last_equals(text):
    body = text.strip().strip("$")
    return body.rsplit("=", 1)[-1]


def single_log(text, expression, base):
    """The published right-hand side is ONE log to `base` whose value equals `expression` (x, y, z > 0)."""
    rhs = after_last_equals(text)
    if len(re.findall(r"\\lg|\\ln|\\log", rhs)) != 1:
        raise AssertionError(f"{rhs!r} is not a single logarithm")
    value = parse_answer(rhs)
    if value.func != log:
        raise AssertionError(f"{rhs!r} has something outside its logarithm ({value})")
    argument = positive(value.args[0])
    published_base = value.args[1] if len(value.args) > 1 else E
    if published_base != base:
        raise AssertionError(f"{rhs!r} is to base {published_base}, not {base}")
    target = simplify(base ** expression)
    if simplify(argument - target) != 0:
        raise AssertionError(f"the argument should be {target}, not {argument}")


def formula_for_y(text):
    """Published 'y = ...'; truth: solve lg y = 2 - 3 lg x for y."""
    truths = solve(Eq(log(y, 10), 2 - 3 * log(x, 10)), y)
    if len(truths) != 1:
        raise RuntimeError(f"expected one formula for y, got {truths}")
    if not re.match(r"\s*\$?\s*y\s*=", text):
        raise AssertionError(f"{text!r} does not give y")
    published = positive(parse_answer(text))
    if published.has(log) or simplify(published - truths[0]) != 0:
        raise AssertionError(f"y = {truths[0]}, not {published}")


def show_then_solve(text):
    """Published '$<lhs> = <target>, \\; x = <value>$'. The lhs is the question's, the target is the question's
    printed result, the identity holds for x > 0, and the value solves log_8 x + log_64 x = 2."""
    lhs_q = log(x, 8) + log(x, 64)
    target_q = Rational(1, 2) * log(x, 2)
    body = text.strip().strip("$")
    if "\\;" not in body:
        raise AssertionError(f"{text!r} does not give both parts")
    shown, solved = body.split("\\;", 1)
    shown = shown.strip().rstrip(",")
    if shown.count("=") != 1:
        raise AssertionError(f"part (a) {shown!r} is not one identity")
    left, right = (positive(parse_answer(side)) for side in shown.split("="))
    if simplify(left - lhs_q) != 0:
        raise AssertionError(f"part (a) starts from {left}, not the question's {lhs_q}")
    if simplify(right - target_q) != 0:
        raise AssertionError(f"part (a) ends at {right}, not the printed {target_q}")
    if simplify(lhs_q - target_q) != 0:
        raise AssertionError("the identity asked for does not hold")
    truths = solve(Eq(lhs_q, 2), x)
    if len(truths) != 1:
        raise RuntimeError(f"expected one solution, got {truths}")
    if not re.match(r"\s*x\s*=", solved):
        raise AssertionError(f"part (b) {solved!r} does not give x")
    value = parse_answer(solved)
    if simplify(value - truths[0]) != 0:
        raise AssertionError(f"part (b): x = {truths[0]}, not {value}")


CHECKS = {
    "ex-single-lg": lambda text: single_log(text, Rational(1, 2) * log(y, 10) - 2 * log(z, 10) - 1, 10),
    "check-single-ln": lambda text: single_log(text, 2 - 3 * log(x) + log(5), E),
    "ex-log-to-formula": formula_for_y,
    "ex-show-hence": show_then_solve,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    print(simplify(10 ** (Rational(1, 2) * log(y, 10) - 2 * log(z, 10) - 1)), simplify(E ** (2 - 3 * log(x) + log(5))))
    print(solve(Eq(log(y, 10), 2 - 3 * log(x, 10)), y), solve(Eq(log(x, 8) + log(x, 64), 2), x))
