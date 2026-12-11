"""SymPy assertions for 0606 lesson 2.3 (discriminant and real roots). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: three kinds of answer here have no declarative kind.
- The nature of the roots in words ("two equal roots"), with or without the discriminant's value. The truth is the
  sign of SymPy's discriminant of the question's own quadratic, collected from both sides of the equation. A
  published value of b^2 - 4ac must equal that discriminant, and the words must name the case its sign gives (and no
  other case).
- A "show that the roots are real and distinct for every k": the published b^2 - 4ac must be identical to the
  discriminant (in k) of the question's quadratic, written as a square plus a constant, with a minimum over the reals
  that is positive, and the conclusion must name two distinct real roots.
- Tangents: the line y = L(x) is substituted into the question's curve F(x, y) = 0 and collected to a quadratic in x.
  "Show that it is a tangent" needs b^2 - 4ac = 0 for that quadratic, the word tangent and the point of contact (its
  repeated root, checked to lie on the curve). "Find k" solves discriminant = 0 for k; each published
  "k = ... at (x, y)" must match one true pair, every pair must be there, listed in increasing k.
- A word statement about a line and a curve for every value of m: each known claim is decided from the sign of the
  collected quadratic's discriminant in m (never negative, zero where, identically zero).
"""
import re
import sys
from pathlib import Path

from sympy import Eq, Poly, Pow, S, discriminant, expand, factor, minimum, preorder_traversal, simplify, solve, solveset, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer, parse_point  # noqa: E402

x, y, k = symbols("x y k")

CASES = {1: "two distinct real roots", 0: "two equal roots", -1: "no real roots"}


def pieces(tex):
    found = re.findall(r"\$(.+?)\$", tex, re.S)
    return found


def as_k(expr):
    """The published expression with any symbol named k (or x) mapped to ours."""
    return expr.subs({s: (k if s.name == "k" else x) for s in expr.free_symbols if s.name in ("k", "x")})


def sign_of(value):
    value = simplify(value)
    return 1 if value > 0 else (-1 if value < 0 else 0)


def words_match(text, case):
    """The prose names exactly the case `case` (1, 0 or -1) and none of the others."""
    plain = re.sub(r"\$.+?\$", " ", text, flags=re.S).lower()
    plain = re.sub(r"\s+", " ", plain)
    named = [c for c, words in CASES.items() if words in plain]
    if case not in named:
        raise AssertionError(f"the roots are {CASES[case]}, not as stated in {text!r}")
    if len(named) != 1:
        raise AssertionError(f"{text!r} names more than one case")


def nature(lhs, rhs, with_value):
    """lhs = rhs is the question's equation in x. Collected to one side it must be a quadratic."""
    quadratic = Poly(expand(lhs - rhs), x)
    if quadratic.degree() != 2:
        raise RuntimeError(f"{lhs} = {rhs} is not a quadratic equation")
    value = discriminant(quadratic)
    case = sign_of(value)

    def check(text):
        if with_value:
            got = pieces(text)
            if not got:
                raise ValueError(f"{text!r} gives no value of b^2 - 4ac")
            sides = got[0].split("=")
            if len(sides) != 2 or not re.sub(r"\s", "", sides[0]) == "b^2-4ac":
                raise ValueError(f"{got[0]!r} should read b^2 - 4ac = value")
            if simplify(parse_answer(sides[1]) - value) != 0:
                raise AssertionError(f"b^2 - 4ac is {value}, not {sides[1]}")
        words_match(text, case)
    return check


def always_distinct(quadratic_in_x):
    """Show that quadratic_in_x = 0 (coefficients in k) has two distinct real roots for every real k."""
    value = expand(discriminant(Poly(quadratic_in_x, x)))
    low = minimum(value, k, S.Reals)
    if not low > 0:
        raise RuntimeError(f"b^2 - 4ac = {value} is not positive for every k")

    def check(text):
        got = pieces(text)
        if not got:
            raise ValueError(f"no maths in {text!r}")
        m = re.fullmatch(r"\s*b\^2\s*-\s*4ac\s*=(.+?)>\s*0\s*", got[0], re.S)
        if not m:
            raise ValueError(f"{got[0]!r} should read b^2 - 4ac = ... > 0")
        published = as_k(parse_answer(m.group(1)))
        if simplify(expand(published) - value) != 0:
            raise AssertionError(f"b^2 - 4ac is {value}, not {published}")
        squared = any(isinstance(node, Pow) and node.exp == 2 and node.base.has(k) for node in preorder_traversal(published))
        if not squared or m.group(1).count("k") != 1:
            raise AssertionError(f"{m.group(1)!r} is not written as a completed square")
        if "every" not in text:
            raise AssertionError("the conclusion must say it holds for every k")
        words_match(text, 1)
    return check


def contact(curve, line):
    """curve: F(x, y) with the curve F = 0; line: y in terms of x (and k). The equation in x after substituting."""
    collected = Poly(expand(curve.subs(y, line)), x)
    if collected.degree() != 2:
        raise RuntimeError("substitution does not give a quadratic")
    return collected


