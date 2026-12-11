"""SymPy assertions for 0606 lesson 10.6 (proving trigonometric relationships). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer` (must pass) and, for
each check listed here, every option (the key passes, distractors raise AssertionError).

Why a sidecar: the examples are "show that" identities (the published answer is the identity itself), one with a
"hence solve" part whose answer is a degree list; one check is a square root whose sign depends on the stated
quadrant; one check and one example are degree lists (the example on a doubled angle). No declarative kind checks that a published identity is the one asked, nor a
quadrant-dependent expression, nor a degree list with rejected values.

How the truths are built (no final answer is typed in):
  * show that: the published statement's two sides must be the question's two sides (structurally, after parsing),
    and their difference must prove to zero (mathparse.proves_zero), with a 40-digit numerical smoke check;
  * square root on a quadrant: the published expression must equal sqrt(sec^2 x - 1) at many points strictly inside
    90 < x < 180 degrees (both sides analytic there), and must not be a different expression;
  * hence solve: the original equation f = 0 is written as c * P(g(x)); that rewrite is PROVED, P's real roots give
    the candidate angles in the domain, and each candidate is substituted into the ORIGINAL f: kept only if f is
    exactly 0 there, and a rejected candidate must be a point where f is undefined (never a non-zero value, which
    would mean the rewrite was wrong).
"""
import random
import re
import sys
from pathlib import Path

from sympy import (
    N, Rational, acos, asin, atan, cos, cot, csc, nan, oo, pi, sec, simplify, sin, solve, sqrt, symbols, sympify, tan, zoo,
)

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_rounded, parse_answer, proves_zero  # noqa: E402

x, u = symbols("x u", real=True)
X = symbols("x")
DEG = pi / 180


def smoke(diff, lo, hi, seed=106):
    """Numerical smoke check of a proved identity at random points of (lo, hi) radians."""
    rng = random.Random(seed)
    for _ in range(12):
        point = Rational(rng.randint(1, 10**6 - 1), 10**6) * (hi - lo) + lo
        value = N(diff.subs(X, point), 40)
        if value.is_finite and abs(value) > 1e-25:
            raise AssertionError(f"not equal at x = {point}")


# ------------------------------------------------------------------------------------------------ show that

def same_form(published, asked):
    """Structurally the asked expression (re-evaluated from its printed form, so unevaluated parses compare fairly);
    an equivalent but different expression is not accepted."""
    return (sympify(str(published)) - asked).expand() == 0


def show_identity(tex, asked_left, asked_right):
    """The published text is `LHS = RHS` with the asked sides, and LHS - RHS proves to zero."""
    body = tex.strip().strip("$")
    if body.count("=") != 1:
        raise AssertionError(f"{tex!r}: publish the identity as LHS = RHS")
    left, right = (parse_answer(side) for side in body.split("="))
    if not (same_form(left, asked_left) and same_form(right, asked_right)):
        raise AssertionError(f"{tex!r} is not the identity the question asks for")
    if not proves_zero(left - right):
        raise AssertionError(f"{tex!r} is not an identity")
    smoke(left - right, Rational(1, 10), Rational(3, 2))


E1 = ((1 + cot(X)) / csc(X) + (1 - tan(X)) / sec(X), 2 * cos(X))
E2 = (tan(X) + cos(X) / (1 + sin(X)), sec(X))
E3 = ((tan(X) - sin(X)) / sin(X) ** 3, sec(X) / (1 + cos(X)))
E4 = ((sec(X) - 1) / tan(X), tan(X) / (sec(X) + 1))
E6 = ((cot(X) - tan(X)) / (cot(X) + tan(X)), 1 - 2 * sin(X) ** 2)


# ------------------------------------------------------------------------------------------------ hence solve

def angles_for(g, value, lo, hi):
    """Every angle theta in [lo - 7, hi + 7] (radians, exact) with g(theta) = value."""
    if g is tan:
        bases, period = [atan(value)], pi
    elif g is sin:
        bases, period = [asin(value), pi - asin(value)], 2 * pi
    else:
        bases, period = [acos(value), -acos(value)], 2 * pi
    found = []
    for base in bases:
        for k in range(-10, 11):
            theta = base + k * period
            if N(lo) - 7 <= N(theta) <= N(hi) + 7 and all(simplify(theta - t) != 0 for t in found):
                found.append(theta)
    return found


