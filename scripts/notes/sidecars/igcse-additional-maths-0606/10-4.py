"""SymPy assertions for 0606 lesson 10.4 (trigonometric identities). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer` (must pass) and, for
any check listed here, each option (the key passes, distractors raise AssertionError).

Why a sidecar: the answers are named trig values from a given ratio and quadrant, an expression that must be written
in one function only, an identity to show, and "y in terms of x" after eliminating theta. No declarative kind checks
the form (only cos), the identity asked for, or a relation between two parametric definitions.

How the truths are built (no final answer is typed in):
  * given ratio + quadrant: theta is built from the given ratio (atan of the reciprocal, moved into the stated
    quadrant), then cosec and cos are evaluated at it;
  * one-function form: the published expression must contain no sin, and must equal the question's expression
    (proved symbolically);
  * show that: the published statement's two sides must be the question's two sides, and their difference must
    prove to zero;
  * eliminating theta: x and y are written through c = cos(theta) or s = sin(theta) (s > 0 on the stated domain), and
    the published y(x) must equal the question's y after substitution, proved symbolically.
"""
import random
import re
import sys
from pathlib import Path

from sympy import N, Rational, Symbol, atan, cos, cot, csc, pi, sin, sqrt, symbols, tan

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer, proves_zero  # noqa: E402

DEG = pi / 180
theta = Symbol("theta")
x, y = symbols("x y")


def norm(text):
    return re.sub(r"\\left|\\right|\\[,;:!]|\s+|[{}]", "", text)


def parts_of(tex):
    body = tex.strip()
    if not (body.startswith("$") and body.endswith("$")):
        raise AssertionError(f"{tex!r}: write the answer as one $...$ statement")
    return [part.strip() for part in re.split(r"(?:,|;)\s*\\;", body.strip("$"))]


def same_parts(tex, expected):
    """expected: [(lhs TeX, truth)] in the question's order; each part is `quantity = value`."""
    parts = parts_of(tex)
    if len(parts) != len(expected):
        raise AssertionError(f"{tex!r} gives {len(parts)} part(s), {len(expected)} expected")
    for part, (lhs, truth) in zip(parts, expected):
        if part.count("=") != 1:
            raise AssertionError(f"{part!r}: write each part as `quantity = value`")
        left, right = part.split("=")
        if norm(left) != norm(lhs):
            raise AssertionError(f"{part!r}: expected the value of {lhs}")
        if not proves_zero(parse_answer(right) - truth):
            raise AssertionError(f"{part!r}: {right} is not {truth}")


def rhs_of_y(tex):
    body = tex.strip().strip("$")
    if body.count("=") != 1 or norm(body.split("=")[0]) != "y":
        raise AssertionError(f"{tex!r}: write the answer as y = ...")
    expr = parse_answer(body)
    if expr.free_symbols - {x}:
        raise AssertionError(f"{tex!r}: y must be in terms of x only")
    return expr


def smoke(diff, var, lo, hi):
    """Numerical smoke check of a proved identity at random points of (lo, hi)."""
    rng = random.Random(104)
    for _ in range(10):
        point = Rational(rng.randint(1, 10**6 - 1), 10**6) * (hi - lo) + lo
        value = N(diff.subs(var, point), 40)
        if abs(value) > 1e-25:
            raise AssertionError(f"not equal at {var} = {point}")


# ------------------------------------------------------------------------------------------------ examples and checks

def ex_cot_to_cosec_cos(tex):
    """cot(theta) = -sqrt(5)/2, 270 < theta < 360 degrees: theta = 360 degrees + atan(1 / cot), a fourth-quadrant angle."""
    given = -sqrt(5) / 2
    angle = 2 * pi + atan(1 / given)
    if not (N(270 * DEG) < N(angle) < N(360 * DEG)):
        raise RuntimeError("the angle is not in the stated quadrant")
    if not proves_zero(cot(angle) - given):
        raise RuntimeError("the angle does not have the given cotangent")
    same_parts(tex, [(r"\operatorname{cosec}\theta", 1 / sin(angle)), (r"\cos\theta", cos(angle))])


