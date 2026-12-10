"""SymPy assertions for 0606 lesson 14.9 (first and second derivative tests). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: the answers classify stationary points ("$(-3, 86)$ is a maximum point; $(2, -39)$ is a minimum
point", "Minimum point at $x = -4$; maximum point at $x = 2$"), sometimes after constants found from the question.
No declarative kind reads a point together with its nature.

How the truths are built (no answer is typed in). From the curve (or, where the question gives only the gradient,
from dy/dx): the stationary x-values are the real roots of dy/dx in the stated domain; the nature of each comes from
the SIGN OF dy/dx a small step either side (the first derivative test, valid for every case here, including
d2y/dx2 = 0), and wherever d2y/dx2 is non-zero the second derivative test is asserted to agree. A root where dy/dx does
not change sign raises RuntimeError (0606 has no points of inflexion). Constants come from solving the question's
conditions.

Published answers are read segment by segment (split at `;` outside the maths). A classification segment holds one
maths piece, a point `(a, b)` or `x = a`, and exactly one of the words "maximum" / "minimum"; a segment with neither
word (an option such as "no conclusion at $x = 2$") is a wrong classification. Every stationary point the question
asks about must be classified, each exactly once.
"""
import re
import sys
from pathlib import Path

from sympy import Interval, Rational, S, diff, exp, log, oo, simplify, solve, solveset, sqrt, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_assignments, check_rounded, parse_answer, parse_point  # noqa: E402

x, t, a, b, k = symbols("x t a b k", real=True)
STEP = Rational(1, 1000)


# ------------------------------------------------------------------------------------------------ truth machinery

def classify(gradient, var=x, domain=S.Reals, curve=None):
    """[(x, y or None, nature)] for every stationary point, in increasing x. Nature from the sign of the gradient a
    small step either side; the second derivative, where non-zero, must agree."""
    roots = sorted(solveset(gradient, var, domain), key=float)
    out = []
    for root in roots:
        left = gradient.subs(var, root - STEP)
        right = gradient.subs(var, root + STEP)
        if left > 0 and right < 0:
            nature = "maximum"
        elif left < 0 and right > 0:
            nature = "minimum"
        else:
            raise RuntimeError(f"dy/dx does not change sign at {root}")
        second = simplify(diff(gradient, var).subs(var, root))
        if second != 0 and (second < 0) != (nature == "maximum"):
            raise RuntimeError(f"the two tests disagree at {root}")
        y = simplify(curve.subs(var, root)) if curve is not None else None
        out.append((root, y, nature))
    return out


def of_curve(f, var=x, domain=S.Reals):
    return classify(diff(f, var), var, domain, curve=f)


# ------------------------------------------------------------------------------------------------ reading answers

MATH = re.compile(r"\$(.+?)\$", re.S)


def segments(tex):
    """Split at `;` outside $...$; each segment as (prose with maths replaced by §, [maths pieces])."""
    pieces = MATH.findall(tex)
    holed = MATH.sub("§", tex)
    out = []
    for part in holed.split(";"):
        count = part.count("§")
        out.append((part, pieces[:count]))
        pieces = pieces[count:]
    return out


def read_point(piece, var):
    """(x, y) from `(a, b)`, or (x, None) from `x = a`."""
    body = piece.strip()
    if body.replace("\\left", "").lstrip().startswith("("):
        p = parse_point(body)
        if len(p) != 2:
            raise AssertionError(f"{piece!r} is not a point (x, y)")
        return p[0], p[1]
    m = re.match(rf"\s*{var}\s*=\s*(.+)\Z", body, re.S)
    if not m:
        raise AssertionError(f"{piece!r} is neither a point nor `{var} = ...`")
    return parse_answer(m.group(1)), None


def same_classification(segs, truth, var="x", need_y=True):
    """The segments classify exactly the points in `truth`, each once, with the right coordinates and nature."""
    if len(segs) != len(truth):
        raise AssertionError(f"{len(segs)} classification(s) published, {len(truth)} expected")
    remaining = list(truth)
    for prose, maths in segs:
        if len(maths) != 1:
            raise AssertionError(f"{prose!r}: one point per classification")
        words = [w for w in ("maximum", "minimum") if w in prose.lower()]
        if len(words) != 1:
            raise AssertionError(f"{prose!r} does not classify the point as a maximum or a minimum")
        px, py = read_point(maths[0], var)
        if need_y and py is None:
            raise AssertionError(f"{maths[0]!r}: give both coordinates")
        match = next((i for i, (tx, _, _) in enumerate(remaining) if simplify(px - tx) == 0), None)
        if match is None:
            raise AssertionError(f"{var} = {px} is not a stationary point asked about")
        tx, ty, nature = remaining.pop(match)
        if py is not None and simplify(py - ty) != 0:
            raise AssertionError(f"the point at {var} = {tx} has y = {ty}, not {py}")
        if words[0] != nature:
            raise AssertionError(f"{var} = {tx} is a {nature} point, not a {words[0]}")


