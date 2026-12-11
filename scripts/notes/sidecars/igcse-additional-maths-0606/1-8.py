"""SymPy assertions for 0606 lesson 1.8 (graphs of a function and its inverse). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text (an example's `answer`). Each entry must raise
AssertionError for a wrong answer.

Why a sidecar: three answers describe sketches by their key features (an inverse's expression, intercepts, asymptotes,
end points, meeting points) and one adds a "show that" equation. No declarative kind reads a list of features.

How the truths are built (no answer is typed in). Each question's f is written once. Its inverse is found by solving
f(y) = x for y and keeping the branch with f^-1(f(t)) = t at a point t of the domain. Intercepts come from solving
f = 0 and evaluating at 0; asymptotes from limits; meeting points from solving f(x) = f^-1(x) on the domain. "The curves
do not meet" is proved by showing f(x) - x has a positive minimum (f is increasing, so any meeting point would be on
y = x).
"""
import re
import sys
from pathlib import Path

from sympy import Interval, Symbol, diff, exp, log, oo, simplify, solve, solveset, sqrt, symbols, limit, S

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_same_equation, parse_answer  # noqa: E402

x = symbols("x", real=True)
y = symbols("y", real=True)


# ------------------------------------------------------------------------------------------------ helpers

def as_x(expr):
    return expr.subs({s: x for s in expr.free_symbols if s.name == "x"})


def value(tex):
    return as_x(parse_answer(tex))


def inverse(f, t):
    """The branch of the solution of f(y) = x for y with f^-1(f(t)) = t."""
    for branch in solve(f.subs(x, y) - x, y):
        if simplify(branch.subs(x, f.subs(x, t)) - t) == 0:
            return branch
    raise RuntimeError(f"no inverse branch of {f} through t = {t}")


POINT = re.compile(r"\$\s*(?:\\left)?\((.+?),\s*(.+?)(?:\\right)?\)\s*\$")


def points_in(text):
    found = []
    for a, b in POINT.findall(text):
        found.append((value(a), value(b)))
    return found


def same_points(published, truth, what):
    if len(published) != len(truth):
        raise AssertionError(f"{what}: {len(published)} point(s) given, {len(truth)} expected")
    remaining = list(truth)
    for p in published:
        match = [t for t in remaining if simplify(p[0] - t[0]) == 0 and simplify(p[1] - t[1]) == 0]
        if not match:
            raise AssertionError(f"{what}: {p} is not one of {truth}")
        remaining.remove(match[0])


def need(phrase, text):
    if phrase.lower() not in re.sub(r"\s+", " ", text).lower():
        raise AssertionError(f"the answer does not say {phrase!r}")


def axis_points(f):
    """Where y = f(x) meets the axes (each real root, and the value at 0)."""
    roots = [r for r in solve(f, x) if r.is_real]
    return [(r, S(0)) for r in roots] + [(S(0), simplify(f.subs(x, 0)))]


# ------------------------------------------------------------------------------------------------ the examples

def ex_line_pair(text):
    """f(x) = 3x + 2 for all real x. Published: f^-1(x) = ...; f^-1 crosses the axes at two points; the graphs meet
    at one point; each is the reflection of the other in y = x."""
    f = 3 * x + 2
    g = inverse(f, 0)
    part_a, _, rest = text.partition("(b)")
    part_b, _, part_c = rest.partition("(c)")
    if not part_b or not part_c:
        raise AssertionError("answer parts (a), (b) and (c)")
    m = re.search(r"\\mathrm\{f\}\^\{-1\}\(x\) = ([^$]+)\$", part_a)
    if not m:
        raise AssertionError("the answer does not state f^{-1}(x) = ...")
    if simplify(value(m.group(1)) - g) != 0:
        raise AssertionError(f"f^-1(x) is {g}, not {m.group(1)}")
    on_f, sep, on_g = part_b.partition("y = \\mathrm{f}^{-1}(x)$ crosses the axes at")
    if not sep:
        raise AssertionError("say where y = f^{-1}(x) crosses the axes")
    same_points(points_in(on_f), axis_points(f), "the axis crossings of f")
    same_points(points_in(on_g), axis_points(g), "the axis crossings of f^-1")
    meets = [(r, f.subs(x, r)) for r in solve(f - g, x)]
    same_points(points_in(part_c), meets, "the meeting point")
    last = part_c
    need("reflection", last)
    need("y = x", last)


