"""SymPy assertions for 0606 lesson 10.5 (trigonometric equations). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError). A numeric check gets verify(id, value, tolerance=...)
and must declare its required precision in NUMERIC.

Why a sidecar: the answers are solution lists over a domain, in degrees (with °, 1 d.p.) or radians (exact or 3 s.f.),
often mixing exact and rounded values. No declarative kind reads rounded degree lists or mixed lists.

How the truths are built (no final answer is typed in). Each equation f(x) = 0 is written as
    f == c * prod P(g(a x + b))
with g one of sin, cos, tan and P a polynomial in u. The sidecar
  1. PROVES that identity symbolically (mathparse.proves_zero), so the rewrite loses or adds no solution where f is
     defined;
  2. solves each P(u) = 0, keeps the real roots (and only |u| <= 1 for sin and cos);
  3. lists every angle with that sine, cosine or tangent (principal value, its partner, plus whole periods), converts
     a x + b back to x and keeps the values inside the stated interval (closed or open);
  4. substitutes every value back into the ORIGINAL f and asserts it is exactly 0;
  5. at every point of the interval where the multiplier c is 0 or undefined (the `suspects`), asserts that f is not 0
     (f is non-zero or undefined there), so no solution hides in a cancelled factor.
Degree questions are solved in radians and converted (x / DEG) at the end.

Published lists are read piece by piece: `x = 120^{\\circ} \\text{ or } x \\approx 14.5^{\\circ}`. Each piece names the
unknown; `=` pieces must be exact, `\\approx` pieces rounded half-up (degrees 1 d.p., radians 3 s.f.). Degree answers
need the ° on every value and radian answers none. Values must be listed in increasing order, as the papers want.
"""
import random
import re
import sys
from pathlib import Path

from sympy import (
    N, Rational, acos, asin, atan, cos, cot, csc, nan, oo, pi, sec, simplify, sin, solve, sqrt, symbols, tan, zoo,
)

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_numeric, check_rounded, check_same_equation, parse_answer, proves_zero  # noqa: E402

x, u = symbols("x u", real=True)
DEG = pi / 180


# ------------------------------------------------------------------------------------------------ truth machinery

def identical(f, g, lo, hi):
    """f == g where both are defined: proved symbolically; 12 random points (40 digits) as a smoke check."""
    if not proves_zero(f - g):
        raise RuntimeError(f"could not prove that the factorised form is identical to {f}")
    rng = random.Random(105)
    for _ in range(12):
        point = Rational(rng.randint(1, 10**6), 10**6) * (hi - lo) + lo
        value = N((f - g).subs(x, point), 40)
        if value.is_finite and abs(value) > 1e-25:
            raise RuntimeError(f"factorised form is not identical to {f}")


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
        for k in range(-40, 41):
            theta = base + k * period
            if N(lo) - 7 <= N(theta) <= N(hi) + 7:
                found.append(theta)
    return found


def roots_of(factors, lo, hi, open_ends):
    found = []
    for g, inner, poly in factors:
        a = simplify((inner - inner.subs(x, 0)) / x)
        b = inner.subs(x, 0)
        for root in solve(poly, u):
            if not root.is_real:
                continue
            if g is not tan and abs(N(root)) > 1:
                continue
            ends = sorted([a * lo + b, a * hi + b], key=lambda v: float(N(v)))
            for theta in angles_for(g, root, *ends):
                value = simplify((theta - b) / a)
                inside = (lo < value < hi) if open_ends else (lo <= value <= hi)
                if bool(inside) and all(simplify(value - other) != 0 for other in found):
                    found.append(value)
    return found


def not_zero_at(f, point):
    value = simplify(f.subs(x, point))
    return value in (zoo, nan, oo, -oo) or value != 0