def curve_answer(truth, var="x", need_y=True):
    return lambda tex: same_classification(segments(tex), truth, var, need_y)


# ------------------------------------------------------------------------------------------------ the questions

def find_ab():
    """y = ax^3 + bx has a stationary point at (1, 4): a, b from dy/dx = 0 and y = 4 at x = 1; nature of (1, 4)."""
    f = a * x**3 + b * x
    sol = solve([diff(f, x).subs(x, 1), f.subs(x, 1) - 4], [a, b], dict=True)
    if len(sol) != 1:
        raise RuntimeError(sol)
    curve = f.subs(sol[0])
    points = [p for p in of_curve(curve) if p[0] == 1]
    return sol[0], points


def check_find_ab(tex):
    sol, points = find_ab()
    segs = segments(tex)
    if len(segs) != 2 or len(segs[0][1]) != 1:
        raise ValueError(f"{tex!r}: give a and b, then the classification, separated by ;")
    check_assignments(segs[0][1][0], {"a": sol[a], "b": sol[b]})
    same_classification(segs[1:], points)


def find_k():
    """y = x^3 + kx^2 + 24x is stationary at x = 2: k from dy/dx = 0 there; the OTHER stationary point, classified."""
    f = x**3 + k * x**2 + 24 * x
    ks = solve(diff(f, x).subs(x, 2), k)
    if len(ks) != 1:
        raise RuntimeError(ks)
    curve = f.subs(k, ks[0])
    others = [p for p in of_curve(curve) if p[0] != 2]
    return ks[0], others


def check_find_k(tex):
    value, others = find_k()
    segs = segments(tex)
    if len(segs) != 2 or len(segs[0][1]) != 1:
        raise ValueError(f"{tex!r}: give k, then the classification, separated by ;")
    check_assignments(segs[0][1][0], {"k": value})
    same_classification(segs[1:], others)


def balloon():
    """h = 40 ln(t + 1) - 4t, 0 <= t <= 30: the stationary t, its nature, and the stationary value of h."""
    h = 40 * log(t + 1) - 4 * t
    points = of_curve(h, t, Interval(0, 30))
    if len(points) != 1:
        raise RuntimeError(points)
    return points[0]


def check_balloon(tex):
    root, value, nature = balloon()
    segs = segments(tex)
    if len(segs) != 2 or len(segs[0][1]) != 1 or len(segs[1][1]) != 1:
        raise ValueError(f"{tex!r}: give `t = ...` with its nature, then the maximum value of h")
    same_classification(segs[:1], [(root, None, nature)], var="t", need_y=False)
    check_rounded(segs[1][1][0], value, sf=3)


CHECKS = {
    "ex-cubic-second": curve_answer(of_curve(2 * x**3 + 3 * x**2 - 36 * x + 5)),
    "check-surd-cubic": curve_answer(of_curve(x**3 + 3 * x**2 - 3 * x), need_y=False),
    "ex-show-root-min": curve_answer(of_curve(2 * sqrt(x) + 8 / x, domain=Interval.open(0, oo))),
    "check-reciprocal-pair": curve_answer(of_curve(4 * x + 25 / x, domain=Interval.open(-oo, 0) | Interval.open(0, oo))),
    "ex-first-exp": curve_answer(of_curve(x**2 * exp(-x))),
    "check-exp-square": curve_answer(of_curve((2 * x - 1) * exp(-x**2)), need_y=False),
    "ex-second-fails": curve_answer(of_curve(5 * x**4 - 2 * x**5)),
    "check-cubed-factor": curve_answer(classify((2 - x) ** 3 * (x + 4)), need_y=False),
    "ex-find-ab-nature": check_find_ab,
    "check-find-k-other": check_find_k,
    "ex-balloon": check_balloon,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    print(of_curve(2 * x**3 + 3 * x**2 - 36 * x + 5))
    print(of_curve(x**3 + 3 * x**2 - 3 * x))
    print(of_curve(2 * sqrt(x) + 8 / x, domain=Interval.open(0, oo)))
    print(of_curve(4 * x + 25 / x, domain=Interval.open(-oo, 0) | Interval.open(0, oo)))
    print(of_curve(x**2 * exp(-x)))
    print(of_curve((2 * x - 1) * exp(-x**2)))
    print(of_curve(5 * x**4 - 2 * x**5))
    print(classify((2 - x) ** 3 * (x + 4)))
    print(find_ab(), find_k(), balloon())