def solve_degrees(f, g, poly, c, lo, hi, open_ends):
    """Every x in degrees in the interval with f(x) = 0, where f = c * poly(g(x)) wherever f is defined."""
    fr = f.subs(X, x)
    product = c.subs(X, x) * poly.subs(u, g(x))
    if not proves_zero(fr - product):
        raise RuntimeError(f"could not prove {f} == c * P(g(x))")
    kept, rejected = [], []
    for root in solve(poly, u):
        if not root.is_real or (g is not tan and abs(N(root)) > 1):
            continue
        for theta in angles_for(g, root, lo * DEG, hi * DEG):
            value = simplify(theta / DEG)
            inside = (lo < value < hi) if open_ends else (lo <= value <= hi)
            if not bool(inside):
                continue
            at = simplify(fr.subs(x, theta))
            if at == 0:
                kept.append(value)
            elif at in (zoo, nan, oo, -oo) or at.has(zoo) or at.has(nan):
                rejected.append(value)
            else:
                raise RuntimeError(f"{value} degrees gives f = {at}: the rewrite is wrong")
    return sorted(kept, key=lambda v: float(N(v))), rejected


def e6_solutions():
    """(cot x - tan x)/(cot x + tan x) = sin x, 0 <= x <= 360 degrees. By the identity, f = -(2 sin^2 x + sin x - 1)."""
    f = E6[0] - sin(X)
    kept, rejected = solve_degrees(f, sin, 2 * u**2 + u - 1, -1 + 0 * X, 0, 360, open_ends=False)
    if not rejected:
        raise RuntimeError("expected a rejected candidate (270 degrees)")
    return kept


def c5_solutions():
    """tan x + cos x/(1 + sin x) = 2 cos x, 0 < x < 360 degrees. By E2 the left side is sec x, so
    f = sec x - 2cos x = (1 - 2cos^2 x)/cos x."""
    f = E2[0] - 2 * cos(X)
    kept, _ = solve_degrees(f, cos, 1 - 2 * u**2, 1 / cos(X), 0, 360, open_ends=True)
    return kept


def double_angle_solutions():
    """tan 2t + cos 2t/(1 + sin 2t) = -3, 0 <= t <= 360 degrees. With phi = 2t (0 <= phi <= 720 degrees), E2 gives
    f(phi) = sec phi + 3 = (1 + 3cos phi)/cos phi; solve in phi over the doubled range, then halve each angle."""
    f = E2[0] + 3
    kept, _ = solve_degrees(f, cos, 1 + 3 * u, 1 / cos(X), 0, 720, open_ends=False)
    if len(kept) != 4:
        raise RuntimeError(f"expected four angles in the doubled range, got {kept}")
    return [k / 2 for k in kept]


PIECE = re.compile(r"\s*(\\theta|[A-Za-z])\s*(=|\\approx)\s*(.+?)\s*\Z", re.S)
DEGREE = re.compile(r"\^\s*\{?\s*\\circ\s*\}?\s*\Z")


def same_degree_list(tex, truth, name="x"):
    """Published `x = a^{\\circ} \\text{ or } x = b^{\\circ}`: same count, increasing order, each value exact."""
    body = tex.strip().strip("$")
    parts = re.split(r"\\text\{\s*or\s*\}", body)
    if len(parts) != len(truth):
        raise AssertionError(f"{tex!r} gives {len(parts)} value(s), {len(truth)} expected")
    sizes = []
    for part, want in zip(parts, truth):
        match = PIECE.match(part)
        if not match:
            raise AssertionError(f"cannot read {part!r}: write each value as `x = ...`")
        got_name, relation, rhs = match.groups()
        if got_name.lstrip("\\") != name:
            raise AssertionError(f"{part!r}: the unknown is {name}")
        if not DEGREE.search(rhs):
            raise AssertionError(f"{rhs!r}: a degree answer needs °")
        number = DEGREE.sub("", rhs).strip()
        value = parse_answer(number)
        if relation == "=":
            if simplify(value - want) != 0:
                raise AssertionError(f"{rhs!r} is not exactly {want}")
        else:
            check_rounded(f"\\approx {number}", want, sf=None, dp=1)
        sizes.append(float(N(value)))
    if sizes != sorted(sizes):
        raise AssertionError(f"{tex!r}: list the solutions in increasing order")


def ex_show_then_solve(tex):
    first, _, second = tex.strip().strip("$").partition(";")
    if not second:
        raise AssertionError(f"{tex!r}: give both parts, separated by ;")
    show_identity(first, *E6)
    same_degree_list(second, e6_solutions())


