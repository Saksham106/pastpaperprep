"""SymPy assertions for 0606 lesson 4.4 (cubic and modulus graph sketches). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: a sketch answer is described by its key features, and no declarative kind reads them. The answer is
prose with maths pieces, for example

    Positive cubic; crosses the $x$-axis at $(-2, 0)$, $(1, 0)$ and $\\left(\\frac{7}{2}, 0\\right)$;
    meets the $y$-axis at $(0, 14)$

or, for y = |f(x)|,

    On or above the $x$-axis; sharp corners on the $x$-axis at $(-1, 0)$; touches the $x$-axis at $(3, 0)$;
    meets the $y$-axis at $(0, 9)$

Every feature is computed from the question's own cubic (no answer is typed in):
- the shape word from the sign of the leading coefficient (Poly(f).LC());
- "crosses" holds exactly the real roots of odd multiplicity, "touches" exactly those of even multiplicity (sympy
  roots() with multiplicities); for |f| a crossing root becomes a sharp corner, so "sharp corners" holds the odd ones;
- the y-intercept is f(0), or |f(0)| for the modulus graph;
- each list must be in increasing order of x, and every maths piece in the answer must be accounted for.
"""
import re
import sys
from pathlib import Path

from sympy import Abs, Poly, roots, simplify, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_point  # noqa: E402

x = symbols("x")

LABELS = {
    "crosses": r"crosses the \$x\$-axis at",
    "touches": r"touches the \$x\$-axis at",
    "corners": r"sharp corners on the \$x\$-axis at",
    "y": r"meets the \$y\$-axis at",
}
POINTS = r"((?:\$[^$]+\$)(?:(?:,\s*|\s+and\s+)\$[^$]+\$)*)"


def point_list(text, label):
    m = re.search(LABELS[label] + r"\s+" + POINTS, text)
    if not m:
        return None
    return re.findall(r"\$([^$]+)\$", m.group(1))


def same_points(published, truth_xs, what):
    """Published points (a, 0) in the written order equal the true x-values in increasing order."""
    if len(published) != len(truth_xs):
        raise AssertionError(f"{what}: {len(truth_xs)} point(s) expected at x = {truth_xs}, got {published}")
    for piece, want in zip(published, truth_xs):
        got = parse_point(piece)
        if len(got) != 2 or simplify(got[0] - want) != 0 or simplify(got[1]) != 0:
            raise AssertionError(f"{what}: expected ({want}, 0), got {piece!r}")


def features(f, modulus):
    poly = Poly(f, x)
    if poly.degree() != 3:
        raise RuntimeError(f"{f} is not a cubic")
    found = roots(poly)
    if sum(found.values()) != 3 or any(not r.is_real for r in found):
        raise RuntimeError(f"{f} is not a product of three real linear factors")
    odd = sorted((r for r, m in found.items() if m % 2 == 1), key=float)
    even = sorted((r for r, m in found.items() if m % 2 == 0), key=float)
    y0 = f.subs(x, 0)
    return poly.LC(), odd, even, (Abs(y0) if modulus else y0)


def sketch(f, modulus=False):
    lc, odd, even, y0 = features(f, modulus)

    def check(tex):
        used = 0
        if modulus:
            if not tex.startswith("On or above the $x$-axis"):
                raise AssertionError(f"{tex!r}: the graph of y = |f(x)| is on or above the x-axis")
            used += 1
            if re.search(r"(positive|negative) cubic", tex, re.I):
                raise AssertionError("a modulus graph is not described as a positive or negative cubic")
        else:
            m = re.match(r"(Positive|Negative) cubic", tex)
            if not m:
                raise ValueError(f"{tex!r} should start with the shape")
            want = "Positive" if lc > 0 else "Negative"
            if m.group(1) != want:
                raise AssertionError(f"the leading coefficient is {lc}, so it is a {want.lower()} cubic")
        cross_label = "corners" if modulus else "crosses"
        wrong_label = "crosses" if modulus else "corners"
        if point_list(tex, wrong_label) is not None:
            raise AssertionError(f"{tex!r}: use '{LABELS[cross_label]}' here")
        for label, truth in ((cross_label, odd), ("touches", even)):
            published = point_list(tex, label)
            if not truth:
                if published is not None:
                    raise AssertionError(f"{label}: there are no such points, got {published}")
                continue
            if published is None:
                raise AssertionError(f"{tex!r}: the {label} points at x = {truth} are missing")
            same_points(published, truth, label)
            used += 1 + len(published)  # the $x$ in the label, then each point
        published = point_list(tex, "y")
        if published is None or len(published) != 1:
            raise AssertionError(f"{tex!r}: give the one y-intercept")
        got = parse_point(published[0])
        if len(got) != 2 or simplify(got[0]) != 0 or simplify(got[1] - y0) != 0:
            raise AssertionError(f"the y-intercept is (0, {y0}), not {published[0]}")
        used += 2
        total = len(re.findall(r"\$[^$]+\$", tex))
        if total != used:
            raise ValueError(f"{tex!r}: {total} maths pieces, {used} expected")

    return check


CHECKS = {
    "ex-positive-cubic": sketch((x + 2) * (x - 1) * (2 * x - 7)),
    "ex-negative-cubic": sketch((3 - 2 * x) * (x + 1) * (x + 5)),
    "check-two-minus-factors": sketch((2 - x) * (5 - x) * (2 * x + 1)),
    "ex-repeated-factor": sketch((x + 3) ** 2 * (x - 2)),
    "ex-modulus-cubic": sketch((x + 2) * (x - 1) * (2 * x - 7), modulus=True),
    "ex-modulus-origin": sketch(x * (x + 4) * (3 - 2 * x), modulus=True),
    "check-modulus-repeated": sketch((x + 1) * (x - 3) ** 2, modulus=True),
    "check-modulus-reflected-touch": sketch((2 * x - 1) * (x + 6) ** 2, modulus=True),
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    for f in ((x + 2) * (x - 1) * (2 * x - 7), (3 - 2 * x) * (x + 1) * (x + 5), (2 - x) * (5 - x) * (2 * x + 1),
              (x + 3) ** 2 * (x - 2), x * (x + 4) * (3 - 2 * x), (x + 1) * (x - 3) ** 2):
        print(f, features(f, False), features(f, True)[3])
