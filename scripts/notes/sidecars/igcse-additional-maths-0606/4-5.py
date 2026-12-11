"""SymPy assertions for 0606 lesson 4.5 (cubic inequalities). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar:
- a solution set with a single isolated value (`x \\leqslant -\\frac{7}{3} \\text{ or } x = 2`, from a squared factor)
  can't be read by the `inequality` kind, which reads inequality pieces only;
- a two-part answer (the cubic found from its graph, then an inequality) needs each part checked, which no kind does;
- a graph-reading answer (`x < -3.8 \\text{ or } 1.5 < x < 5.3`) has end values read from a grid, so each end value is
  accepted within half a small square (0.1) of the true crossing, written to 1 d.p.

Truths are computed from each question's own cubic and constant (no answer is typed in): solveset for the exact set,
and for a reading the exact real roots of f(x) - d (CRootOf) with the sign tested in every region. For a reading,
the published set must have the same pieces as the true set, the same open/closed ends and the same unbounded ends;
only the finite end values may differ, by at most 0.1.
"""
import re
import sys
from pathlib import Path

from sympy import Eq, FiniteSet, Interval, N, Poly, Rational, S, Union, oo, simplify, solve, solveset, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import keep_constant, parse_answer, parse_set  # noqa: E402

x = symbols("x", real=True)
HALF_SQUARE = Rational(1, 10)  # the grid's small squares are 0.2 wide


def published_set(tex):
    """Union of the pieces joined by \\text{ or }; a piece `x = a` is the single value a."""
    body = tex.strip().strip("$")
    pieces = re.split(r"\\text\{\s*or\s*\}", body)
    parts = []
    for piece in pieces:
        point = re.fullmatch(r"\s*x\s*=\s*(.+?)\s*", piece)
        if point:
            parts.append(FiniteSet(parse_answer(point.group(1))))
        else:
            parts.append(parse_set(piece))
    return Union(*parts)


def components(s):
    parts = list(s.args) if isinstance(s, Union) else [s]
    return sorted(parts, key=lambda p: float(p.inf) if p.inf.is_finite else -1e18)


def exact(relation):
    truth = solveset(relation, x, S.Reals)

    def check(tex):
        got = published_set(tex)
        if got.symmetric_difference(truth) != S.EmptySet:
            raise AssertionError(f"published set {got} is not {truth}")

    return check


def solution_by_roots(relation):
    """The set where relation (polynomial lhs vs constant rhs) holds, built from the exact real roots of lhs - rhs
    (CRootOf) and the sign at a test point in every region and at every root. solveset can't do this for a cubic
    with irrational roots."""
    g = relation.lhs - relation.rhs
    cuts = sorted(set(Poly(g, x).real_roots()), key=lambda r: N(r, 30))
    edges = [-oo] + cuts + [oo]
    parts = []
    for a, b in zip(edges, edges[1:]):
        if a == -oo and b == oo:
            test = 0
        elif a == -oo:
            test = b - 1
        elif b == oo:
            test = a + 1
        else:
            test = (a + b) / 2
        if bool(relation.func(N(g.subs(x, test), 30), 0)):
            parts.append(Interval.open(a, b))
    for r in cuts:
        if bool(relation.func(N(g.subs(x, r), 30) * 0, 0)):  # g(r) = 0 exactly at a root
            parts.append(FiniteSet(r))
    return Union(*parts)


def reading(relation, dp=1):
    truth = solution_by_roots(relation)
    want = components(truth)
    if any(not isinstance(p, Interval) for p in want):
        raise RuntimeError(f"{truth} has an isolated value; a reading check needs intervals")

    def check(tex):
        got = components(published_set(tex))
        if len(got) != len(want) or any(not isinstance(p, Interval) for p in got):
            raise AssertionError(f"{tex!r} has pieces {got}; the solution has {len(want)}: {truth}")
        for g, w in zip(got, want):
            for end_g, end_w, open_g, open_w in ((g.start, w.start, g.left_open, w.left_open),
                                                 (g.end, w.end, g.right_open, w.right_open)):
                if end_w.is_finite != end_g.is_finite:
                    raise AssertionError(f"{g} and {w} differ in which ends are unbounded")
                if not end_w.is_finite:
                    continue
                if abs(N(end_g - end_w, 30)) > HALF_SQUARE:
                    raise AssertionError(f"end value {end_g} is more than 0.1 from the crossing {N(end_w, 6)}")
                if bool(open_g) != bool(open_w):
                    raise AssertionError(f"end value {end_g}: {'strict' if open_w else 'inclusive'} expected")
        for number in re.findall(r"\d+(?:\.\d+)?", tex):
            if not re.fullmatch(r"\d+\.\d{%d}" % dp, number):
                raise AssertionError(f"{number} should be a reading to {dp} d.p.")

    return check


def cubic_from_graph(roots, point, relation):
    """(a) f(x) = k(x - r1)(x - r2)(x - r3) with k fixed by a known point (x, y) on the curve; (b) the solution set of relation(f(x), 0).
    The published answer is two $...$ pieces: `f(x) = ...` (any equivalent form) and the solution set."""
    k = symbols("k")
    shape = (x - roots[0]) * (x - roots[1]) * (x - roots[2])
    k_value = solve(Eq(k * shape.subs(x, point[0]), point[1]), k)[0]
    f_true = k_value * shape
    set_true = solveset(relation(f_true, 0), x, S.Reals)

    def check(tex):
        parts = re.findall(r"\$([^$]+)\$", tex)
        if len(parts) != 2:
            raise AssertionError(f"{tex!r} should have two parts, f(x) and the solution set")
        if not re.match(r"\s*\\mathrm\{f\}\(x\)\s*=", parts[0]):
            raise AssertionError(f"part (a) {parts[0]!r} should give f(x) = ...")
        with keep_constant():
            f_pub = parse_answer(parts[0])
        if simplify(f_pub.subs("x", x) - f_true) != 0:
            raise AssertionError(f"part (a) {f_pub} is not {f_true}")
        got = published_set(parts[1])
        if got.symmetric_difference(set_true) != S.EmptySet:
            raise AssertionError(f"part (b) {got} is not {set_true}")

    return check


F = (x + 4) * (x - 2) * (x - 5)  # the curve drawn on the grid (figure 4-5-line-grid)

CHECKS = {
    "check-repeated-root": exact((x - 2) ** 2 * (3 * x + 7) <= 0),
    "ex-read-line-ten": reading(F < 10),
    "ex-graph-to-cubic": cubic_from_graph((-5, 1, 4), (5, -10), lambda a, b: a > b),
    "check-line-once": reading(F > -20),
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    for rel in ((x - 2) ** 2 * (3 * x + 7) <= 0, F < 10, F > -20):
        print(rel, solveset(rel, x, S.Reals))
