"""SymPy assertions for 0606 lesson 10.1 (six trigonometric functions). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer` (must pass) and, for
any check listed here, each option (the key passes, distractors raise AssertionError).

Why a sidecar: several examples publish several named values in one answer line, e.g.
    \\sin\\theta = \\frac{24}{25}, \\; \\cos\\theta = -\\frac{7}{25}, \\; \\tan\\theta = -\\frac{24}{7}
No declarative kind reads a list of differently named trig values (or a length plus a sec value). Each part is read
separately: its left-hand side must be the quantity the question asked for (in the asked order) and its right-hand
side must equal a truth computed from the question's own data (point, angle, given ratio and quadrant, triangle sides).
No final answer is typed in.
"""
import re
import sys
from pathlib import Path

from sympy import (
    Rational, Symbol, acos, asin, atan, atan2, cos, cot, expand, pi, simplify, sin, sqrt, symbols, tan,
)

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer  # noqa: E402

DEG = pi / 180
p = symbols("p", positive=True)


# ------------------------------------------------------------------------------------------------ reading answers

SPLIT = re.compile(r"(?:,|;)\s*\\;")
UNIT = re.compile(r"\\text\{\s*cm\s*\}\s*\Z")


def norm(text):
    """A left-hand side with spacing, braces and \\left/\\right removed, for a plain string comparison."""
    text = re.sub(r"\\left|\\right|\\[,;:!]|\s+|[{}]", "", text)
    return text


def parts_of(tex):
    body = tex.strip()
    if not (body.startswith("$") and body.endswith("$")):
        raise AssertionError(f"{tex!r}: write the answer as one $...$ statement")
    return [part.strip() for part in SPLIT.split(body.strip("$"))]


def same_parts(tex, expected, unit_parts=()):
    """expected: [(lhs TeX, truth)], in the question's order. unit_parts: indices whose value ends with \\text{ cm}."""
    parts = parts_of(tex)
    if len(parts) != len(expected):
        raise AssertionError(f"{tex!r} gives {len(parts)} part(s), {len(expected)} expected")
    for index, (part, (lhs, truth)) in enumerate(zip(parts, expected)):
        if part.count("=") != 1:
            raise AssertionError(f"{part!r}: write each part as `quantity = value`")
        left, right = part.split("=")
        if norm(left) != norm(lhs):
            raise AssertionError(f"{part!r}: expected the value of {lhs}")
        right = right.strip()
        if index in unit_parts:
            if not UNIT.search(right):
                raise AssertionError(f"{part!r}: the length needs its unit, cm")
            right = UNIT.sub("", right).strip()
        value = parse_answer(right)
        value = value.subs({s: p for s in value.free_symbols if s.name == "p"})
        if simplify(value - truth) != 0:
            raise AssertionError(f"{part!r}: {right} is not {truth}")


# ------------------------------------------------------------------------------------------------ truths

def ex_point_on_arm():
    """Arm through P(-7, 24): sin = y/r, cos = x/r, tan = y/x."""
    x, y = -7, 24
    r = sqrt(x**2 + y**2)
    return [(r"\sin\theta", Rational(y) / r), (r"\cos\theta", Rational(x) / r), (r"\tan\theta", Rational(y, x))]


def ex_exact_any_angle():
    return [
        (r"\cos 225^{\circ}", cos(225 * DEG)),
        (r"\tan(-150^{\circ})", tan(-150 * DEG)),
        (r"\cos\frac{17\pi}{6}", cos(17 * pi / 6)),
    ]


def ex_reciprocal_exact():
    return [
        (r"\sec 135^{\circ}", 1 / cos(135 * DEG)),
        (r"\operatorname{cosec}\frac{4\pi}{3}", 1 / sin(4 * pi / 3)),
        (r"\cot 330^{\circ}", cot(330 * DEG)),
    ]


def ex_tan_to_sec_cosec():
    """tan x = -20/21 with 90 < x < 180 degrees: x = pi - atan(20/21) (second quadrant)."""
    x = pi - atan(Rational(20, 21))
    assert simplify(tan(x) + Rational(20, 21)) == 0
    assert pi / 2 < x < pi
    return [(r"\sec x", 1 / cos(x)), (r"\operatorname{cosec} x", 1 / sin(x))]


def ex_in_terms_of_p():
    """cos 50 deg = p: write 50 deg as a = acos(p); 230 = 180 + 50, 310 = 360 - 50, 130 = 180 - 50."""
    a = acos(p)
    return [
        (r"\cos 230^{\circ}", cos(pi + a)),
        (r"\sec 310^{\circ}", 1 / cos(2 * pi - a)),
        (r"\tan 130^{\circ}", tan(pi - a)),
    ]


def ex_surd_triangle():
    """Right angle at Q, PQ = 1 + 2 sqrt 2, QR = 4 + 2 sqrt 2. PR from Pythagoras; sec QPR = PR / PQ."""
    pq, qr = 1 + 2 * sqrt(2), 4 + 2 * sqrt(2)
    pr_squared = expand(pq**2 + qr**2)
    target = 5 + 2 * sqrt(2)  # the printed "show that" length
    assert expand(target**2 - pr_squared) == 0 and target > 0, "the printed length is not the hypotenuse"
    return [("PR", sqrt(pr_squared)), (r"\sec QPR", sqrt(pr_squared) / pq)]


# ------------------------------------------------------------------------------------------------ the checks

CHECKS = {
    "ex-point-on-arm": lambda tex: same_parts(tex, ex_point_on_arm()),
    "ex-exact-any-angle": lambda tex: same_parts(tex, ex_exact_any_angle()),
    "ex-reciprocal-exact": lambda tex: same_parts(tex, ex_reciprocal_exact()),
    "ex-tan-to-sec-cosec": lambda tex: same_parts(tex, ex_tan_to_sec_cosec()),
    "ex-in-terms-of-p": lambda tex: same_parts(tex, ex_in_terms_of_p()),
    "ex-surd-triangle": lambda tex: same_parts(tex, ex_surd_triangle(), unit_parts=(0,)),
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if callable(fn) and name.startswith("ex_") and fn.__code__.co_argcount == 0:
            print(name, [(lhs, simplify(v)) for lhs, v in fn()])
