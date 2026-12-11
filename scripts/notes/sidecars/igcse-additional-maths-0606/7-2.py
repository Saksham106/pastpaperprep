"""SymPy assertions for 0606 lesson 7.2 (parallel and perpendicular lines). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: ex-show-rectangle is a "show that" whose published answer is the reasoning: two pairs of equal
gradients (opposite sides parallel), a product of -1 (a right angle) and the conclusion. No declarative kind checks
claimed gradients against the coordinates together with the conclusion.
"""
import re
import sys
from pathlib import Path

from sympy import Rational, simplify

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer  # noqa: E402

VERTICES = {"A": (-4, -1), "B": (-2, 4), "C": (3, 2), "D": (1, -3)}


def gradient(p, q):
    """Gradient of the line through p and q, from the coordinates (raises on a vertical line)."""
    if q[0] == p[0]:
        raise RuntimeError("vertical line: no gradient")
    return Rational(q[1] - p[1], q[0] - p[0])


def side(name):
    return gradient(VERTICES[name[0]], VERTICES[name[1]])


def check_show_rectangle(text):
    """A(-4, -1), B(-2, 4), C(3, 2), D(1, -3). The published answer must claim m_AB = m_DC = v1 and m_BC = m_AD = v2
    (each value equal to both gradients computed from the coordinates), claim v1 x v2 = -1 with values equal to the
    gradients of AB and BC, and conclude that ABCD is a rectangle. The truth itself is checked first: AB || DC,
    BC || AD and m_AB * m_BC = -1, so the "show that" is true."""
    if side("AB") != side("DC") or side("BC") != side("AD") or side("AB") * side("BC") != -1:
        raise RuntimeError("ABCD is not a rectangle")
    maths = re.findall(r"\$([^$]+)\$", text)
    pairs = set()
    product_ok = False
    for piece in maths:
        claim = re.match(r"\s*m_\{([A-D]{2})\}\s*=\s*m_\{([A-D]{2})\}\s*=\s*(.+?)\s*\Z", piece, re.S)
        if claim:
            first, second, value = claim.group(1), claim.group(2), parse_answer(claim.group(3))
            for name in (first, second):
                if simplify(value - side(name)) != 0:
                    raise AssertionError(f"claimed gradient {value} is not m_{name} = {side(name)}")
            pairs.add(frozenset((first, second)))
            continue
        product = re.match(r"\s*(.+?)\s*\\times\s*(.+?)\s*=\s*(.+?)\s*\Z", piece, re.S)
        if product:
            left, right, result = (parse_answer(product.group(i)) for i in (1, 2, 3))
            if simplify(left * right - result) != 0 or result != -1:
                raise AssertionError(f"{piece!r} is not a true product equal to -1")
            if {simplify(left), simplify(right)} != {side("AB"), side("BC")}:
                raise AssertionError(f"{piece!r} does not multiply the gradients of AB and BC")
            product_ok = True
    if pairs != {frozenset(("AB", "DC")), frozenset(("BC", "AD"))}:
        raise AssertionError(f"{text!r} must claim m_AB = m_DC and m_BC = m_AD")
    if not product_ok:
        raise AssertionError(f"{text!r} must show the product of the gradients of AB and BC is -1")
    words = re.sub(r"\$[^$]*\$", " ", text)
    if "rectangle" not in words or re.search(r"not\s+a\s+rectangle", words):
        raise AssertionError(f"{text!r} does not conclude that ABCD is a rectangle")
    if "parallel" not in words or "perpendicular" not in words:
        raise AssertionError(f"{text!r} must say which sides are parallel and which are perpendicular")


CHECKS = {
    "ex-show-rectangle": check_show_rectangle,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    print({name: side(name) for name in ("AB", "BC", "DC", "AD")})
    check_show_rectangle(
        "$m_{AB} = m_{DC} = \\frac{5}{2}$ and $m_{BC} = m_{AD} = -\\frac{2}{5}$, so both pairs of opposite sides are "
        "parallel. $\\frac{5}{2} \\times \\left(-\\frac{2}{5}\\right) = -1$, so $AB$ is perpendicular to $BC$. "
        "A parallelogram with a right angle is a rectangle, so $ABCD$ is a rectangle."
    )
    for wrong in (
        "$m_{AB} = m_{DC} = \\frac{2}{5}$ and $m_{BC} = m_{AD} = -\\frac{2}{5}$, parallel. $\\frac{5}{2} \\times \\left(-\\frac{2}{5}\\right) = -1$, perpendicular, so $ABCD$ is a rectangle.",
        "$m_{AB} = m_{DC} = \\frac{5}{2}$ and $m_{BC} = m_{AD} = -\\frac{2}{5}$, so parallel and perpendicular, so $ABCD$ is a rectangle.",
    ):
        try:
            check_show_rectangle(wrong)
        except AssertionError as error:
            print("rejected:", error)
        else:
            raise SystemExit("a wrong answer passed")
    print("ok")
