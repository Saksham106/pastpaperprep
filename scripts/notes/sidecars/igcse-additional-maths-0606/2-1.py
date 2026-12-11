"""SymPy assertions for 0606 lesson 2.1 (quadratic maximum and minimum values). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError). A numeric check gets verify(id, value, tolerance=...)
and must declare its required precision in NUMERIC.

Why a sidecar: these examples have several parts (a completed-square form, then the maximum or minimum value and the
x where it occurs, or a point; a "show that" area formula, then the greatest area). No single verify kind reads all
the parts, so each answer is split into its $...$ pieces and every piece is checked.

How the truths are built (no final answer is typed in): from the question's own quadratic, the x of the turning
point is the root of its derivative, the value is the quadratic at that x, and its nature (maximum or minimum) is the
sign of the second derivative. A completed-square piece must be identical to the question's quadratic AND be written
in completed-square form: x appears exactly once, inside a squared bracket.
"""
import re
import sys
from pathlib import Path

from sympy import Pow, diff, expand, preorder_traversal, simplify, solve, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_same_equation, parse_answer, parse_point, split_unit  # noqa: E402

x = symbols("x")


# ------------------------------------------------------------------------------------------------ truth machinery

def turning(f):
    """(x of the turning point, value there, 'maximum' or 'minimum'), from f' = 0 and the sign of f''."""
    roots = solve(diff(f, x), x)
    if len(roots) != 1:
        raise RuntimeError(f"{f} should have exactly one stationary point")
    x0 = roots[0]
    second = diff(f, x, 2)
    if second == 0:
        raise RuntimeError(f"{f} is not a quadratic")
    return x0, simplify(f.subs(x, x0)), ("minimum" if second > 0 else "maximum")


# ------------------------------------------------------------------------------------------------ reading answers

def pieces(tex):
    found = re.findall(r"\$(.+?)\$", tex, re.S)
    if not found:
        raise ValueError(f"no maths in {tex!r}")
    return found


def words(tex):
    return re.sub(r"\$(.+?)\$", " ", tex, flags=re.S).lower()


SYNONYMS = {"maximum": ("maximum", "greatest"), "minimum": ("minimum", "least")}


def check_nature(tex, nature):
    """The words outside the maths name the right kind of turning point (maximum/greatest or minimum/least), and only
    that kind."""
    other = "maximum" if nature == "minimum" else "minimum"
    text = words(tex)
    if not any(word in text for word in SYNONYMS[nature]):
        raise AssertionError(f"{tex!r} should say {nature}")
    if any(word in text for word in SYNONYMS[other]):
        raise AssertionError(f"{tex!r} says {other}; the turning point is a {nature}")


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


def check_value(piece, truth, name=None):
    """A bare value, or `name = value`."""
    if name is not None and not re.match(rf"\s*{name}\s*=", piece):
        raise AssertionError(f"{piece!r} should give {name} = ...")
    if simplify(parse_answer(piece) - truth) != 0:
        raise AssertionError(f"{piece!r} is not {truth}")


def form_value_x(f):
    """'<f> = <completed square>', '<value>', 'x = <x>' and the right word (maximum/minimum)."""
    x0, value, nature = turning(f)

    def check(tex):
        got = pieces(tex)
        if len(got) != 3:
            raise ValueError(f"{tex!r}: give the form, the value and x = ... ({len(got)} pieces)")
        check_completed_square(got[0], f)
        check_value(got[1], value)
        check_value(got[2], x0, "x")
        check_nature(tex, nature)
    return check


def form_point(f, target_tex):
    """A 'show that' then 'hence the coordinates': the form must be the one the question gives (target_tex, which is
    itself checked against f here), and the point must be the turning point."""
    x0, value, nature = turning(f)
    target = parse_answer(target_tex)
    if simplify(expand(target) - f) != 0:
        raise RuntimeError("the question's target form is not identical to its quadratic")

    def check(tex):
        got = pieces(tex)
        if len(got) != 2:
            raise ValueError(f"{tex!r}: give the shown form and the point ({len(got)} pieces)")
        check_completed_square(got[0], f)
        if simplify(parse_answer(got[0]) - target) != 0:
            raise AssertionError(f"{got[0]!r} does not end at the form the question gives")
        point = parse_point(got[1])
        if len(point) != 2 or simplify(point[0] - x0) != 0 or simplify(point[1] - value) != 0:
            raise AssertionError(f"{got[1]!r} is not ({x0}, {value})")
        check_nature(tex, nature)
    return check


def value_x(f):
    """'<value>', 'x = <x>' and the right word."""
    x0, value, nature = turning(f)

    def check(tex):
        got = pieces(tex)
        if len(got) != 2:
            raise ValueError(f"{tex!r}: give the value and x = ... ({len(got)} pieces)")
        check_value(got[0], value)
        check_value(got[1], x0, "x")
        check_nature(tex, nature)
    return check


# ------------------------------------------------------------------------------------------------ the questions

def pen_area():
    """60 m of fence on three sides of a rectangle against a wall; the two sides at right angles to the wall are x m.
    The side parallel to the wall is 60 - 2x, so A = x(60 - 2x)."""
    return x * (60 - 2 * x)


def check_pen(tex):
    """(a) A = 60x - 2x^2 (the shown formula); (b) the greatest area in m^2 and the x where it occurs."""
    got = pieces(tex)
    if len(got) != 3:
        raise ValueError(f"{tex!r}: give A = ..., the area and x = ... ({len(got)} pieces)")
    f = pen_area()
    a_sym = symbols("A")
    check_same_equation(got[0], a_sym - f)
    if not re.match(r"\s*A\s*=", got[0]):
        raise AssertionError(f"{got[0]!r} should be A = ...")
    x0, value, nature = turning(expand(f))
    if nature != "maximum":
        raise RuntimeError("the pen area should have a maximum")
    number, unit = split_unit(got[1])
    if unit is None or unit.replace(" ", "") not in ("m2", "m^2", "m^{2}", "m²"):
        raise AssertionError(f"{got[1]!r}: an area needs m^2 (unit read as {unit!r})")
    check_value(number, value)
    check_value(got[2], x0, "x")
    check_nature(tex, nature)


CHECKS = {
    "ex-cs-even": form_value_x(x**2 + 14 * x + 52),
    "ex-cs-show-that": form_point(2 * x**2 + 10 * x + 7, r"2\left(x + \frac{5}{2}\right)^2 - \frac{11}{2}"),
    "ex-cs-negative-a": form_value_x(4 + 20 * x - 5 * x**2),
    "ex-diff-max": value_x(1 + 5 * x - 3 * x**2),
    "ex-pen-area": check_pen,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    for f in (x**2 + 14 * x + 52, 2 * x**2 + 10 * x + 7, 4 + 20 * x - 5 * x**2, 1 + 5 * x - 3 * x**2, expand(pen_area())):
        print(f, turning(f))
