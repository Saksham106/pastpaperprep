"""SymPy assertions for 0606 lesson 8.1 (equations of circles). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: several answers have two parts (a centre and a radius; an equation and the points where the circle
meets an axis; a "show that" radius plus the centre), and one answer needs the centre found from two conditions. No
single verify kind reads those, so each answer is split into its $...$ pieces and every piece is checked.

How the truths are built (no final answer is typed in):
  - centre and radius come from the question's own equation: expand lhs - rhs, divide by the x^2 coefficient, check
    it is a circle (equal x^2 and y^2 coefficients, no xy term, g^2 + f^2 - c > 0), then centre (-g, -f) and
    radius sqrt(g^2 + f^2 - c);
  - axis points come from solving the circle's equation with y = 0 (or x = 0);
  - a centre on a given line is the h that makes the two distances from the centre equal.
"""
import re
import sys
from pathlib import Path

from sympy import Poly, expand, simplify, solve, sqrt, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_same_equation, parse_answer, parse_point  # noqa: E402

x, y, h = symbols("x y h")


# ------------------------------------------------------------------------------------------------ truth machinery

def circle_of(expr):
    """(centre, radius) of the circle expr = 0, after checking it is a circle."""
    poly = Poly(expand(expr), x, y)
    a = poly.coeff_monomial(x**2)
    if a == 0 or poly.coeff_monomial(y**2) != a or poly.coeff_monomial(x * y) != 0 or poly.total_degree() != 2:
        raise RuntimeError(f"{expr} = 0 is not a circle equation")
    poly = Poly(expand(expr / a), x, y)
    g, f, c = poly.coeff_monomial(x) / 2, poly.coeff_monomial(y) / 2, poly.coeff_monomial(1)
    r2 = g**2 + f**2 - c
    if not r2 > 0:
        raise RuntimeError(f"{expr} = 0 has g^2 + f^2 - c <= 0, so it is not a circle")
    return (-g, -f), sqrt(r2)


def ex_read_centre():
    """(x + 6)^2 + (y - 1)^2 = 28."""
    return circle_of((x + 6) ** 2 + (y - 1) ** 2 - 28)


def ex_complete_square():
    """x^2 + y^2 + 8x - 6y - 11 = 0."""
    return circle_of(x**2 + y**2 + 8 * x - 6 * y - 11)


def ex_show_radius():
    """2x^2 + 2y^2 - 6x + 10y - 1 = 0; the question says the radius is 3."""
    return circle_of(2 * x**2 + 2 * y**2 - 6 * x + 10 * y - 1)


def ex_touches_axis():
    """Centre (-5, 2), touching the y-axis: the radius is the distance from the centre to x = 0. Returns the circle
    expression and the points where it meets the x-axis (y = 0)."""
    a, b = -5, 2
    r = abs(a - 0)
    circle = (x - a) ** 2 + (y - b) ** 2 - r**2
    points = [(value, 0) for value in solve(circle.subs(y, 0), x)]
    return circle, points


def ex_centre_on_line():
    """Through A(-1, 5) and B(5, 1), centre (h, h + 2) on y = x + 2: AC^2 = BC^2 fixes h."""
    ax, ay, bx, by = -1, 5, 5, 1
    roots = solve((h - ax) ** 2 + (h + 2 - ay) ** 2 - (h - bx) ** 2 - (h + 2 - by) ** 2, h)
    if len(roots) != 1:
        raise RuntimeError(f"expected one centre, got {roots}")
    cx, cy = roots[0], roots[0] + 2
    r2 = (ax - cx) ** 2 + (ay - cy) ** 2
    if simplify((bx - cx) ** 2 + (by - cy) ** 2 - r2) != 0:
        raise RuntimeError("B is not on the circle")
    return (x - cx) ** 2 + (y - cy) ** 2 - r2


# ------------------------------------------------------------------------------------------------ reading answers

def pieces(tex):
    found = re.findall(r"\$(.+?)\$", tex, re.S)
    if not found:
        raise ValueError(f"no maths in {tex!r}")
    return found


def words(tex):
    return re.sub(r"\$(.+?)\$", " ", tex, flags=re.S).lower()


def same_point(piece, want):
    got = parse_point(piece)
    if len(got) != 2 or any(simplify(g - w) != 0 for g, w in zip(got, want)):
        raise AssertionError(f"{piece!r} is not the point {want}")


def same_value(piece, want):
    got = parse_answer(piece)
    if simplify(got - want) != 0:
        raise AssertionError(f"{piece!r} is not {want}")


def check_centre_radius(tex, truth, given_radius=None):
    """`Centre $(a, b)$, radius $r$`: the words name both, the centre is the true centre, the radius the true one
    (and, for a show-that, the radius the question gave)."""
    text = words(tex)
    if "centre" not in text or "radius" not in text:
        raise AssertionError(f"{tex!r} must name the centre and the radius")
    maths = pieces(tex)
    if len(maths) != 2:
        raise AssertionError(f"{tex!r} needs exactly two maths pieces: the centre, then the radius")
    centre, radius = truth
    same_point(maths[0], centre)
    same_value(maths[1], radius)
    if given_radius is not None and simplify(radius - given_radius) != 0:
        raise RuntimeError(f"the question's radius {given_radius} is not the true radius {radius}")


def check_equation_and_points(tex, truth):
    """`$equation$; $(p, 0)$ and $(q, 0)$`: the equation is the circle, and the points are exactly the true points
    (left to right)."""
    circle, points = truth
    maths = pieces(tex)
    if len(maths) != 1 + len(points):
        raise AssertionError(f"{tex!r} needs the equation and {len(points)} points")
    check_same_equation(maths[0], circle)
    want = sorted(points, key=lambda p: float(p[0]))
    for piece, point in zip(maths[1:], want):
        same_point(piece, point)


def check_equation(tex, truth):
    maths = pieces(tex)
    if len(maths) != 1:
        raise AssertionError(f"{tex!r} must be one equation")
    check_same_equation(maths[0], truth)


# ------------------------------------------------------------------------------------------------ the checks

CHECKS = {
    "ex-read-centre": lambda tex: check_centre_radius(tex, ex_read_centre()),
    "ex-complete-square": lambda tex: check_centre_radius(tex, ex_complete_square()),
    "ex-show-radius": lambda tex: check_centre_radius(tex, ex_show_radius(), given_radius=3),
    "ex-touches-axis": lambda tex: check_equation_and_points(tex, ex_touches_axis()),
    "ex-centre-on-line": lambda tex: check_equation(tex, ex_centre_on_line()),
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if callable(fn) and name.startswith("ex_") and fn.__code__.co_argcount == 0:
            print(name, fn())
