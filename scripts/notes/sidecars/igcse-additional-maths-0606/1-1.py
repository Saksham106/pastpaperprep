"""SymPy assertions for 0606 lesson 1.1 (function terminology). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text (an example's `answer`). Each entry must raise
AssertionError for a wrong answer.

Why a sidecar: the prose answers ("explain which rule is a function", "one-one or many-one") name values
("q(1) = q(3) = 1", "g(0) = 3") that the `explanation` kind does not check, and two answers have named parts
(f^-1(5), its domain and range; fg(2) and gf(2)) that no declarative kind reads. Each entry checks the marking phrases
with the `explanation` kind AND recomputes every value the published text claims from the question's own functions.
"""
import re
import sys
from pathlib import Path

from sympy import Eq, Interval, S, Symbol, minimum, oo, simplify, solve, sqrt, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer, parse_set  # noqa: E402
from verify_kinds import check as vk_check  # noqa: E402

x = symbols("x", real=True)
y = Symbol("y", real=True)
NUM = r"(-?\d+(?:\\frac\{\d+\}\{\d+\})?|\\frac\{\d+\}\{\d+\})"


def phrases(text, requires, forbids=()):
    vk_check({"kind": "explanation", "truth": "prose", "requires": requires, "forbids": list(forbids)}, text)


def find(pattern, text, what):
    match = re.search(pattern, text)
    if not match:
        raise AssertionError(f"the answer does not state {what}")
    return match



# ------------------------------------------------------------------------------------------------ examples

def ex_explain_function(text):
    """r sends x >= 0 to every number whose square is x; s(x) = sqrt(x). The claimed input has two outputs, both of
    which square to it."""
    phrases(text, [["r is not a function"], ["s is a function"], ["two outputs"], ["exactly one output", "exactly one value"]],
            ["r is a function", "s is not a function"])
    m = find(r"input \$(\d+)\$ would have two outputs, \$(-?\d+)\$ and \$(-?\d+)\$", text, "the input and its two outputs")
    a, b, c = (int(g) for g in m.groups())
    roots = set(solve(Eq(y**2, a), y))
    if a < 0 or b == c or {b, c} != roots:
        raise AssertionError(f"{b} and {c} are not the two numbers whose square is {a}")


def ex_classify(text):
    """p(x) = 3x - 4 (all real x) is one-one; q(x) = (x - 2)^2 on 0 <= x <= 5 is many-one, with a claimed pair."""
    a_, b_ = symbols("a b", real=True)
    if solve(Eq(3 * a_ - 4, 3 * b_ - 4), a_) != [b_]:
        raise RuntimeError("p is not one-one")
    phrases(text, ["p is one-one", "q is many-one", ["different inputs always give different outputs"]],
            ["p is many-one", "q is one-one"])
    m = find(r"\\mathrm\{q\}\((-?\d+)\) = \\mathrm\{q\}\((-?\d+)\) = (-?\d+)", text, "two inputs of q with one output")
    a, b, c = (int(g) for g in m.groups())
    q = lambda t: (t - 2) ** 2
    if a == b or not (0 <= a <= 5 and 0 <= b <= 5) or q(a) != c or q(b) != c:
        raise AssertionError(f"q({a}) = q({b}) = {c} is false, or uses an input outside 0 <= x <= 5")


def ex_inverse_domain(text):
    """f(x) = 10 - 2x on -1 <= x <= 3. f^-1(5), the domain of f^-1 (= range of f) and its range (= domain of f)."""
    f = 10 - 2 * x
    domain_f = Interval(-1, 3)
    range_f = Interval(minimum(f, x, domain_f), -minimum(-f, x, domain_f))
    want_value = solve(Eq(f, 5), x)[0]
    m = find(r"\\mathrm\{f\}\^\{-1\}\(5\) = ([^;$]+?)\$", text, "f^{-1}(5)")
    if simplify(parse_answer(m.group(1)) - want_value) != 0:
        raise AssertionError(f"f^-1(5) is {want_value}, not {m.group(1)}")
    m = find(r"domain of \$\\mathrm\{f\}\^\{-1\}\$: \$([^$]+)\$", text, "the domain of f^{-1}")
    if parse_set(m.group(1), "x") != range_f:
        raise AssertionError(f"the domain of f^-1 is {range_f}, not {m.group(1)}")
    m = find(r"range of \$\\mathrm\{f\}\^\{-1\}\$: \$([^$]+)\$", text, "the range of f^{-1}")
    body = m.group(1)
    if "\\mathrm{f}^{-1}(x)" not in body:
        raise AssertionError("write the range of f^-1 in terms of f^{-1}(x)")
    if parse_set(body.replace("\\mathrm{f}^{-1}(x)", "y"), "y") != domain_f:
        raise AssertionError(f"the range of f^-1 is {domain_f}, not {body}")