def solutions(f, factors, lo, hi, c=1, open_ends=False, suspects=(), degrees=False):
    """Every x in the interval with f(x) = 0, exact, in increasing order (degrees: lo, hi and the result in degrees)."""
    if degrees:
        f, lo, hi = f.subs(x, x * DEG), lo, hi  # keep the interval in degrees; f now takes x in degrees
        factors = [(g, inner.subs(x, x * DEG), poly) for g, inner, poly in factors]
        c = c.subs(x, x * DEG) if hasattr(c, "subs") else c
        suspects = [(g, inner.subs(x, x * DEG), poly) for g, inner, poly in suspects]
    product = c
    for g, inner, poly in factors:
        product *= poly.subs(u, g(inner))
    identical(f, product, lo, hi)
    found = roots_of(factors, lo, hi, open_ends)
    for value in found:
        if simplify(f.subs(x, value)) != 0:
            raise RuntimeError(f"{value} does not satisfy {f} = 0")
    for point in roots_of(list(suspects), lo, hi, open_ends):
        if not not_zero_at(f, point):
            raise RuntimeError(f"{point} is a solution hidden in the multiplier")
    return sorted(found, key=lambda v: float(N(v)))


# ------------------------------------------------------------------------------------------------ reading answers

PIECE = re.compile(r"\s*(\\theta|\\alpha|[A-Za-z])\s*(=|\\approx)\s*(.+?)\s*\Z", re.S)
DEGREE = re.compile(r"\^\s*\{?\s*\\circ\s*\}?\s*\Z")


def pieces_of(tex):
    body = tex.strip().strip("$")
    parts = re.split(r"\\text\{\s*or\s*\}", body)
    out = []
    for part in parts:
        match = PIECE.match(part)
        if not match:
            raise ValueError(f"cannot read {part!r} in {tex!r}: write each value as `x = ...` or `x \\approx ...`")
        out.append(match.groups())
    return out


def same_solutions(tex, truth, name="x", degrees=False):
    """The published list equals the true list: same count, increasing order, each value exact (=) or rounded (\\approx)."""
    pieces = pieces_of(tex)
    if len(pieces) != len(truth):
        raise AssertionError(f"{tex!r} gives {len(pieces)} value(s), {len(truth)} expected")
    sizes = []
    for (got_name, relation, rhs), want in zip(pieces, truth):
        if got_name.lstrip("\\") != name:
            raise AssertionError(f"{tex!r}: the unknown is {name}, not {got_name}")
        has_degree = bool(DEGREE.search(rhs))
        if degrees and not has_degree:
            raise AssertionError(f"{rhs!r}: a degree answer needs °")
        if not degrees and has_degree:
            raise AssertionError(f"{rhs!r}: this question is in radians, so no °")
        number = DEGREE.sub("", rhs).strip()
        if relation == "=":
            value = parse_answer(number)
            if simplify(value - want) != 0:
                raise AssertionError(f"{rhs!r} is not exactly {want}")
        else:
            check_rounded(f"\\approx {number}", want, sf=None if degrees else 3, dp=1 if degrees else None)
            value = parse_answer(number)
        sizes.append(float(N(value)))
    if sizes != sorted(sizes):
        raise AssertionError(f"{tex!r}: list the solutions in increasing order")


# ------------------------------------------------------------------------------------------------ the equations

def ex_sec_degrees():
    """3 sec(theta) + 6 = 0, 0 <= theta <= 360 degrees."""
    f = 3 * sec(x) + 6
    return solutions(f, [(cos, x, 6 * u + 3)], 0, 360, c=1 / cos(x), suspects=[(cos, x, u)], degrees=True)


def ex_cot_negative():
    """5 cot x + 2 = 0, -180 <= x <= 180 degrees. Where tan x is undefined (x = +-90), cot x = 0 and f = 2, not 0."""
    f = 5 * cot(x) + 2
    return solutions(f, [(tan, x, 2 * u + 5)], -180, 180, c=1 / tan(x), suspects=[(cos, x, u), (sin, x, u)], degrees=True)


def check_cosec_degrees():
    """3 cosec(theta) + 4 = 0, 0 <= theta <= 360 degrees."""
    f = 3 * csc(x) + 4
    return solutions(f, [(sin, x, 4 * u + 3)], 0, 360, c=1 / sin(x), suspects=[(sin, x, u)], degrees=True)


def ex_cos_shift_exact():
    """sqrt(2) cos(2x - pi/3) = 1, 0 <= x <= pi."""
    inner = 2 * x - pi / 3
    return solutions(sqrt(2) * cos(inner) - 1, [(cos, inner, sqrt(2) * u - 1)], 0, pi)