def ex_exp_log_sketch(text):
    """f(x) = 3e^(x/2) - 1 for all real x. Published, for each graph: its asymptote and its axis crossings; then that
    the curves do not meet."""
    f = 3 * exp(x / 2) - 1
    g = inverse(f, 0)
    part_f, sep, part_g = text.partition("y = \\mathrm{f}^{-1}(x)$:")
    if not sep:
        raise AssertionError("describe y = f^{-1}(x) after '$y = \\mathrm{f}^{-1}(x)$:'")
    level = limit(f, x, -oo)
    m = re.search(r"asymptote \$y = ([^$]+)\$", part_f)
    if not m or simplify(value(m.group(1)) - level) != 0:
        raise AssertionError(f"f has the asymptote y = {level}")
    same_points(points_in(part_f), axis_points(f), "the axis crossings of f")
    m = re.search(r"asymptote \$x = ([^$]+)\$", part_g)
    edge = solve(list(g.atoms(log))[0].args[0], x)  # where the log's argument is 0
    if not m or not any(simplify(value(m.group(1)) - e) == 0 for e in edge):
        raise AssertionError(f"f^-1 has the asymptote x = {edge}")
    crossings = points_in(part_g.split("do not meet")[0])
    same_points(crossings, axis_points(g), "the axis crossings of f^-1")
    # f is increasing, so a meeting point would lie on y = x; f(x) - x is convex with a positive minimum.
    h = f - x
    turning = solve(diff(h, x), x)
    if not (len(turning) == 1 and h.subs(x, turning[0]) > 0 and diff(h, x, 2).subs(x, turning[0]) > 0 and diff(f, x).is_positive is not False):
        raise RuntimeError("could not prove that f(x) = x has no solution")
    need("do not meet", part_g)


def ex_quad_meet(text):
    """f(x) = x^2 - 4x + 6 for x >= 2. (a) the shared end point and the reflection; (b) the equation (show that);
    (c) the meeting points."""
    f = x**2 - 4 * x + 6
    g = inverse(f, 3)
    part_a, _, rest = text.partition("(b)")
    part_b, _, part_c = rest.partition("(c)")
    if not part_b or not part_c:
        raise AssertionError("answer parts (a), (b) and (c)")
    same_points(points_in(part_a)[:1], [(S(2), f.subs(x, 2))], "the end point of f")
    if simplify(g.subs(x, f.subs(x, 2)) - 2) != 0:
        raise RuntimeError("f^-1 does not start at the reflected end point")
    need("reflection", part_a)
    need("y = x", part_a)
    X = Symbol("x")
    target = (X**2 - 5 * X + 6)
    derived = (f - x).subs(x, X)
    if simplify(derived - target) != 0:
        raise RuntimeError("the target equation is not f(x) = x")
    m = re.search(r"\$([^$]*=\s*0)\s*\$", part_b)
    if not m:
        raise AssertionError("part (b) must state the equation ... = 0")
    check_same_equation(m.group(1), target)
    meets = sorted(solveset(f - g, x, Interval(2, oo)), key=float)
    same_points(points_in(part_c), [(r, f.subs(x, r)) for r in meets], "the meeting points")


CHECKS = {
    "ex-line-pair": ex_line_pair,
    "ex-exp-log-sketch": ex_exp_log_sketch,
    "ex-quad-meet": ex_quad_meet,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    print(inverse(3 * x + 2, 0), inverse(3 * exp(x / 2) - 1, 0), inverse(x**2 - 4 * x + 6, 3))
    g = inverse(x**2 - 4 * x + 6, 3)
    print(solveset(x**2 - 4 * x + 6 - g, x, Interval(2, oo)))
    print(axis_points(inverse(3 * exp(x / 2) - 1, 0)))
