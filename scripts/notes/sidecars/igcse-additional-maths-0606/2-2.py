"""SymPy assertions for 0606 lesson 2.2 (quadratic graphs and range). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: two kinds of answer here have no declarative kind.
- A range written in function notation, such as `-3 \\leqslant \\mathrm{f}(x) \\leqslant 13`. The `inequality` kind
  reads only a bare variable, and this lesson teaches writing the range in terms of f(x) (syllabus note 2.2-n1), so an
  answer in terms of x must FAIL. The published range must name the question's function letter; it is then read as a
  set of y-values and compared with the image of the question's domain under the question's function (SymPy imageset).
- A sketch described by its key features: the kind of turning point and its coordinates, the y-intercept, and every
  x-intercept (or "no x-intercepts"). Each is computed from the question's own quadratic: the vertex from f'(x) = 0,
  its nature from the sign of f'', the y-intercept as f(0), the x-intercepts as the real roots of f(x) = 0.
  A "show that" piece must equal the question's quadratic and be in completed-square form, and end at the given form.
"""
import re
import sys
from pathlib import Path

from sympy import EmptySet, Interval, Lambda, S, diff, expand, imageset, preorder_traversal, Pow, simplify, solve, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer, parse_point, parse_set  # noqa: E402

x = symbols("x")


# ------------------------------------------------------------------------------------------------ helpers

def pieces(tex):
    found = re.findall(r"\$(.+?)\$", tex, re.S)
    if not found:
        raise ValueError(f"no maths in {tex!r}")
    return found


def same_value(published, truth, what):
    value = parse_answer(published)
    value = value.subs({s: x for s in value.free_symbols if s.name == "x"})
    if simplify(value - truth) != 0:
        raise AssertionError(f"{what} is {truth}, not {published}")


def same_point(published, truth, what):
    point = parse_point(published)
    if len(point) != 2 or any(simplify(p - t) != 0 for p, t in zip(point, truth)):
        raise AssertionError(f"{what} is {truth}, not {published}")


def turning(f):
    """(x of the vertex, f there, 'maximum' or 'minimum') from f' = 0 and the sign of f''."""
    roots = solve(diff(f, x), x)
    if len(roots) != 1 or diff(f, x, 2) == 0:
        raise RuntimeError(f"{f} is not a quadratic")
    x0 = roots[0]
    return x0, simplify(f.subs(x, x0)), ("minimum" if diff(f, x, 2) > 0 else "maximum")


# ------------------------------------------------------------------------------------------------ ranges

def read_range(piece, letter):
    """A range in terms of letter(x): the letter must be there, and no bare x may remain once it is replaced."""
    pattern = r"\\mathrm\{" + letter + r"\}\(x\)"
    if not re.search(pattern, piece):
        raise AssertionError(f"{piece!r}: a range is written in terms of {letter}(x), not x")
    replaced = re.sub(pattern, "y", piece)
    if re.search(r"(?<![A-Za-z\\])x(?![A-Za-z])", replaced):
        raise AssertionError(f"{piece!r} still uses x")
    return parse_set(replaced, "y")


def range_of(f, domain, letter):
    truth = imageset(Lambda(x, f), domain)

    def check(tex):
        got = pieces(tex)
        if len(got) != 1:
            raise ValueError(f"{tex!r}: give the range as one inequality")
        published = read_range(got[0], letter)
        if published.complement(truth) != EmptySet or truth.complement(published) != EmptySet:
            raise AssertionError(f"the range is {truth}, not {published}")
    return check


# ------------------------------------------------------------------------------------------------ sketches

