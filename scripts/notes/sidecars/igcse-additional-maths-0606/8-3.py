"""SymPy assertions for 0606 lesson 8.3 (tangents to circles). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: these answers have several parts of different kinds (two tangent equations plus their meeting point;
a point of contact plus a circle; a tangent length plus two tangent equations; a length, an angle in radians and an
area). No single verify kind reads those, so each answer is split into its $...$ pieces and every piece is checked.

How the truths are built (no final answer is typed in):
  - a tangent at a point is the line through that point perpendicular to the radius (gradients from the centre);
  - a meeting point comes from solving the two tangent equations together;
  - a point of contact is where the line through the centre perpendicular to the given line meets it, and the radius
    is the distance from the centre to it; the line is then confirmed tangent by a zero discriminant;
  - the tangents from an outside point come from setting the discriminant of the substituted quadratic to 0, and the
    tangent length from Pythagoras in the right-angled triangle centre-contact-point (checked against the contact
    points found from the repeated roots);
  - the kite question uses the angle sum of quadrilateral OAPB (two right angles), tan of half the angle at P in
    radians, and arc length r * angle;
  - parallel tangents touch at the ends of the diameter perpendicular to them (each confirmed by a zero discriminant).
"""
import re
import sys
from pathlib import Path

from sympy import N, Rational, discriminant, expand, pi, simplify, solve, sqrt, symbols, tan

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_rounded, check_same_equation, parse_answer, parse_equation, parse_point  # noqa: E402

x, y, m = symbols("x y m")


# ------------------------------------------------------------------------------------------------ truth machinery

def tangent_at(centre, point):
    """The line through `point` perpendicular to the radius from `centre`, as an expression equal to 0."""
    (a, b), (p, q) = centre, point
    # direction of the radius is (p - a, q - b); the tangent is (p - a)(x - p) + (q - b)(y - q) = 0
    return expand((p - a) * (x - p) + (q - b) * (y - q))


def on_circle(circle, point):
    if simplify(circle.subs({x: point[0], y: point[1]})) != 0:
        raise RuntimeError(f"{point} is not on the circle")


def ex_two_tangents():
    """x^2 + y^2 - 4x + 2y - 5 = 0 with A(1, 2), B(5, 0): the tangents at A and B and where they meet."""
    circle = x**2 + y**2 - 4 * x + 2 * y - 5
    centre = (2, -1)  # from -g, -f
    if expand((x - centre[0]) ** 2 + (y - centre[1]) ** 2 - 10 - circle) != 0:
        raise RuntimeError("centre or radius misread")
    A, B = (1, 2), (5, 0)
    on_circle(circle, A)
    on_circle(circle, B)
    tA, tB = tangent_at(centre, A), tangent_at(centre, B)
    meet = solve([tA, tB], [x, y], dict=True)[0]
    return tA, tB, (meet[x], meet[y])


def ex_touching_line():
    """Centre (-2, 4), touching 3x - 2y = 12: the point of contact and the circle."""
    a, b = -2, 4
    line = 3 * x - 2 * y - 12
    # the line through the centre perpendicular to the given line has direction (3, -2): -2(x - a) - 3(y - b) = 0
    normal = -2 * (x - a) - 3 * (y - b)
    foot = solve([line, normal], [x, y], dict=True)[0]
    contact = (foot[x], foot[y])
    r2 = (contact[0] - a) ** 2 + (contact[1] - b) ** 2
    circle = (x - a) ** 2 + (y - b) ** 2 - r2
    q = expand(circle.subs(y, solve(line, y)[0]))
    if discriminant(q, x) != 0:
        raise RuntimeError("the line is not a tangent of the circle found")
    return contact, circle


def ex_from_point():
    """(x - 3)^2 + (y - 4)^2 = 8 and P(-1, -4): the tangent length and the two tangents, by increasing gradient."""
    a, b, r2 = 3, 4, 8
    px, py = -1, -4
    circle = (x - a) ** 2 + (y - b) ** 2 - r2
    q = expand(circle.subs(y, m * (x - px) + py))
    gradients = sorted(solve(discriminant(q, x), m))
    lines = [expand(y - (g * (x - px) + py)) for g in gradients]
    length = sqrt((px - a) ** 2 + (py - b) ** 2 - r2)
    for g in gradients:
        xs = solve(q.subs(m, g), x)
        if len(xs) != 1:
            raise RuntimeError("not a repeated root")
        contact = (xs[0], g * (xs[0] - px) + py)
        if simplify((contact[0] - px) ** 2 + (contact[1] - py) ** 2 - length**2) != 0:
            raise RuntimeError("tangent length disagrees with the contact point")
    return length, lines


def ex_kite():
    """Radius 6, angle APB = 0.8 rad: angle AOB (angle sum of OAPB with two right angles), PA, and the perimeter
    PA + PB + minor arc AB."""
    r, apb = 6, Rational(8, 10)
    aob = 2 * pi - pi / 2 - pi / 2 - apb
    pa = r / tan(apb / 2)  # OP bisects angle APB; tan(APO) = OA / PA
    perimeter = 2 * pa + r * aob
    return aob, pa, perimeter


