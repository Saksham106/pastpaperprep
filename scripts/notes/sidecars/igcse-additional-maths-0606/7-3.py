"""SymPy assertions for 0606 lesson 7.3 (midpoints, distances and perpendicular bisectors). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: four examples answer more than one thing in one line (a midpoint and a length; two points and a
bisector equation; a point and a distance), and one is a "show that" whose answer is the two squared distances plus
the conclusion. No single verify kind reads those, so each answer is split at `;` and every piece is checked.

How the truths are built (no final answer is typed in):
  - midpoints average the given coordinates; lengths are sqrt of the summed squared differences;
  - a perpendicular bisector is the set of (x, y) with (x - xM)(xB - xA) + (y - yM)(yB - yA) = 0, from the two ends;
  - line-curve points come from solving the two given equations together;
  - the point equidistant from three points solves the two bisector equations together.
"""
import re
import sys
from pathlib import Path

from sympy import Eq, Rational, expand, simplify, solve, sqrt, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_same_equation, parse_answer, parse_point  # noqa: E402

x, y = symbols("x y")


def midpoint(a, b):
    return (Rational(a[0] + b[0], 2), Rational(a[1] + b[1], 2))


def dist2(a, b):
    return (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2


def bisector(a, b):
    """lhs of the perpendicular bisector of ab, = 0: through the midpoint, normal along ab."""
    m = midpoint(a, b)
    return expand((x - m[0]) * (b[0] - a[0]) + (y - m[1]) * (b[1] - a[1]))


def maths_of(text):
    pieces = re.findall(r"\$([^$]+)\$", text)
    if not pieces:
        raise AssertionError(f"{text!r} has no maths")
    return pieces


def parts(text, n):
    body = maths_of(text)[0]
    pieces = [piece.strip().strip("\\;").strip() for piece in re.split(r"(?<!\\);", body)]
    if len(pieces) != n:
        raise AssertionError(f"{text!r}: expected {n} parts separated by ;")
    return pieces


def same(value, truth, what):
    if simplify(value - truth) != 0:
        raise AssertionError(f"{what} {value} is not {truth}")


def check_point(piece, truth, name):
    if not re.match(rf"\s*{name}\s*=", piece):
        raise AssertionError(f"{piece!r} must start {name} =")
    got = parse_point(piece)
    if len(got) != 2:
        raise AssertionError(f"{piece!r} is not a point")
    same(got[0], truth[0], f"{name}'s x-coordinate")
    same(got[1], truth[1], f"{name}'s y-coordinate")


def check_value(piece, truth, names):
    """`AB = value` (or `PA = PB = PC = value`): every name must be there, and the value after the last = is the truth."""
    sides = [side.strip() for side in piece.split("=")]
    if sides[:-1] != names:
        raise AssertionError(f"{piece!r} must read {' = '.join(names)} = value")
    same(parse_answer(sides[-1]), truth, " = ".join(names))


def check_midpoint_length(text):
    """A(-3, 8), B(5, 4). Published: `M = (a, b); AB = v`."""
    a, b = (-3, 8), (5, 4)
    first, second = parts(text, 2)
    check_point(first, midpoint(a, b), "M")
    check_value(second, sqrt(dist2(a, b)), ["AB"])


def check_show_on_bisector(text):
    """A(-1, -4), B(5, 4), C(6, -3). Published: `CA^2 = CB^2 = v`, then words concluding that C is on the bisector."""
    a, b, c = (-1, -4), (5, 4), (6, -3)
    ca2, cb2 = dist2(c, a), dist2(c, b)
    if ca2 != cb2 or bisector(a, b).subs({x: c[0], y: c[1]}) != 0:
        raise RuntimeError("C is not on the perpendicular bisector: the question is false")
    claim = re.match(r"\s*CA\^2\s*=\s*CB\^2\s*=\s*(.+?)\s*\Z", maths_of(text)[0], re.S)
    if not claim:
        raise AssertionError(f"{text!r} must open with CA^2 = CB^2 = value")
    same(parse_answer(claim.group(1)), ca2, "CA^2")
    words = re.sub(r"\$([^$]*)\$", r"\1", text)
    if "CA = CB" not in words or not re.search(r"C\s+lies on the perpendicular bisector of\s+AB", words) or "not" in words:
        raise AssertionError(f"{text!r} must conclude CA = CB, so C lies on the perpendicular bisector of AB")


def check_line_curve_bisector(text):
    """y = 5 - 2x meets y = x^2 - 5x + 1 at A (smaller x) and B. Published: `A = (..), B = (..); equation`."""
    line, curve = 5 - 2 * x, x**2 - 5 * x + 1
    xs = sorted(solve(Eq(line, curve), x))
    if len(xs) != 2:
        raise RuntimeError("the line should meet the curve twice")
    a, b = [(value, line.subs(x, value)) for value in xs]
    points, equation = parts(text, 2)
    pieces = re.split(r",\s*(?:\\;)?\s*(?=B\s*=)", points)
    if len(pieces) != 2:
        raise AssertionError(f"{points!r} must read A = (..), B = (..)")
    check_point(pieces[0].strip().rstrip(",").rstrip("\\;").strip(), a, "A")
    check_point(pieces[1].strip(), b, "B")
    check_same_equation(equation, bisector(a, b))


def check_equidistant_three(text):
    """A(-3, 3), B(4, 4), C(6, 0). Published: `P = (..); PA = PB = PC = r`."""
    a, b, c = (-3, 3), (4, 4), (6, 0)
    sol = solve([bisector(a, b), bisector(b, c)], [x, y], dict=True)
    if len(sol) != 1:
        raise RuntimeError("the two bisectors should meet once")
    p = (sol[0][x], sol[0][y])
    first, second = parts(text, 2)
    check_point(first, p, "P")
    radius = sqrt(dist2(p, a))
    if dist2(p, b) != dist2(p, a) or dist2(p, c) != dist2(p, a):
        raise RuntimeError("P is not equidistant from A, B and C")
    check_value(second, radius, ["PA", "PB", "PC"])


def check_rhombus_vertices(text):
    """Rhombus ABCD with A(-5, 0), C(1, 2), B on the y-axis. Published: `B = (..); D = (..)`."""
    a, c = (-5, 0), (1, 2)
    m = midpoint(a, c)
    ys = solve(bisector(a, c).subs(x, 0), y)
    if len(ys) != 1:
        raise RuntimeError("the bisector of AC should meet the y-axis once")
    b = (0, ys[0])
    d = (2 * m[0] - b[0], 2 * m[1] - b[1])
    sides = {dist2(a, b), dist2(b, c), dist2(c, d), dist2(d, a)}
    if len(sides) != 1:
        raise RuntimeError("ABCD is not a rhombus")
    first, second = parts(text, 2)
    check_point(first, b, "B")
    check_point(second, d, "D")


CHECKS = {
    "ex-midpoint-length": check_midpoint_length,
    "ex-show-on-bisector": check_show_on_bisector,
    "ex-line-curve-bisector": check_line_curve_bisector,
    "ex-equidistant-three": check_equidistant_three,
    "ex-rhombus-vertices": check_rhombus_vertices,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)
