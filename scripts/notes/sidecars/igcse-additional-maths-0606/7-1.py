"""SymPy assertions for 0606 lesson 7.1 (equations of straight lines). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: ex-intersection-area answers two parts (a point and an area) in one line, and ex-show-collinear is a "show that" whose published answer is the reasoning (both gradients equal, a
shared point, the conclusion). No declarative kind checks a claimed value against two independently computed
gradients and the conclusion together.
"""
import re
import sys
from pathlib import Path

from sympy import Rational, simplify

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer, parse_point  # noqa: E402
from sympy import Abs, Eq, solve, symbols

x, y = symbols("x y")


def gradient(p, q):
    """Gradient of the line through p and q, from the coordinates (raises on a vertical line)."""
    if q[0] == p[0]:
        raise RuntimeError("vertical line: no gradient")
    return Rational(q[1] - p[1], q[0] - p[0])


def check_show_collinear(text):
    """A(-7, -6), B(-1, 4), C(2, 9). The published answer claims m_AB = m_BC = value, names the shared point B and
    concludes the three points are collinear. The value must equal both gradients computed from the coordinates,
    and the two computed gradients must themselves be equal (otherwise the "show that" would be false)."""
    a, b, c = (-7, -6), (-1, 4), (2, 9)
    m_ab, m_bc = gradient(a, b), gradient(b, c)
    if simplify(m_ab - m_bc) != 0:
        raise RuntimeError(f"the points are not collinear: {m_ab} vs {m_bc}")
    maths = re.findall(r"\$([^$]+)\$", text)
    if not maths:
        raise AssertionError(f"{text!r} has no maths")
    claim = re.match(r"\s*m_\{AB\}\s*=\s*m_\{BC\}\s*=\s*(.+?)\s*\Z", maths[0], re.S)
    if not claim:
        raise AssertionError(f"{maths[0]!r} must read m_{{AB}} = m_{{BC}} = value")
    value = parse_answer(claim.group(1))
    if simplify(value - m_ab) != 0 or simplify(value - m_bc) != 0:
        raise AssertionError(f"claimed gradient {value} is not {m_ab}")
    words = re.sub(r"\$[^$]*\$", lambda m: m.group(0).strip("$"), text)
    if "collinear" not in words or re.search(r"not\s+collinear", words):
        raise AssertionError(f"{text!r} does not conclude that A, B and C are collinear")
    if not re.search(r"B\s+lies on both", words):
        raise AssertionError(f"{text!r} does not state that B is a shared point of AB and BC")


def check_intersection_area(text):
    """2x + y = 10 and 5x - 4y = 12 meet at P and cross the y-axis at A and B. Published: `P = (a, b); \\text{area} = v`.
    Truth: P from solving the pair; A and B from x = 0 in each line; area = 1/2 * AB * (x-coordinate of P)."""
    l1, l2 = Eq(2 * x + y, 10), Eq(5 * x - 4 * y, 12)
    sol = solve([l1, l2], [x, y])
    ya = solve(l1.subs(x, 0), y)[0]
    yb = solve(l2.subs(x, 0), y)[0]
    area = Rational(1, 2) * Abs(ya - yb) * Abs(sol[x])
    first, sep, second = text.strip().strip("$").partition(";")
    if not sep:
        raise AssertionError(f"{text!r}: give P and the area, separated by ;")
    point = parse_point(first)
    if len(point) != 2 or simplify(point[0] - sol[x]) != 0 or simplify(point[1] - sol[y]) != 0:
        raise AssertionError(f"P = {point} is not ({sol[x]}, {sol[y]})")
    if "area" not in second:
        raise AssertionError(f"{second!r} must name the area")
    value = parse_answer(second.split("=")[-1])
    if simplify(value - area) != 0:
        raise AssertionError(f"area {value} is not {area}")


CHECKS = {
    "ex-intersection-area": check_intersection_area,
    "ex-show-collinear": check_show_collinear,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    print(gradient((-7, -6), (-1, 4)), gradient((-1, 4), (2, 9)))
    check_intersection_area("$P = (4, 2); \\text{area} = 26$")
    check_show_collinear("$m_{AB} = m_{BC} = \\frac{5}{3}$, and $B$ lies on both $AB$ and $BC$, so $A$, $B$ and $C$ are collinear.")
    print("ok")
