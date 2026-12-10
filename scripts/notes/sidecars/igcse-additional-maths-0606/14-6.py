"""SymPy assertions for 0606 lesson 14.6 (stationary points). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text. Every other example and check is covered by
its declarative `verify` block; this sidecar covers the sketch example, whose answer names the maximum point, the
minimum point and every axis crossing, and the show-that example, whose answer gives the integers A, B, C of a given
derivative form and both stationary points. No single verify kind reads either.

Truths are computed from the curve: stationary points from f'(x) = 0, their nature from the sign of f'' there, and the
axis crossings from f(x) = 0 and x = 0.
"""
import re
import sys
from pathlib import Path

from sympy import Poly, S, diff, expand, simplify, solve, sqrt, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_assignments, parse_point  # noqa: E402

x = symbols("x")


def same_point(published, truth, what):
    point = parse_point(published)
    if len(point) != 2 or any(simplify(p - t) != 0 for p, t in zip(point, truth)):
        raise AssertionError(f"{what} is {truth}, not {published}")


def stationary(f, nature):
    """(x, y) of the one stationary point of f with the given nature, from f' = 0 and the sign of f''."""
    found = []
    for root in solve(diff(f, x), x):
        if not root.is_real:
            continue
        second = diff(f, x, 2).subs(x, root)
        if second == 0:
            raise RuntimeError(f"f'' = 0 at x = {root}: not a maximum or minimum")
        if (second < 0) == (nature == "maximum"):
            found.append((root, simplify(f.subs(x, root))))
    if len(found) != 1:
        raise RuntimeError(f"{f} has {len(found)} {nature} points")
    return found[0]


def sketch(f):
    def check(tex):
        for nature in ("maximum", "minimum"):
            m = re.search(rf"{nature} point \$(.+?)\$", tex)
            if not m:
                raise ValueError(f"{tex!r} does not give the {nature} point")
            same_point(m.group(1), stationary(f, nature), f"the {nature} point")
        m = re.search(r"axes at (.+)\Z", tex, re.S)
        if not m:
            raise ValueError(f"{tex!r} does not give the axis crossings")
        published = re.findall(r"\$(.+?)\$", m.group(1))
        roots = sorted({r for r in solve(f, x) if r.is_real}, key=float)
        crossings = sorted(set([(r, S(0)) for r in roots] + [(S(0), f.subs(x, 0))]), key=lambda p: (float(p[0]), float(p[1])))
        if len(published) != len(crossings):
            raise AssertionError(f"the axis crossings are {crossings}, not {published}")
        for piece, point in zip(published, crossings):
            same_point(piece, point, "an axis crossing")
        if len(re.findall(r"\$", tex)) != 2 * (2 + len(crossings)):
            raise ValueError(f"{tex!r}: unexpected extra maths")
    return check


def form_and_points(f, denominator):
    """(a) A, B, C with f'(x) = (Ax^2 + Bx + C) / denominator; (b) every stationary point (x, y) of f, in order of x."""
    numerator = expand(simplify(diff(f, x) * denominator))
    a, b, c = Poly(numerator, x).all_coeffs()
    roots = sorted({r for r in solve(numerator, x) if r.is_real and r > 0}, key=float)
    points = [(r, simplify(f.subs(x, r))) for r in roots]

    def check(tex):
        pieces = re.findall(r"\$(.+?)\$", tex)
        if len(pieces) != 1 + len(points):
            raise ValueError(f"{tex!r}: expected A, B, C then {len(points)} points")
        check_assignments(pieces[0], {"A": a, "B": b, "C": c})
        if "stationary points" not in tex:
            raise ValueError(f"{tex!r} does not name the stationary points")
        for piece, point in zip(pieces[1:], points):
            same_point(piece, point, "a stationary point")
    return check


CHECKS = {
    "ex-sketch-cubic": sketch(x**3 - 2 * x**2 - 15 * x),
    "ex-show-form-root": form_and_points((x - 5) ** 2 * sqrt(x), 2 * sqrt(x)),
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    f = x**3 - 2 * x**2 - 15 * x
    print(stationary(f, "maximum"), stationary(f, "minimum"), solve(f, x))