def check_parallel_truth():
    """Tangents with gradient 1 to (x - 1)^2 + (y - 3)^2 = 8: contact points on the diameter perpendicular to them."""
    a, b, r2, grad = 1, 3, 8, 1
    circle = (x - a) ** 2 + (y - b) ** 2 - r2
    diameter = (y - b) + (x - a) / grad  # gradient -1/grad through the centre
    lines = []
    for s in solve([circle, diameter], [x, y], dict=True):
        lines.append(expand(y - s[y] - grad * (x - s[x])))
        q = expand(circle.subs(y, s[y] + grad * (x - s[x])))
        if discriminant(q, x) != 0:
            raise RuntimeError("not a tangent")
    return lines


# ------------------------------------------------------------------------------------------------ reading answers

def pieces(tex):
    found = re.findall(r"\$(.+?)\$", tex, re.S)
    if not found:
        raise ValueError(f"no maths in {tex!r}")
    return found


def strip_unit(piece, unit):
    pattern = r"\\text\{\s*" + unit + r"\s*\}(\^\{?2\}?)?\s*$"
    found = re.search(pattern, piece)
    if not found:
        raise AssertionError(f"{piece!r} needs the unit {unit}")
    return piece[: found.start()].strip()


def check_two_tangents(tex):
    tA, tB, meet = ex_two_tangents()
    maths = [piece for piece in pieces(tex) if "=" in piece]  # skip the $A$ and $B$ labels
    if len(maths) != 3:
        raise AssertionError(f"{tex!r} needs two tangents and the meeting point")
    check_same_equation(maths[0], tA)
    check_same_equation(maths[1], tB)
    got = parse_point(maths[2])
    if len(got) != 2 or any(simplify(g - w) != 0 for g, w in zip(got, meet)):
        raise AssertionError(f"{maths[2]!r} is not {meet}")


def check_touching_line(tex):
    contact, circle = ex_touching_line()
    maths = pieces(tex)
    if len(maths) != 2:
        raise AssertionError(f"{tex!r} needs the point of contact and the circle")
    got = parse_point(maths[0])
    if len(got) != 2 or any(simplify(g - w) != 0 for g, w in zip(got, contact)):
        raise AssertionError(f"{maths[0]!r} is not {contact}")
    check_same_equation(maths[1], circle)


def check_from_point(tex):
    length, lines = ex_from_point()
    maths = pieces(tex)
    if len(maths) != 3:
        raise AssertionError(f"{tex!r} needs the length and two tangents")
    if not maths[0].replace(" ", "").startswith("PT="):
        raise AssertionError(f"{maths[0]!r} must give PT")
    if simplify(parse_answer(maths[0]) - length) != 0:
        raise AssertionError(f"{maths[0]!r} is not {length}")
    for piece, line in zip(maths[1:], lines):
        check_same_equation(piece, line)


def check_kite(tex):
    aob, pa, perimeter = ex_kite()
    maths = pieces(tex)
    if len(maths) != 3:
        raise AssertionError(f"{tex!r} needs angle AOB, PA and the perimeter")
    if not maths[0].replace(" ", "").startswith("\\angleAOB="):
        raise AssertionError(f"{maths[0]!r} must give angle AOB")
    if "\\approx" in maths[0]:
        raise AssertionError("angle AOB is asked exactly")
    if abs(N(parse_answer(maths[0]) - aob, 30)) > 1e-20:
        raise AssertionError(f"{maths[0]!r} is not {aob}")
    if not maths[1].replace(" ", "").startswith("PA"):
        raise AssertionError(f"{maths[1]!r} must give PA")
    check_rounded(strip_unit(maths[1], "cm"), pa, sf=3)
    check_rounded(strip_unit(maths[2], "cm"), perimeter, sf=3)


def check_parallel(tex):
    """Two tangent equations joined by \\text{ and }, compared as a set with the true pair."""
    truth = check_parallel_truth()
    maths = pieces(tex)
    if len(maths) != 1:
        raise AssertionError(f"{tex!r} must be one maths piece")
    parts = re.split(r"\\text\{\s*and\s*\}", maths[0])
    if len(parts) != 2:
        raise AssertionError(f"{tex!r} needs two equations")
    remaining = list(truth)
    for part in parts:
        for i, line in enumerate(remaining):
            try:
                check_same_equation(part, line)
            except AssertionError:
                continue
            remaining.pop(i)
            break
        else:
            raise AssertionError(f"{part!r} is not one of the tangents {truth}")


# ------------------------------------------------------------------------------------------------ the checks

CHECKS = {
    "ex-two-tangents": check_two_tangents,
    "ex-touching-line": check_touching_line,
    "ex-tangents-from-point": check_from_point,
    "ex-tangent-kite": check_kite,
    "check-parallel-tangents": check_parallel,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if callable(fn) and (name.startswith("ex_") or name.endswith("_truth")) and fn.__code__.co_argcount == 0:
            print(name, fn())