def touching_point(curve, line, collected):
    roots = solve(collected.as_expr(), x)
    if len(roots) != 1:
        raise RuntimeError(f"{collected} does not have a repeated root")
    point = (roots[0], line.subs(x, roots[0]))
    if simplify(curve.subs({x: point[0], y: point[1]})) != 0:
        raise RuntimeError("the contact point is not on the curve")
    return point


def same_point(tex, point, what):
    got = parse_point(tex)
    if len(got) != 2 or any(simplify(g - t) != 0 for g, t in zip(got, point)):
        raise AssertionError(f"{what} is {point}, not {tex}")


def show_tangent(curve, line):
    """A "show that the line is a tangent" with the point of contact: b^2 - 4ac = 0 must be true for the collected
    equation, the words must say tangent, and the point must be the repeated root on both graphs."""
    collected = contact(curve, line)
    value = discriminant(collected)
    if value != 0:
        raise RuntimeError(f"b^2 - 4ac = {value}, so the line is not a tangent")
    point = touching_point(curve, line, collected)

    def check(text):
        got = pieces(text)
        if len(got) != 2:
            raise ValueError(f"{text!r}: expected b^2 - 4ac = 0 and the point")
        sides = got[0].split("=")
        if len(sides) != 2 or re.sub(r"\s", "", sides[0]) != "b^2-4ac":
            raise ValueError(f"{got[0]!r} should read b^2 - 4ac = 0")
        if simplify(parse_answer(sides[1]) - value) != 0:
            raise AssertionError(f"b^2 - 4ac is {value}, not {sides[1]}")
        if "tangent" not in text:
            raise AssertionError("the conclusion must say the line is a tangent")
        same_point(got[1], point, "the point of contact")
    return check


def tangents(curve, line):
    """Values of k (in increasing order) that make the line a tangent, each with its point of contact."""
    collected = contact(curve, line)
    pairs = []
    for value in sorted(solve(discriminant(collected), k), key=float):
        fixed = Poly(collected.as_expr().subs(k, value), x)
        if fixed.degree() != 2:
            raise RuntimeError(f"k = {value} does not leave a quadratic")
        pairs.append((value, touching_point(curve, line.subs(k, value), fixed)))

    def check(text):
        found = re.findall(r"\$k\s*=\s*(.+?)\$\s*at\s*\$(.+?)\$", text, re.S)
        if not found:
            raise ValueError(f"{text!r} should read $k = ...$ at $(x, y)$")
        if len(found) != len(pairs):
            raise AssertionError(f"{len(pairs)} tangents expected, {len(found)} given")
        for (k_tex, point_tex), (value, point) in zip(found, pairs):
            if simplify(parse_answer(k_tex) - value) != 0:
                raise AssertionError(f"k = {value} expected (in increasing order), not {k_tex}")
            same_point(point_tex, point, f"for k = {value} the point of contact")
    return check


def meets_for_every_m(curve, line):
    """curve: y = curve(x); line: y = line(x, m). A word statement about the line and the curve over every real m must
    be true for the discriminant (in m) of the collected quadratic in x."""
    m = symbols("m")
    collected = Poly(expand(curve - line), x)
    if collected.degree() != 2 or collected.LC().has(m):
        raise RuntimeError("the collected equation is not a quadratic with a fixed x^2 coefficient")
    value = expand(discriminant(collected))
    negative = solveset(value < 0, m, S.Reals)
    tangents = solveset(Eq(value, 0), m, S.Reals)
    facts = {
        "meet for every m and touch for one value of m": negative.is_empty and tangents.is_FiniteSet and len(tangents) == 1,
        "cross at two points for every m and never touch": negative.is_empty and tangents.is_empty,
        "miss for some m and touch for two values of m": not negative.is_empty and tangents.is_FiniteSet and len(tangents) == 2,
        "touch for every m and never cross": value == 0,
    }

    def check(text):
        plain = text.replace("$", "")  # the options set m in maths: "every $m$"
        said = [claim for claim in facts if claim in plain]
        if len(said) != 1:
            raise ValueError(f"{text!r} is not one of the known statements")
        if not facts[said[0]]:
            raise AssertionError(f"false: b^2 - 4ac = {factor(value)}, so not {said[0]!r}")
    return check


CHECKS = {
    "ex-nature-rearrange": nature((3 * x - 2) * (x + 1), 7 * x - 5, with_value=True),
    "check-nature-sign": nature(7 + 3 * x, 2 * x**2, with_value=False),
    "ex-all-k": always_distinct(x**2 + k * x + k - 3),
    "ex-tangent-show": show_tangent(y - (x**2 - 2 * x + 3), 2 * x - 1),
    "ex-tangent-two-k": tangents(x * y - 4, k - x),
    "check-always-meets": meets_for_every_m(x**2 + 4 * x + 1, symbols("m") * x + 6 - symbols("m")),
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    print(discriminant(Poly(expand((3 * x - 2) * (x + 1) - (7 * x - 5)), x)))
    print(discriminant(Poly(2 * x**2 - 3 * x - 7, x)))
    print(expand(discriminant(Poly(x**2 + k * x + k - 3, x))))
