"""SymPy assertions for 0606 lesson 8.4 (intersections of two circles). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: these example answers have several parts of different kinds (a chord equation plus a surd length; a
distance and a radius difference plus the conclusion in words; values of k plus a point; an exact angle, a surd
length and a rounded perimeter). No single verify kind reads those, so each answer is split into its $...$ pieces and
every piece is checked; the words are checked against the case the numbers put the circles in.

How the truths are built (no final answer is typed in):
  - centres and radii come from the general form x^2 + y^2 + 2gx + 2fy + c = 0 (centre (-g, -f), r^2 = g^2 + f^2 - c),
    and each circle is rebuilt from them as a cross-check;
  - a common chord is the difference of the two equations; its length is the distance between the two solutions
    of the circles solved together;
  - the case (two points, touch externally, touch internally, apart, one inside) comes from comparing d with
    r1 + r2 and |r1 - r2|, and is cross-checked by counting the real solutions of the two circles together;
  - a point of contact is the single real solution of the two circles together;
  - values of k come from solving d = r1 + r2 and d = |r1 - r2| for k (real roots only);
  - the overlap diagram uses the cosine rule for the angles at the centres and arc length r * angle.
"""
import re
import sys
from pathlib import Path

from sympy import Eq, N, Poly, Rational, S, acos, expand, simplify, solve, sqrt, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_rounded, check_same_equation, parse_answer, parse_point  # noqa: E402

x, y, k = symbols("x y k")


# ------------------------------------------------------------------------------------------------ truth machinery

def centre_radius2(circle):
    """(centre, r^2) of x^2 + y^2 + 2gx + 2fy + c (x^2 and y^2 coefficients must be 1)."""
    p = Poly(expand(circle), x, y)
    if p.coeff_monomial(x**2) != 1 or p.coeff_monomial(y**2) != 1:
        raise RuntimeError("divide the circle through first")
    g, f, c = p.coeff_monomial(x) / 2, p.coeff_monomial(y) / 2, p.coeff_monomial(1)
    centre, r2 = (-g, -f), g**2 + f**2 - c
    if expand((x - centre[0]) ** 2 + (y - centre[1]) ** 2 - r2 - circle) != 0:
        raise RuntimeError("centre or radius misread")
    return centre, r2


def real_meets(c1, c2):
    return [s for s in solve([c1, c2], [x, y], dict=True) if s[x].is_real and s[y].is_real]


def case_of(c1, c2):
    """'two', 'outside-touch', 'inside-touch', 'apart' or 'inside', from d against r1 + r2 and |r1 - r2|."""
    (a1, b1), r1s = centre_radius2(c1)
    (a2, b2), r2s = centre_radius2(c2)
    r1, r2 = sqrt(r1s), sqrt(r2s)
    d = sqrt((a1 - a2) ** 2 + (b1 - b2) ** 2)
    if simplify(d - (r1 + r2)) == 0:
        case = "outside-touch"
    elif simplify(d - abs(r1 - r2)) == 0:
        case = "inside-touch"
    elif N(d) > N(r1 + r2):
        case = "apart"
    elif N(d) < N(abs(r1 - r2)):
        case = "inside"
    else:
        case = "two"
    count = len(real_meets(c1, c2))
    if count != {"two": 2, "outside-touch": 1, "inside-touch": 1, "apart": 0, "inside": 0}[case]:
        raise RuntimeError("distance test and algebra disagree")
    return case, d, r1, r2


def ex_chord_length():
    c1 = x**2 + y**2 - 8 * x - 2 * y + 1
    c2 = x**2 + y**2 + 10 * x - 8 * y - 5
    chord = expand(c2 - c1)
    pts = real_meets(c1, c2)
    if len(pts) != 2:
        raise RuntimeError("the circles should cross twice")
    length = sqrt((pts[0][x] - pts[1][x]) ** 2 + (pts[0][y] - pts[1][y]) ** 2)
    return chord, simplify(length)


def ex_one_inside():
    c1 = x**2 + y**2 - 6 * x + 2 * y - 26
    c2 = x**2 + y**2 - 8 * x - 2 * y + 13
    case, d, r1, r2 = case_of(c1, c2)
    return case, d, abs(r1 - r2)


def ex_touch_inside():
    c1 = x**2 + y**2 - 2 * y - 48
    c2 = x**2 + y**2 - 6 * x - 10 * y + 30
    case, d, r1, r2 = case_of(c1, c2)
    contact = real_meets(c1, c2)[0]
    return case, d, abs(r1 - r2), (contact[x], contact[y])


def ex_touch_k():
    c1 = expand((x - 1) ** 2 + (y - 2) ** 2 - 9)
    c2 = x**2 + y**2 - 2 * k * x - 12 * y + k**2 + 32
    (a1, b1), r1s = centre_radius2(c1)
    p = Poly(expand(c2), x, y)
    a2, b2 = -p.coeff_monomial(x) / 2, -p.coeff_monomial(y) / 2
    r2s = expand(a2**2 + b2**2 - p.coeff_monomial(1))
    d2 = (a1 - a2) ** 2 + (b1 - b2) ** 2
    r1, r2 = sqrt(r1s), sqrt(r2s)
    ks = [v for v in solve(Eq(d2, (r1 + r2) ** 2), k) + solve(Eq(d2, (r1 - r2) ** 2), k) if v.is_real]
    ks = sorted(set(ks))
    positive = [v for v in ks if v > 0]
    if len(positive) != 1:
        raise RuntimeError("expected one positive k")
    meets = real_meets(c1, c2.subs(k, positive[0]))
    if len(meets) != 1:
        raise RuntimeError("not touching")
    return ks, (meets[0][x], meets[0][y])


