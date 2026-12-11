"""SymPy assertions for 0606 lesson 6.1 (logarithmic and exponential graphs). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text (an example's `answer`). Each entry must raise
AssertionError for a wrong answer.

Why a sidecar: two answers are sketches described by their key features (an asymptote's equation and two intercepts),
and one is an inverse function together with its domain. No declarative kind reads either. Every truth is computed
from the question's own function: asymptotes by limits or by where the log's argument is 0, intercepts by solving,
and the inverse is checked by composing it with f (f(f^-1(x)) = x) and comparing its domain with the range of f.
"""
import re
import sys
from pathlib import Path

from sympy import E, Interval, S, exp, limit, log, oo, simplify, solve, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer, parse_set  # noqa: E402

x = symbols("x", real=True)


def find(pattern, text, what):
    match = re.search(pattern, text)
    if not match:
        raise AssertionError(f"the answer does not state {what}")
    return match


def same(published, truth, what):
    value = parse_answer(published)
    value = value.subs({s: x for s in value.free_symbols if s.name == "x"})
    if simplify(value - truth) != 0:
        raise AssertionError(f"{what} is {truth}, not {published}")


def real_roots(f):
    roots = [r for r in solve(f, x) if r.is_real]
    if len(roots) != 1:
        raise RuntimeError(f"expected one real root of {f}, got {roots}")
    return roots[0]


def sketch(text, f, horizontal):
    """Published: 'asymptote $y = ...$' (or $x = ...$), '$(0, ...)$' and '$(..., 0)$'."""
    if horizontal:
        left, right = limit(f, x, -oo), limit(f, x, oo)
        finite = [v for v in (left, right) if v.is_finite]
        if len(finite) != 1:
            raise RuntimeError("expected one horizontal asymptote")
        m = find(r"asymptote \$y = ([^$]+)\$", text, "the asymptote y = ...")
        same(m.group(1), finite[0], "the asymptote's y-value")
    else:
        inside = f.args[0] if f.func == log else [a for a in f.args if a.func == log][0].args[0]
        m = find(r"asymptote \$x = ([^$]+)\$", text, "the asymptote x = ...")
        same(m.group(1), real_roots(inside), "the asymptote's x-value")
    m = find(r"\$\\left\(0, (.+?)\\right\)\$|\$\(0, ([^$]+)\)\$", text, "the y-intercept (0, ...)")
    same(m.group(1) or m.group(2), f.subs(x, 0), "the y-intercept")
    m = find(r"\$\\left\((.+?), 0\\right\)\$|\$\(([^$]+), 0\)\$", text, "the x-intercept (..., 0)")
    same(m.group(1) or m.group(2), real_roots(f), "the x-intercept")


def inverse_with_domain(text, f):
    """Published: '$\\mathrm{f}^{-1}(x) = ...$ for $x > ...$'. f(f^-1(x)) = x on the domain, and the domain is the
    range of f (here f is increasing on all real x, so its range runs from the limit at -oo to the limit at oo)."""
    m = find(r"\\mathrm\{f\}\^\{-1\}\(x\) = ([^$]+)\$", text, "f^{-1}(x) = ...")
    g = parse_answer(m.group(1))
    g = g.subs({s: x for s in g.free_symbols if s.name == "x"})
    low, high = limit(f, x, -oo), limit(f, x, oo)
    range_f = Interval.open(low, high)
    t = symbols("t", positive=True)
    on_domain = g.subs(x, low + t)
    if simplify(f.subs(x, on_domain) - (low + t)) != 0:
        raise AssertionError(f"f(f^-1(x)) is not x for {m.group(1)}")
    m = find(r"for \$([^$]+)\$", text, "the domain of f^{-1}")
    if parse_set(m.group(1), "x") != range_f:
        raise AssertionError(f"the domain of f^-1 is the range of f, {range_f}, not {m.group(1)}")


CHECKS = {
    "ex-sketch-exp": lambda text: sketch(text, 9 - 3 * exp(2 * x), horizontal=True),
    "ex-sketch-log": lambda text: sketch(text, -2 * log(3 * x + 6), horizontal=False),
    "ex-inverse-exp": lambda text: inverse_with_domain(text, 2 * exp(3 * x) - 4),
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    print(limit(9 - 3 * exp(2 * x), x, -oo), solve(9 - 3 * exp(2 * x), x), E)
    print(solve(-2 * log(3 * x + 6), x), (-2 * log(3 * x + 6)).subs(x, 0), S.Reals)
