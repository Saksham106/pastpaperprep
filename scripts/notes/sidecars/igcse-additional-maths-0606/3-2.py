"""SymPy assertions for 0606 lesson 3.2 (factorising polynomials). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text (an example's `answer`). Every other example
and check in the lesson uses a declarative verify block; two examples need this sidecar.

Why a sidecar:
- ex-division-remainder publishes an identity `poly = (divisor)(quotient) + R`; the question asks for the quotient and
  the remainder separately, so both are read and compared with polynomial division (sympy.div), not just the identity.
- ex-no-further publishes a factorisation and the discriminant of its quadratic factor (a "show that"); no declarative
  kind reads both parts.
- check-modulus-graph offers "\\pm k(...)(...)(...)" options (both cubics whose modulus has the given graph); no declarative
  kind reads a \\pm pair of expressions.
"""
import re
import sys
from pathlib import Path

from sympy import Abs, Mul, Poly, Rational, discriminant, div, expand, simplify, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer  # noqa: E402

x = symbols("x")


def parse(tex):
    """parse_answer, evaluated, with its x replaced by this module's x."""
    value = parse_answer(tex)
    value = value.doit() if hasattr(value, "doit") else value
    return expand(value.subs({s: x for s in value.free_symbols if s.name == "x"}))


def clean(tex):
    tex = tex.strip().strip("$").replace("\\left", "").replace("\\right", "").replace("\\mathrm{p}", "p")
    return tex.replace("\\tfrac", "\\frac").replace("\\dfrac", "\\frac").replace("\\ ", " ").strip()


def top_brackets(text):
    """The top-level (...) groups of `text`, in order, and what is left after the last one."""
    groups, depth, start, end = [], 0, None, 0
    for i, ch in enumerate(text):
        if ch == "(":
            if depth == 0:
                start = i
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth == 0:
                groups.append(text[start + 1:i])
                end = i + 1
    return groups, text[end:]


# ------------------------------------------------------------------------------------------------ quotient and remainder

def division_form(tex, poly, divisor):
    """`poly = (divisor)(q) + R`: the two sides are identical, the first bracket is the divisor, the second is the
    quotient from polynomial division and the trailing number is the remainder."""
    q_true, r_true = div(poly, divisor, x)
    lhs, sep, rhs = clean(tex).partition("=")
    if not sep:
        raise ValueError(f"{tex!r}: write poly = (divisor)(quotient) + remainder")
    if simplify(parse(lhs) - poly) != 0:
        raise AssertionError(f"left side {lhs!r} is not the question's polynomial {poly}")
    groups, tail = top_brackets(rhs)
    if len(groups) != 2:
        raise ValueError(f"{rhs!r}: expected (divisor)(quotient) then the remainder")
    d, q = parse(groups[0]), parse(groups[1])
    r = parse(tail) if tail.strip() else 0
    if expand(d - divisor) != 0:
        raise AssertionError(f"divisor written as {d}, expected {divisor}")
    if expand(q - q_true) != 0:
        raise AssertionError(f"quotient {q} is not {q_true}")
    if simplify(r - r_true) != 0:
        raise AssertionError(f"remainder {r} is not {r_true}")
    if expand(d * q + r - poly) != 0:
        raise AssertionError("the published identity does not hold")


# ------------------------------------------------------------------------------------------------ linear x quadratic, no further factors

def linear_quadratic_no_real(tex, poly, linear):
    """(a) poly = (linear)(quadratic) with the quadratic from polynomial division; (b) the published discriminant of the
    quadratic factor equals the computed one and is stated negative."""
    first, sep, second = clean(tex).partition(";")
    if not sep:
        raise ValueError(f"{tex!r}: give both parts, separated by ;")
    quad, r = div(poly, linear, x)
    if r != 0:
        raise RuntimeError("the given linear expression is not a factor; fix the question")
    lhs, _, rhs = first.partition("=")
    groups, tail = top_brackets(rhs)
    if len(groups) != 2 or tail.strip():
        raise ValueError(f"{rhs!r}: expected (linear)(quadratic)")
    lin, q = parse(groups[0]), parse(groups[1])
    if simplify(lin / linear).free_symbols or simplify(q / quad).free_symbols:
        raise AssertionError(f"factors {lin}, {q} are not {linear}, {quad} (up to constants)")
    if expand(lin * q - poly) != 0:
        raise AssertionError(f"({lin})({q}) is not {poly}")
    if Poly(q, x).degree() != 2:
        raise AssertionError("second factor is not quadratic")
    match = re.fullmatch(r"\s*b\^2\s*-\s*4ac\s*=\s*(.+?)\s*<\s*0\s*", second)
    if not match:
        raise ValueError(f"{second!r}: write b^2 - 4ac = value < 0")
    value = parse(match.group(1))
    truth = discriminant(q, x)
    if simplify(value - truth) != 0 or not truth < 0:
        raise AssertionError(f"discriminant published {value}, computed {truth}")


# ------------------------------------------------------------------------------------------------ cubic from a graph of |f(x)|

def plus_minus_cubic(tex, roots, y_intercept):
    """`\\pm k(...)(...)(...)`: both cubics with these roots and |f(0)| = y_intercept, and nothing else."""
    text = clean(tex)
    if not text.startswith("\\pm"):
        raise AssertionError(f"{tex!r}: a graph of |f(x)| needs both signs, written \\pm")
    expr = parse(text[len("\\pm"):])
    groups, _ = top_brackets(text)
    if len(groups) != 3 or any(not Poly(parse(g), x).is_linear or any(not c.is_integer for c in Poly(parse(g), x).all_coeffs()) for g in groups):
        raise AssertionError(f"{tex!r}: write three linear brackets with whole-number coefficients")
    shape = Mul(*[x - r for r in roots])
    k = Abs(y_intercept / shape.subs(x, 0))
    if expand(expr - k * shape) != 0 and expand(expr + k * shape) != 0:
        raise AssertionError(f"{expr} is not \\pm {k * shape}")


CHECKS = {
    "ex-division-remainder": lambda tex: division_form(tex, 3 * x**3 - 5 * x + 4, x + 2),
    "ex-no-further": lambda tex: linear_quadratic_no_real(tex, 2 * x**3 + x**2 + 3 * x + 9, 2 * x + 3),
    "check-modulus-graph": lambda tex: plus_minus_cubic(tex, [-1, Rational(5, 2), 6], 60),
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    print(div(3 * x**3 - 5 * x + 4, x + 2, x))
    print(div(2 * x**3 + x**2 + 3 * x + 9, 2 * x + 3, x), discriminant(x**2 - x + 3, x))