# ------------------------------------------------------------------------------------------------ square root

def check_root_quadrant(tex):
    """sqrt(sec^2 x - 1) for 90 < x < 180 degrees: equal to the published expression at 24 interior points."""
    published = parse_answer(tex)
    if published.free_symbols - {X}:
        raise AssertionError(f"{tex!r} must be in terms of x only")
    target = sqrt(sec(X) ** 2 - 1)
    rng = random.Random(1061)
    for _ in range(24):
        point = (90 + Rational(rng.randint(1, 10**6 - 1), 10**6) * 90) * DEG
        diff = N((published - target).subs(X, point), 40)
        if not diff.is_finite or abs(diff) > 1e-25:
            raise AssertionError(f"{tex!r} differs from sqrt(sec^2 x - 1) at x = {N(point / DEG, 8)} degrees")


CHECKS = {
    "ex-two-quotients": lambda tex: show_identity(tex, *E1),
    "ex-tan-plus-fraction": lambda tex: show_identity(tex, *E2),
    "ex-difference-over-cube": lambda tex: show_identity(tex, *E3),
    "ex-sec-conjugate": lambda tex: show_identity(tex, *E4),
    "ex-show-then-solve": ex_show_then_solve,
    "check-root-quadrant": check_root_quadrant,
    "check-hence-sec": lambda tex: same_degree_list(tex, c5_solutions()),
    "ex-hence-double-angle": lambda tex: same_degree_list(tex, double_angle_solutions(), name="theta"),
}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    print("E6 (b)", e6_solutions())
    print("C5", c5_solutions())
    print("double angle", double_angle_solutions())
    samples = {
        "ex-two-quotients": r"$\frac{1 + \cot x}{\operatorname{cosec} x} + \frac{1 - \tan x}{\sec x} = 2\cos x$",
        "ex-tan-plus-fraction": r"$\tan x + \frac{\cos x}{1 + \sin x} = \sec x$",
        "ex-difference-over-cube": r"$\frac{\tan x - \sin x}{\sin^3 x} = \frac{\sec x}{1 + \cos x}$",
        "ex-sec-conjugate": r"$\frac{\sec x - 1}{\tan x} = \frac{\tan x}{\sec x + 1}$",
        "ex-show-then-solve": r"$\frac{\cot x - \tan x}{\cot x + \tan x} = 1 - 2\sin^2 x; x = 30^{\circ} \text{ or } x = 150^{\circ}$",
        "check-root-quadrant": r"$-\tan x$",
        "check-hence-sec": r"$x = 45^{\circ} \text{ or } x = 135^{\circ} \text{ or } x = 225^{\circ} \text{ or } x = 315^{\circ}$",
        "ex-hence-double-angle": r"$\theta \approx 54.7^{\circ} \text{ or } \theta \approx 125.3^{\circ} \text{ or } \theta \approx 234.7^{\circ} \text{ or } \theta \approx 305.3^{\circ}$",
    }
    for key, text in samples.items():
        verify(key, text)
        print("ok", key)
    for key, text in [
        ("check-root-quadrant", r"$\tan x$"), ("check-root-quadrant", r"$\sec x - 1$"),
        ("check-root-quadrant", r"$1 - \sec x$"), ("check-hence-sec", r"$x = 45^{\circ} \text{ or } x = 315^{\circ}$"),
        ("check-hence-sec", r"$x = 60^{\circ} \text{ or } x = 120^{\circ} \text{ or } x = 240^{\circ} \text{ or } x = 300^{\circ}$"),
        ("ex-show-then-solve", r"$\frac{\cot x - \tan x}{\cot x + \tan x} = 1 - 2\sin^2 x; x = 30^{\circ} \text{ or } x = 150^{\circ} \text{ or } x = 270^{\circ}$"),
        ("ex-tan-plus-fraction", r"$\tan x + \frac{\cos x}{1 + \sin x} = \operatorname{cosec} x$"),
        ("ex-hence-double-angle", r"$\theta \approx 109.5^{\circ} \text{ or } \theta \approx 250.5^{\circ}$"),
        ("ex-hence-double-angle", r"$\theta \approx 54.7^{\circ} \text{ or } \theta \approx 125.3^{\circ}$"),
    ]:
        try:
            verify(key, text)
        except AssertionError as exc:
            print("rejected", key, "-", str(exc)[:80])
        else:
            raise SystemExit(f"accepted a wrong answer for {key}: {text}")
