"""SymPy assertions for IB Maths AI lesson 5.4 (tangents and normals). Not shipped to the browser.

Why a sidecar: ex-tangent-headlights publishes two parts in one answer line, "(a) <tangent equation>; (b) yes/no".
The `equation` kind reads a single equation and cannot skip the word answer to (b). Here the tangent is rebuilt from
the question's own curve and point, part (a) must be that line (up to a non-zero factor), and part (b) must say "yes"
exactly when the barn lies on the tangent ahead of the car (x larger than the car's), else "no". Only the ids in
CHECKS come here; every other block uses its own `verify` block.
"""
import re
import sys
from pathlib import Path

from sympy import Eq, Rational, Symbol, diff

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_same_equation  # noqa: E402

x, y = Symbol("x"), Symbol("y")
R = Rational

# ex-tangent-headlights: road y = 0.05x^3 - 0.6x^2 + 2x, car at x = 2 moving with x increasing, barn B(7, 3).
ROAD = R(5, 100) * x**3 - R(6, 10) * x**2 + 2 * x
CAR_X = 2
BARN = (7, 3)
GRADIENT = diff(ROAD, x).subs(x, CAR_X)
TANGENT = Eq(y - ROAD.subs(x, CAR_X), GRADIENT * (x - CAR_X))
ON_TANGENT = (TANGENT.lhs - TANGENT.rhs).subs({x: BARN[0], y: BARN[1]}) == 0
SHINES = ON_TANGENT and BARN[0] > CAR_X


def tangent_and_verdict(tex):
    """`(a) $<equation>$; (b) Yes, ...`: part (a) is the tangent, part (b) starts with the right yes/no."""
    match = re.fullmatch(r"\s*\(a\)\s*(.*?);\s*\(b\)\s*(.*)", tex, re.S)
    if not match:
        raise ValueError(f"{tex!r}: expected '(a) <equation>; (b) yes/no ...'")
    check_same_equation(match.group(1), TANGENT.lhs - TANGENT.rhs)
    verdict = match.group(2).strip().lower()
    want = "yes" if SHINES else "no"
    if not re.match(rf"{want}\b", verdict):
        raise AssertionError(f"part (b) should start with {want!r}, got {match.group(2)!r}")


CHECKS = {
    "ex-tangent-headlights": tangent_and_verdict,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)