def ex_overlap():
    ra, rb, ab = 5, 7, 8
    pab = acos(Rational(ra**2 + ab**2 - rb**2, 2 * ra * ab))
    pba = acos(Rational(rb**2 + ab**2 - ra**2, 2 * rb * ab))
    paq, pbq = 2 * pab, 2 * pba
    pq = 2 * ra * sqrt(1 - Rational(ra**2 + ab**2 - rb**2, 2 * ra * ab) ** 2)  # 2 * AP * sin(PAB)
    perimeter = ra * paq + rb * pbq
    return paq, simplify(pq), perimeter


# ------------------------------------------------------------------------------------------------ reading answers

def pieces(tex):
    found = re.findall(r"\$(.+?)\$", tex, re.S)
    if not found:
        raise ValueError(f"no maths in {tex!r}")
    return found


def words(tex):
    return re.sub(r"\$(.+?)\$", " ", tex, flags=re.S).lower()


def strip_unit(piece, unit="cm"):
    found = re.search(r"\\text\{\s*" + unit + r"\s*\}\s*$", piece)
    if not found:
        raise AssertionError(f"{piece!r} needs the unit {unit}")
    return piece[: found.start()].strip()


def same(piece, truth, name):
    if simplify(parse_answer(piece) - truth) != 0:
        raise AssertionError(f"{piece!r} is not {name} = {truth}")


def named(piece, name):
    if not piece.replace(" ", "").startswith(name):
        raise AssertionError(f"{piece!r} must start {name}")


CASE_WORDS = {
    "two": (["two points"], ["touch", "do not meet", "inside", "outside"]),
    "outside-touch": (["touch", "externally"], ["internally", "do not meet", "two points"]),
    "inside-touch": (["touch", "internally"], ["externally", "do not meet", "two points"]),
    "apart": (["do not meet", "outside"], ["touch", "inside", "two points"]),
    "inside": (["do not meet", "inside"], ["touch", "outside", "two points"]),
}


def check_case_words(tex, case):
    text = words(tex)
    need, refuse = CASE_WORDS[case]
    for phrase in need:
        if phrase not in text:
            raise AssertionError(f"{tex!r} must say {phrase!r}")
    for phrase in refuse:
        if phrase in text:
            raise AssertionError(f"{tex!r} must not say {phrase!r}")


def check_chord_length(tex):
    chord, length = ex_chord_length()
    maths = pieces(tex)
    if len(maths) != 2:
        raise AssertionError(f"{tex!r} needs the chord and its length")
    check_same_equation(maths[0], chord)
    same(maths[1], length, "length")


def check_one_inside(tex):
    case, d, diff = ex_one_inside()
    maths = pieces(tex)
    if len(maths) != 3:
        raise AssertionError(f"{tex!r} needs d, r_1 - r_2 and the comparison")
    named(maths[0], "d=")
    same(maths[0], d, "d")
    named(maths[1], "r_1-r_2=")
    same(maths[1], diff, "r1 - r2")
    if maths[2].replace(" ", "") != "d<r_1-r_2":
        raise AssertionError(f"{maths[2]!r} must be the comparison d < r_1 - r_2")
    if not N(d) < N(diff):
        raise RuntimeError("comparison is false")
    check_case_words(tex, case)


def check_touch_inside(tex):
    case, d, diff, contact = ex_touch_inside()
    maths = pieces(tex)
    if len(maths) != 3:
        raise AssertionError(f"{tex!r} needs d, r_1 - r_2 and the point")
    named(maths[0], "d=")
    same(maths[0], d, "d")
    named(maths[1], "r_1-r_2=")
    same(maths[1], diff, "r1 - r2")
    got = parse_point(maths[2])
    if len(got) != 2 or any(simplify(g - w) != 0 for g, w in zip(got, contact)):
        raise AssertionError(f"{maths[2]!r} is not {contact}")
    check_case_words(tex, case)


def check_touch_k(tex):
    ks, contact = ex_touch_k()
    maths = pieces(tex)
    if len(maths) != 2:
        raise AssertionError(f"{tex!r} needs the values of k and the point")
    parts = re.split(r"\\text\{\s*or\s*\}", maths[0])
    got = []
    for part in parts:
        named(part.strip(), "k=")
        got.append(parse_answer(part))
    if len(got) != len(ks) or any(simplify(g - w) != 0 for g, w in zip(got, ks)):
        raise AssertionError(f"{maths[0]!r} is not k = {ks} in increasing order")
    point = parse_point(maths[1])
    if len(point) != 2 or any(simplify(g - w) != 0 for g, w in zip(point, contact)):
        raise AssertionError(f"{maths[1]!r} is not {contact}")


def check_overlap(tex):
    paq, pq, perimeter = ex_overlap()
    maths = pieces(tex)
    if len(maths) != 3:
        raise AssertionError(f"{tex!r} needs angle PAQ, PQ and the perimeter")
    named(maths[0], "\\anglePAQ=")
    if "\\approx" in maths[0]:
        raise AssertionError("angle PAQ is asked exactly")
    same(maths[0], paq, "angle PAQ")
    named(maths[1], "PQ=")
    same(strip_unit(maths[1]), pq, "PQ")
    check_rounded(strip_unit(maths[2]), perimeter, sf=3)


# ------------------------------------------------------------------------------------------------ the checks

CHECKS = {
    "ex-chord-length": check_chord_length,
    "ex-one-inside": check_one_inside,
    "ex-touch-inside": check_touch_inside,
    "ex-touch-k": check_touch_k,
    "ex-overlap": check_overlap,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if callable(fn) and name.startswith("ex_") and fn.__code__.co_argcount == 0:
            print(name, fn())
