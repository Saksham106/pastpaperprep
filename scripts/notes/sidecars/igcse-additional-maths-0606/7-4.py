"""SymPy assertions for 0606 lesson 7.4 (transformations to straight-line form). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, or every option of a
multiple-choice check (the correct one must pass, each distractor must raise AssertionError).

Why a sidecar:
- Multi-part answers ("(a) ...; (b) ...; (c) ..."): an equation for y plus the values of x where it holds, a
  show-that with its gradient and intercept plus constants plus a value, and a data question with plotted points,
  graph estimates and a reading. No declarative kind reads several parts.
- Named rounded values ("A \\approx 148, b \\approx 0.549"): `assignments` is exact only.
- Choosing an axis quantity: the published Y must make the relationship linear in X = x^2.

Every truth is computed from the question's own data: gradients from the two given points, intercepts by
substitution, y by solving the line for y, the valid x by solveset, and the data estimates from a least-squares line
of lg R against t (a ruled line of best fit is an estimate of it).
"""
import math
import re
import sys
from pathlib import Path

from sympy import N, Eq, Rational, S, Symbol, diff, exp, log, simplify, solve, solveset, sqrt, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_rounded, check_same_equation, check_same_set, parse_answer, parse_assignments, parse_equation  # noqa: E402

x, y = symbols("x y")
A, B = symbols("A B")
xr = symbols("x", real=True)


def parts(text, labels):
    """{label: text of that part} for '(a) ...; (b) ...'; every label must be present, in order."""
    found = {}
    pieces = re.split(r"\((%s)\)" % "|".join(labels), text)
    for i in range(1, len(pieces), 2):
        found[pieces[i]] = pieces[i + 1].strip().rstrip(";").strip()
    if list(found) != list(labels):
        raise AssertionError(f"the answer must have parts {labels}, got {list(found)}")
    return found


def maths(piece):
    """The $...$ blocks of a piece of text."""
    return re.findall(r"\$([^$]+)\$", piece)


def line_through(p, q):
    (x1, y1), (x2, y2) = [(Rational(str(a)), Rational(str(b))) for a, b in (p, q)]
    m = (y2 - y1) / (x2 - x1)
    return m, y1 - m * x1


def named_rounded(tex, truths, **precision):
    """'A \\approx 148, \\; b \\approx 0.549': each named value rounded as required; the names must match."""
    pieces = [p.strip() for p in re.split(r",\s*(?:\\;)?", tex) if p.strip()]
    got = {}
    for piece in pieces:
        m = re.match(r"([A-Za-z])\s*(\\approx|=)", piece)
        if not m:
            raise AssertionError(f"{piece!r} does not name its unknown")
        got[m.group(1)] = piece
    if set(got) != set(truths):
        raise AssertionError(f"published names {sorted(got)} are not {sorted(truths)}")
    for name, truth in truths.items():
        check_rounded(got[name], truth, **precision.get(name, {"sf": 3}))


def one_sf(tex, truths):
    """'A \\approx 80, \\; b \\approx 0.7': each named value equals its truth rounded to 1 significant figure
    (a trailing zero such as the 0 of 80 is a place holder, so check_rounded's figure count can't be used)."""
    pieces = [p.strip() for p in re.split(r",\s*(?:\\;)?", tex) if p.strip()]
    got = {}
    for piece in pieces:
        m = re.fullmatch(r"([A-Za-z])\s*\\approx\s*(-?\d+(?:\.\d+)?)", piece)
        if not m:
            raise AssertionError(f"{piece!r} is not 'name \\approx number'")
        got[m.group(1)] = float(m.group(2))
    if set(got) != set(truths):
        raise AssertionError(f"published names {sorted(got)} are not {sorted(truths)}")
    for name, truth in truths.items():
        expected = float(f"{truth:.1g}")
        if got[name] != expected:
            raise AssertionError(f"{name} to 1 s.f. is {expected}, not {got[name]}")


# ------------------------------------------------------------------------------------------------ before-undo-lg

def undo_lg(text):
    """lg y = 3 - 2x: the published 'y = ...' must equal the solved formula (exponentials compared at sample points,
    40 digits, because simplify can't always match 10^(3-2x) with 1000 e^(-x ln 100))."""
    (tex,) = maths(text)
    if not re.match(r"\s*y\s*=", tex):
        raise AssertionError(f"{tex!r} does not give y")
    published = parse_answer(tex)
    published = published.subs({s: xr for s in published.free_symbols if s.name == "x"})
    truths = solve(Eq(log(y, 10), 3 - 2 * xr), y)
    if len(truths) != 1:
        raise RuntimeError(f"expected one formula for y, got {truths}")
    for point in (Rational(-1, 3), 0, Rational(1, 2), Rational(7, 5), 3):
        got, want = N(published.subs(xr, point), 40), N(truths[0].subs(xr, point), 40)
        if abs(got - want) > abs(want) * Rational(1, 10**30):
            raise AssertionError(f"at x = {point}, y is {want}, not {got}")


# ------------------------------------------------------------------------------------------------ ex-e2y-x

def e2y_line(text):
    """e^{2y} against x through (0.5, 7.5) and (2, 3): (a) y in terms of x, (b) where y exists."""
    m, c = line_through((0.5, 7.5), (2, 3))
    solutions = solve(Eq(exp(2 * y), m * x + c), y)
    # Keep the formula that is real where the line is positive (x = 0 lies there: the intercept 9 > 0).
    real = [s for s in solutions if s.subs(x, 0).is_real]
    if len(real) != 1:
        raise RuntimeError(f"expected one real formula for y, got {solutions}")
    found = parts(text, ["a", "b"])
    (eq_a,) = maths(found["a"])
    check_same_equation(eq_a, Eq(y, real[0]))
    (set_b,) = maths(found["b"])
    check_same_set(set_b, solveset(m * xr + c > 0, xr, S.Reals), "x")