def ex_composite_values(text):
    """f(x) = 3x - 1, g(x) = x^2 + 2: fg(2) = f(g(2)) and gf(2) = g(f(2))."""
    f = lambda t: 3 * t - 1
    g = lambda t: t**2 + 2
    for name, want in (("fg", f(g(2))), ("gf", g(f(2)))):
        m = find(r"\\mathrm\{" + name + r"\}\(2\) = (-?\d+)", text, f"{name}(2)")
        if int(m.group(1)) != want:
            raise AssertionError(f"{name}(2) is {want}, not {m.group(1)}")


def ex_composite_exists(text):
    """f(x) = sqrt(x - 4) for x >= 4, g(x) = x^2 + 3 for all real x. gf exists (range of f inside the reals); fg does
    not (range of g is g(x) >= 3, not inside x >= 4). Every claimed range and value is recomputed."""
    f = sqrt(x - 4)
    g = x**2 + 3
    least_f = minimum(f, x, Interval(4, oo))
    least_g = minimum(g, x, S.Reals)
    if not least_g < 4:
        raise RuntimeError("fg would exist")
    phrases(text, ["gf exists", "fg does not exist", "range of f", "range of g", "domain"],
            ["fg exists", "gf does not exist"])
    m = find(r"range of f is \$\\mathrm\{f\}\(x\) \\geqslant (-?\d+)\$", text, "the range of f")
    if int(m.group(1)) != least_f:
        raise AssertionError(f"the range of f is f(x) >= {least_f}")
    m = find(r"range of g is \$\\mathrm\{g\}\(x\) \\geqslant (-?\d+)\$", text, "the range of g")
    if int(m.group(1)) != least_g:
        raise AssertionError(f"the range of g is g(x) >= {least_g}")
    m = find(r"\\mathrm\{g\}\((-?\d+)\) = (-?\d+)\$, and \$\\mathrm\{f\}\((-?\d+)\)\$ is not defined", text,
             "an output of g that f cannot accept")
    a, b, c = (int(v) for v in m.groups())
    if g.subs(x, a) != b or b != c or b >= 4:
        raise AssertionError(f"g({a}) = {b} with f({c}) undefined is false")


# ------------------------------------------------------------------------------------------------ checks

def check_own_inverse(text):
    """Options are f(x) = ... on x > 0. The key must be its own inverse: f maps x > 0 into x > 0 and f(f(x)) = x
    identically. Each distractor fails one of these and is rejected."""
    m = find(r"^\$\\mathrm\{f\}\(x\) = (.+)\$$", text.strip(), "a function f(x) = ...")
    t = symbols("t", positive=True)
    expr = parse_answer(m.group(1))
    f = expr.subs({s: t for s in expr.free_symbols if s.name == "x"})
    if f.free_symbols - {t}:
        raise AssertionError(f"{m.group(1)} is not a function of x alone")
    if simplify(f.subs(t, f) - t) != 0:
        raise AssertionError(f"f(f(x)) = {simplify(f.subs(t, f))}, not x, so {m.group(1)} is not its own inverse")
    if minimum(f.subs(t, x), x, Interval.open(0, oo)) < 0:
        raise AssertionError(f"{m.group(1)} sends some x > 0 outside the domain x > 0")


CHECKS = {
    "check-own-inverse": check_own_inverse,
    "ex-explain-function": ex_explain_function,
    "ex-classify": ex_classify,
    "ex-inverse-domain": ex_inverse_domain,
    "ex-composite-values": ex_composite_values,
    "ex-composite-exists": ex_composite_exists,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)