def ex_sec_shift_radians():
    """3 sec(2x + 0.4) + 10 = 0, -pi <= x <= pi."""
    inner = 2 * x + Rational(2, 5)
    f = 3 * sec(inner) + 10
    return solutions(f, [(cos, inner, 10 * u + 3)], -pi, pi, c=1 / cos(inner), suspects=[(cos, inner, u)])


def check_half_angle():
    """3 tan(x/2) = 4, -360 < x < 360 degrees."""
    inner = x / 2
    return solutions(3 * tan(inner) - 4, [(tan, inner, 3 * u - 4)], -360, 360, open_ends=True, degrees=True)


def check_cos_squared():
    """4cos^2(2x + 30 degrees) = 1, 0 <= x <= 180 degrees. f = (2cos A - 1)(2cos A + 1), A = 2x + 30 degrees
    (30 degrees written as pi/6 so the degree conversion scales only x)."""
    inner = 2 * x + pi / 6
    return solutions(4 * cos(inner) ** 2 - 1, [(cos, inner, 4 * u**2 - 1)], 0, 180, degrees=True)


def check_count_sin3x():
    """5 sin 3x + 1 = 0, 0 <= x <= 180 degrees: how many solutions (3x runs over one and a half turns)."""
    return len(solutions(5 * sin(3 * x) + 1, [(sin, 3 * x, 5 * u + 1)], 0, 180, degrees=True))


def ex_cot2_cosec():
    """2cot^2 x = 5 cosec x + 1, 0 <= x <= 2pi. f = 2cosec^2 x - 5 cosec x - 3 = (2 + sin x)(1 - 3 sin x) / sin^2 x;
    sin x = -2 (cosec x = -1/2) is rejected."""
    f = 2 * cot(x) ** 2 - 5 * csc(x) - 1
    return solutions(f, [(sin, x, (2 + u) * (1 - 3 * u))], 0, 2 * pi, c=1 / sin(x) ** 2, suspects=[(sin, x, u)])


def ex_tan_cot():
    """tan x + 2 cot x = 3, 0 < x < 2pi. f = (tan^2 x - 3 tan x + 2) / tan x."""
    f = tan(x) + 2 * cot(x) - 3
    return solutions(f, [(tan, x, u**2 - 3 * u + 2)], 0, 2 * pi, c=1 / tan(x), open_ends=True,
                     suspects=[(cos, x, u), (sin, x, u)])


def ex_sin_cos_tan():
    """3 sin 2x = 7 cos 2x, 0 <= x <= 180 degrees. f = cos 2x (3 tan 2x - 7); where cos 2x = 0, f = 3 sin 2x = +-3."""
    f = 3 * sin(2 * x) - 7 * cos(2 * x)
    return solutions(f, [(tan, 2 * x, 3 * u - 7)], 0, 180, c=cos(2 * x), suspects=[(cos, 2 * x, u)], degrees=True)


def check_sec2_tan():
    """2 sec^2 x = 7 tan x - 1, 0 <= x <= 180 degrees. f = 2 tan^2 x - 7 tan x + 3 = (2 tan x - 1)(tan x - 3)."""
    f = 2 * sec(x) ** 2 - 7 * tan(x) + 1
    return solutions(f, [(tan, x, 2 * u**2 - 7 * u + 3)], 0, 180, suspects=[(cos, x, u)], degrees=True)


def ex_cot_cos_factorise():
    """cot x = 4 cos x, 0 < x < 360 degrees. f = cos x (1 - 4 sin x) / sin x."""
    f = cot(x) - 4 * cos(x)
    return solutions(f, [(cos, x, u), (sin, x, 1 - 4 * u)], 0, 360, c=1 / sin(x), open_ends=True,
                     suspects=[(sin, x, u)], degrees=True)


def show_tan_sin_target():
    """6 tan(theta) sin(theta) = 5. Multiply by cos (non-zero wherever tan is defined), then sin^2 = 1 - cos^2:
    6(1 - cos^2) - 5 cos = 0, i.e. 6cos^2 + 5cos - 6 = 0. Returned as the polynomial in c = cos(theta), built from the
    question's own data, after proving its negative equals (6 tan sin - 5) cos."""
    c = symbols("c")
    derived = 6 * (1 - c**2) - 5 * c
    if not proves_zero((6 * tan(x) * sin(x) - 5) * cos(x) - derived.subs(c, cos(x))):
        raise RuntimeError("the rearrangement is not an identity")
    return -derived