# ------------------------------------------------------------------------------------------------ ex-exponential-ln

def exponential_ln(text):
    """y = A b^x, ln y against x through (2, 3.8) and (6, 1.4): A and b to 3 s.f."""
    m, c = line_through((2, 3.8), (6, 1.4))
    (tex,) = maths(text)
    named_rounded(tex, {"A": exp(c), "b": exp(m)})


# ------------------------------------------------------------------------------------------------ ex-count-rate

T_DATA = [1, 2, 3, 4, 5]
R_DATA = [56.0, 39.2, 27.4, 19.2, 13.4]


def best_fit():
    lg = [math.log10(r) for r in R_DATA]
    mt, ml = sum(T_DATA) / 5, sum(lg) / 5
    grad = sum((a - mt) * (b - ml) for a, b in zip(T_DATA, lg)) / sum((a - mt) ** 2 for a in T_DATA)
    return grad, ml - grad * mt


def count_rate(text):
    """(a) the plotted points (t, lg R) to 2 d.p.; (b) A, b to 1 s.f. from the line; (c) t when R = 20, 1 d.p."""
    found = parts(text, ["a", "b", "c"])
    points = re.findall(r"\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)", found["a"])
    expected = [(str(t), f"{math.log10(r):.2f}") for t, r in zip(T_DATA, R_DATA)]
    if points != expected:
        raise AssertionError(f"plotted points {points} are not {expected}")
    if "ruled" not in found["a"] or "line" not in found["a"]:
        raise AssertionError("part (a) must say the points lie on one ruled line")
    grad, icpt = best_fit()
    (tex_b,) = maths(found["b"])
    one_sf(tex_b, {"A": 10 ** icpt, "b": 10 ** grad})
    (tex_c,) = maths(found["c"])
    check_rounded(tex_c, Rational((math.log10(20) - icpt) / grad), dp=1)


# ------------------------------------------------------------------------------------------------ ex-y-over-x

def y_over_x(text):
    """y = Ax^2 + Bx: (a) y/x = Ax + B with gradient A and intercept B; (b) A, B from (1, 7) and (4, -2); (c) y at x = 2."""
    found = parts(text, ["a", "b", "c"])
    tex_a = maths(found["a"])
    if len(tex_a) != 3:
        raise AssertionError("part (a) needs the equation, the gradient and the intercept")
    lhs, rhs = tex_a[0].split("=")
    left, right = parse_answer(lhs), parse_answer(rhs)
    if left.free_symbols - {x, y} or not left.has(y):
        raise AssertionError(f"the plotted quantity {lhs!r} must use only x and y")
    if right.free_symbols - {x, A, B}:
        raise AssertionError(f"{rhs!r} must use only x, A and B")
    # The published line must be the relationship itself, rearranged.
    if simplify(left.subs(y, A * x**2 + B * x) - right) != 0:
        raise AssertionError(f"{tex_a[0]!r} is not y = Ax^2 + Bx rearranged")
    if simplify(diff(right, x, 2)) != 0 or diff(right, x).has(x):
        raise AssertionError(f"{rhs!r} is not linear in x")
    if simplify(parse_answer(tex_a[1]) - diff(right, x)) != 0:
        raise AssertionError(f"the gradient is {diff(right, x)}, not {tex_a[1]}")
    if simplify(parse_answer(tex_a[2]) - right.subs(x, 0)) != 0:
        raise AssertionError(f"the intercept is {right.subs(x, 0)}, not {tex_a[2]}")
    m, c = line_through((1, 7), (4, -2))
    (tex_b,) = maths(found["b"])
    published = parse_assignments(tex_b)
    if set(published) != {"A", "B"} or simplify(published["A"] - m) != 0 or simplify(published["B"] - c) != 0:
        raise AssertionError(f"A and B are {m} and {c}, not {published}")
    (tex_c,) = maths(found["c"])
    if simplify(parse_answer(tex_c) - (m * 2**2 + c * 2)) != 0:
        raise AssertionError(f"y at x = 2 is {m * 4 + c * 2}, not {tex_c}")


# ------------------------------------------------------------------------------------------------ check-choose-y

def choose_y(text):
    """y = A/x + Bx: the published Y, with y substituted, must be linear (and not constant) in X = x^2."""
    (tex,) = maths(text)
    Y = parse_answer(tex)
    if Y.free_symbols - {x, y} or not Y.has(y):
        raise AssertionError(f"{tex!r} must be a quantity in x and y")
    X = Symbol("X", positive=True)
    in_X = simplify(Y.subs(y, A / x + B * x).subs(x, sqrt(X)))
    slope = simplify(diff(in_X, X))
    if slope.has(X) or slope == 0:
        raise AssertionError(f"{tex!r} against x^2 is not a straight line ({in_X})")


CHECKS = {
    "before-undo-lg": undo_lg,
    "ex-e2y-x": e2y_line,
    "ex-exponential-ln": exponential_ln,
    "ex-count-rate": count_rate,
    "ex-y-over-x": y_over_x,
    "check-choose-y": choose_y,
}
NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    print(line_through((0.5, 7.5), (2, 3)), line_through((2, 3.8), (6, 1.4)), best_fit())