def check_completed_square(piece, f, target_tex):
    """`f = a(x + p)^2 + q`, the given form: the left side is f, the right side equals f and the given target, and
    uses x once, squared."""
    sides = piece.split("=")
    if len(sides) != 2:
        raise ValueError(f"{piece!r} should be one identity")
    if simplify(parse_answer(sides[0]) - f) != 0:
        raise AssertionError(f"{sides[0]!r} is not the quadratic in the question")
    rhs = parse_answer(sides[1])
    if simplify(expand(rhs) - f) != 0:
        raise AssertionError(f"{sides[1]!r} is not identical to {f}")
    if simplify(rhs - parse_answer(target_tex)) != 0:
        raise AssertionError(f"{sides[1]!r} is not the form the question gives")
    squared = any(isinstance(node, Pow) and node.exp == 2 and node.base.has(x) for node in preorder_traversal(rhs))
    if sides[1].count("x") != 1 or not squared:
        raise AssertionError(f"{sides[1]!r} is not in completed-square form")


def check_features(text, f):
    """'<minimum|maximum> point $(a, b)$', '$y$-intercept $(0, c)$', and '$x$-intercepts $(p, 0)$ and $(q, 0)$' or
    'no $x$-intercepts'."""
    x0, value, nature = turning(f)
    other = "maximum" if nature == "minimum" else "minimum"
    m = re.search(r"(minimum|maximum) point \$(.+?)\$", text)
    if not m:
        raise ValueError(f"{text!r} does not name the turning point")
    if m.group(1) != nature or other in text:
        raise AssertionError(f"the turning point is a {nature}")
    same_point(m.group(2), (x0, value), "the vertex")
    m = re.search(r"\$y\$-intercept \$(.+?)\$", text)
    if not m:
        raise ValueError(f"{text!r} does not give the y-intercept")
    same_point(m.group(1), (S(0), f.subs(x, 0)), "the y-intercept")
    roots = sorted({r for r in solve(f, x) if r.is_real}, key=lambda r: float(r))
    if re.search(r"no \$x\$-intercepts", text):
        if roots:
            raise AssertionError(f"the curve meets the x-axis at {roots}")
        return 4  # the point, $y$, the y-intercept, $x$
    m = re.search(r"\$x\$-intercepts? \$(.+?)\$(?: and \$(.+?)\$)?", text)
    if not m:
        raise ValueError(f"{text!r} does not give the x-intercepts")
    published = [p for p in m.groups() if p]
    if len(published) != len(roots):
        raise AssertionError(f"the x-intercepts are at {roots}, not {published}")
    for piece, root in zip(published, roots):
        same_point(piece, (root, S(0)), "an x-intercept")
    return 4 + len(published)  # the point, $y$, the y-intercept, $x$, each x-intercept


def sketch(f, target_tex=None):
    def check(tex):
        expected = check_features(tex, f)
        got = pieces(tex)
        if target_tex is not None:
            check_completed_square(got[0], f, target_tex)
            expected += 1
        if len(got) != expected:
            raise ValueError(f"{tex!r}: {len(got)} maths pieces, {expected} expected")
    return check


CHECKS = {
    "before-linear-range": range_of(4 - 3 * x, Interval(0, 2), "f"),
    "ex-sketch-min": sketch(2 * x**2 - 12 * x + 10, r"2(x - 3)^2 - 8"),
    "ex-sketch-max": sketch(7 - 3 * (x - 1) ** 2),
    "check-sketch-features": sketch(3 * x**2 - 12 * x + 14),
    "ex-range-factorised": range_of((2 * x - 3) * (x + 1), S.Reals, "f"),
    "check-range-all": range_of(5 - 3 * x - x**2, S.Reals, "g"),
    "ex-range-vertex-inside": range_of(x**2 - 4 * x + 1, Interval(-1, 6), "f"),
    "ex-range-vertex-outside": range_of(2 * x**2 + 8 * x + 3, Interval.Lopen(0, 2), "g"),
    "check-range-half-line": range_of(x**2 - 10 * x + 30, Interval(2, S.Infinity), "f"),
    "check-range-max-outside": range_of(9 + 4 * x - x**2, Interval(-3, 1), "h"),
    "check-range-open-end": range_of(x**2 + 6 * x + 4, Interval.Lopen(-7, -1), "f"),
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    for f in (2 * x**2 - 12 * x + 10, 7 - 3 * (x - 1) ** 2, 3 * x**2 - 12 * x + 14):
        print(expand(f), turning(f), f.subs(x, 0), solve(f, x))
