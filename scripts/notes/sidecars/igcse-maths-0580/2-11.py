"""SymPy assertions for 0580 lesson 2.11 (sketching curves). Not shipped to the browser.

The two bracket-form sketch examples ask for three things at once: the roots, the y-intercept and the line of symmetry.
Their ANSWER lines name all three, such as `Roots $x = -2$ and $x = 4$, y-intercept $(0, 8)$, line of symmetry
$x = 1$`, and no single verify kind reads that. `sketch_features` splits the answer at the three labels and checks each
part against the truth worked out here from the question's own equation:

- roots: every `x = a` after "Roots" (as a set) must be exactly the solutions of y = 0;
- y-intercept: the point after "y-intercept" must be (0, y(0));
- line of symmetry: the equation after "line of symmetry" must be x = (mean of the roots), up to a non-zero factor.

A missing label, a missing or extra root, or a wrong value raises AssertionError; unreadable maths raises ValueError.
Everything else in the lesson uses its declarative `verify` block.
"""
import re
import sys
from pathlib import Path

from sympy import Eq, Rational, Symbol, simplify, solve

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_equation, parse_point  # noqa: E402

x = Symbol("x")
LABELS = ("roots", "y-intercept", "line of symmetry")
LABEL = re.compile(r"(?i)\b(roots|y-intercept|line of symmetry)\b")
MATHS = re.compile(r"\$([^$]+)\$")


def _parts(tex):
    pieces = LABEL.split(tex)
    found = {}
    for label, body in zip(pieces[1::2], pieces[2::2]):
        key = label.lower()
        if key in found:
            raise AssertionError(f"{tex!r} names the {key} twice")
        found[key] = MATHS.findall(body)
    missing = [label for label in LABELS if label not in found]
    if missing:
        raise AssertionError(f"{tex!r} does not give the {', '.join(missing)}")
    return found


def _x_value(maths, tex):
    expr = parse_equation(maths)  # lhs - rhs
    expr = expr.subs({s: Symbol(s.name) for s in expr.free_symbols})
    if expr.free_symbols != {x} or simplify(expr.diff(x)) == 0:
        raise AssertionError(f"{maths!r} in {tex!r} is not an equation x = a")
    roots = solve(Eq(expr, 0), x)
    if len(roots) != 1:
        raise AssertionError(f"{maths!r} in {tex!r} is not a single vertical line x = a")
    return roots[0]


def sketch_features(tex, curve):
    parts = _parts(tex)
    true_roots = set(solve(Eq(curve, 0), x))
    published_roots = [_x_value(m, tex) for m in parts["roots"]]
    if len(published_roots) != len(set(published_roots)) or set(published_roots) != true_roots:
        raise AssertionError(f"roots {published_roots} in {tex!r}, expected {sorted(true_roots)}")
    if len(parts["y-intercept"]) != 1:
        raise AssertionError(f"{tex!r} needs one y-intercept point")
    point = parse_point(parts["y-intercept"][0])
    if len(point) != 2 or simplify(point[0]) != 0 or simplify(point[1] - curve.subs(x, 0)) != 0:
        raise AssertionError(f"y-intercept {point} in {tex!r}, expected (0, {curve.subs(x, 0)})")
    if len(parts["line of symmetry"]) != 1:
        raise AssertionError(f"{tex!r} needs one line of symmetry")
    axis = _x_value(parts["line of symmetry"][0], tex)
    want = sum(true_roots, Rational(0)) / len(true_roots)
    if simplify(axis - want) != 0:
        raise AssertionError(f"line of symmetry x = {axis} in {tex!r}, expected x = {want}")


CHECKS = {
    "ex-quad-u": lambda tex: sketch_features(tex, (x - 1) * (x - 5)),
    "ex-quad-n": lambda tex: sketch_features(tex, (4 - x) * (x + 2)),
}
NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)