def ex_show_tan_sin():
    """Hence solve 6 tan(theta) sin(theta) = 5, 0 <= theta <= 360 degrees (1 d.p.). f = -(6cos^2 + 5cos - 6) / cos."""
    f = 6 * tan(x) * sin(x) - 5
    return solutions(f, [(cos, x, 6 * u**2 + 5 * u - 6)], 0, 360, c=-1 / cos(x), suspects=[(cos, x, u)], degrees=True)


def check_show_tan_sin(tex):
    """Part (a): the published quadratic in cos(theta) is the target (up to a non-zero factor). Part (b): the list."""
    first, _, second = tex.strip().strip("$").partition(";")
    if not second:
        raise ValueError(f"{tex!r}: give both parts, separated by ;")
    c = symbols("c")
    target = show_tan_sin_target()
    published = re.sub(r"\\cos\s*\^\s*\{?2\}?\s*\\theta", "c^2", first)
    published = re.sub(r"\\cos\s*\\theta", "c", published)
    if "\\cos" in published or "\\sin" in published or "\\tan" in published:
        raise AssertionError(f"{first!r} is not a quadratic in cos theta")
    check_same_equation(published, target.subs(symbols("c"), c))
    same_solutions(second, ex_show_tan_sin(), name="theta", degrees=True)


def check_count_factor():
    """tan x sin x = 2 tan x, 0 <= x <= 2pi: how many solutions. f = tan x (sin x - 2); sin x = 2 is rejected, and
    where cos x = 0 the equation is undefined."""
    f = tan(x) * sin(x) - 2 * tan(x)
    return len(solutions(f, [(tan, x, u), (sin, x, u - 2)], 0, 2 * pi, suspects=[(cos, x, u)]))


# ------------------------------------------------------------------------------------------------ the checks

CHECKS = {
    "ex-sec-degrees": lambda tex: same_solutions(tex, ex_sec_degrees(), "theta", degrees=True),
    "ex-cot-negative": lambda tex: same_solutions(tex, ex_cot_negative(), degrees=True),
    "check-cosec-degrees": lambda tex: same_solutions(tex, check_cosec_degrees(), "theta", degrees=True),
    "ex-cos-shift-exact": lambda tex: same_solutions(tex, ex_cos_shift_exact()),
    "ex-sec-shift-radians": lambda tex: same_solutions(tex, ex_sec_shift_radians()),
    "check-half-angle": lambda tex: same_solutions(tex, check_half_angle(), degrees=True),
    "check-cos-squared": lambda tex: same_solutions(tex, check_cos_squared(), degrees=True),
    "check-count-sin3x": lambda v, tolerance=None: check_numeric(v, check_count_sin3x(), sf=None, dp=0, tolerance=tolerance),
    "ex-cot2-cosec": lambda tex: same_solutions(tex, ex_cot2_cosec()),
    "ex-sin-cos-tan": lambda tex: same_solutions(tex, ex_sin_cos_tan(), degrees=True),
    "ex-tan-cot": lambda tex: same_solutions(tex, ex_tan_cot()),
    "check-sec2-tan": lambda tex: same_solutions(tex, check_sec2_tan(), degrees=True),
    "ex-cot-cos-factorise": lambda tex: same_solutions(tex, ex_cot_cos_factorise(), degrees=True),
    "ex-show-tan-sin": check_show_tan_sin,
    "check-count-factor": lambda v, tolerance=None: check_numeric(v, check_count_factor(), sf=None, dp=0, tolerance=tolerance),
}

NUMERIC = {
    "check-count-sin3x": {"dp": 0},
    "check-count-factor": {"dp": 0},
}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if callable(fn) and (name.startswith("ex_") or name.startswith("check_")) and fn.__code__.co_argcount == 0:
            result = fn()
            shown = [N(v, 8) for v in result] if isinstance(result, list) else result
            print(name, result, shown)