def ex_sin2_in_cos(tex):
    """5 sin^2 x + 4 cos x - 2 written in the form a cos^2 x + b cos x + c."""
    original = 5 * sin(x) ** 2 + 4 * cos(x) - 2
    published = parse_answer(tex)
    if published.has(sin) or published.has(tan):
        raise AssertionError(f"{tex!r} is not in terms of cos x only")
    c = Symbol("c")
    poly = published.subs(cos(x), c)
    if poly.has(x) or not poly.is_polynomial(c) or poly.as_poly(c).degree() != 2:
        raise AssertionError(f"{tex!r} is not of the form a cos^2 x + b cos x + c")
    if not proves_zero(published - original):
        raise AssertionError(f"{tex!r} is not equal to {original}")
    smoke(published - original, x, -3, 3)


def ex_show_tan2_sin2(tex):
    """Show that tan^2 theta - sin^2 theta = tan^2 theta sin^2 theta: the published sides are the asked sides, and the
    identity holds."""
    body = tex.strip().strip("$")
    if body.count("=") != 1:
        raise AssertionError(f"{tex!r}: publish the identity as LHS = RHS")
    left, right = (parse_answer(side) for side in body.split("="))
    asked_left = tan(theta) ** 2 - sin(theta) ** 2
    asked_right = tan(theta) ** 2 * sin(theta) ** 2
    if (left - asked_left).expand() != 0 or (right - asked_right).expand() != 0:
        raise AssertionError(f"{tex!r} is not the identity the question asks for")
    if not proves_zero(left - right):
        raise AssertionError(f"{tex!r} is not an identity")
    smoke(left - right, theta, Rational(1, 10), Rational(3, 2))


def ex_eliminate_cos_tan(tex):
    """x = 1 + 2 cos(theta), y = tan^2(theta). With c = cos(theta): x = 1 + 2c and y = (1 - c^2)/c^2."""
    c = Symbol("c", nonzero=True)
    published = rhs_of_y(tex)
    target = (1 - c**2) / c**2
    if not proves_zero(published.subs(x, 1 + 2 * c) - target):
        raise AssertionError(f"{tex!r} does not give y = tan^2 theta when x = 1 + 2 cos theta")
    smoke(published.subs(x, 1 + 2 * cos(theta)) - tan(theta) ** 2, theta, Rational(1, 10), Rational(3, 2))


def check_eliminate_cot_cosec(tex):
    """x = 3 cot(theta), y = 2 cosec(theta), 0 < theta < 90 degrees. With s = sin(theta), 0 < s < 1:
    x = 3 sqrt(1 - s^2)/s and y = 2/s."""
    s = Symbol("s", positive=True)
    published = rhs_of_y(tex)
    on_domain = published.subs(x, 3 * sqrt(1 - s**2) / s) - 2 / s
    if not proves_zero(on_domain):
        raise AssertionError(f"{tex!r} does not give y = 2 cosec theta when x = 3 cot theta, 0 < theta < 90 degrees")
    smoke(published.subs(x, 3 * cot(theta)) - 2 * csc(theta), theta, Rational(1, 20), Rational(3, 2))


CHECKS = {
    "ex-cot-to-cosec-cos": ex_cot_to_cosec_cos,
    "ex-sin2-in-cos": ex_sin2_in_cos,
    "ex-show-tan2-sin2": ex_show_tan2_sin2,
    "ex-eliminate-cos-tan": ex_eliminate_cos_tan,
    "check-eliminate-cot-cosec": check_eliminate_cot_cosec,
}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    samples = {
        "ex-cot-to-cosec-cos": r"$\operatorname{cosec}\theta = -\frac{3}{2}, \; \cos\theta = \frac{\sqrt{5}}{3}$",
        "ex-sin2-in-cos": r"$-5\cos^2 x + 4\cos x + 3$",
        "ex-show-tan2-sin2": r"$\tan^2\theta - \sin^2\theta = \tan^2\theta\sin^2\theta$",
        "ex-eliminate-cos-tan": r"$y = \frac{4}{(x - 1)^2} - 1$",
        "check-eliminate-cot-cosec": r"$y = \frac{2}{3}\sqrt{x^2 + 9}$",
    }
    for key, text in samples.items():
        verify(key, text)
        print("ok", key)
