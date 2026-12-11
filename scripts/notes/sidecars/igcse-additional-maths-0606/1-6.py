"""SymPy assertions for 0606 lesson 1.6 (finding inverse functions). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError). A numeric check gets verify(id, value, tolerance=...)
and declares its precision in NUMERIC.

Why a sidecar: the answers are written in 0606 notation, `\\mathrm{f}^{-1}(x) = ...`, often with a domain after them
("..., domain x > -3") or a function and its domain ("h(x) = ..., for x >= 2"), and a range written in terms of g(x).
No declarative kind reads a named inverse together with its domain.

How the truths are built (no final answer is typed in). For each function f on its stated domain D:
  1. solve x = f(y) for y with SymPy; this lists every branch of the inverse relation;
  2. keep the branch b with b(f(t)) = t at sample points t inside D (exactly one branch must pass), so the domain picks
     the sign of a square root or the arcsine branch;
  3. compare the published expression with b: symbolically where SymPy can prove it, and otherwise at 12 rational points
     of the range of f (40 digits);
  4. the domain of f^-1 is computed as the range of f over D (sympy.calculus.util.function_range).
"""
import random
import re
import sys
from pathlib import Path

from sympy import (Eq, Interval, Max, Min, N, Rational, S, Symbol, asin, exp, log, oo, pi, real_root, simplify, sin, solve, sqrt)
from sympy.calculus.util import function_range

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_numeric, parse_answer as _parse_answer, parse_set  # noqa: E402

x = Symbol("x", real=True)
y = Symbol("y", real=True)


# ------------------------------------------------------------------------------------------------ helpers

def parse_answer(tex):
    """mathparse's reading, with its plain x replaced by the real x used for the truths."""
    expr = _parse_answer(tex)
    return expr.subs({s: x for s in expr.free_symbols if s.name == "x"})


def find(pattern, text, what):
    match = re.search(pattern, text)
    if not match:
        raise AssertionError(f"the answer does not state {what}: {text!r}")
    return match


def interior_points(domain, count=6):
    """Rational sample points strictly inside an interval (finite or not)."""
    lo, hi = domain.inf, domain.sup
    if lo == -oo and hi == oo:
        lo, hi = Rational(-3), Rational(3)
    elif lo == -oo:
        lo = hi - 6
    elif hi == oo:
        hi = lo + 6
    return [lo + (hi - lo) * Rational(k, count + 1) for k in range(1, count + 1)]


def true_inverse(f, domain):
    """The one branch b of x = f(y) solved for y with b(f(t)) = t for sample t inside the domain."""
    branches = solve(Eq(x, f.subs(x, y)), y)
    keep = []
    for b in branches:
        ok = True
        for t in interior_points(domain):
            value = N(b.subs(y, x).subs(x, f.subs(x, t)), 40)
            if not (value.is_real and abs(value - t) < 1e-30):
                ok = False
                break
        if ok:
            keep.append(b.subs(y, x) if b.has(y) else b)
    if len(keep) != 1:
        raise RuntimeError(f"expected one inverse branch of {f} on {domain}, found {keep} from {branches}")
    return keep[0]


def same_function(published, truth, on, what):
    """published == truth on the interval `on`: symbolic when SymPy can prove it, else 12 rational points (40 digits)."""
    if simplify(published - truth) == 0:
        return
    rng = random.Random(16)
    lo, hi = on.inf, on.sup
    if lo == -oo:
        lo = hi - 20 if hi != oo else Rational(-10)
    if hi == oo:
        hi = lo + 20
    for _ in range(12):
        point = lo + (hi - lo) * Rational(rng.randint(1, 10**6 - 1), 10**6)
        a, b = N(published.subs(x, point), 40), N(truth.subs(x, point), 40)
        if not (a.is_real and abs(a - b) < 1e-25):
            raise AssertionError(f"{what} is {truth}, not {published} (they differ at x = {point})")


def published_inverse(text, name):
    """The expression after \\mathrm{name}^{-1}(x) = , up to the closing $."""
    m = find(r"\$\\mathrm\{" + name + r"\}\^\{-1\}\(x\) = ([^$]+)\$", text, f"{name}^-1(x) = ... in correct notation")
    return parse_answer(m.group(1).strip().rstrip(","))


def published_domain(text):
    m = find(r"domain (\$[^$]+\$)", text, "the domain")
    body = m.group(1).strip("$")
    if "\\mathrm" in body:
        raise AssertionError(f"a domain is written in terms of x: {body!r}")
    return parse_set(body, "x")


def check_inverse(text, name, f, domain, with_domain=False):
    truth = true_inverse(f, domain)
    range_f = function_range(f, x, domain)
    same_function(published_inverse(text, name), truth, range_f, f"{name}^-1(x)")
    if with_domain:
        got = published_domain(text)
        if got != range_f:
            raise AssertionError(f"the domain of {name}^-1 is the range of {name}, {range_f}, not {got}")


# ------------------------------------------------------------------------------------------------ before

def before_inverse_value(value, tolerance=None):
    """f(x) = x^3 + 2: f^-1(29) is the real solution of f(x) = 29."""
    roots = [r for r in solve(Eq(x**3 + 2, 29), x) if r.is_real]
    if len(roots) != 1:
        raise RuntimeError(f"expected one real root, got {roots}")
    check_numeric(value, roots[0], dp=0, tolerance=tolerance)


def before_exp_range(text):
    """g(x) = 4 - 3e^{2x} for all real x: range from function_range, written in terms of g(x)."""
    token = "\\mathrm{g}(x)"
    body = text.strip().strip("$").strip()
    if token not in body:
        raise AssertionError(f"a range is written in terms of g(x): {text!r}")
    got = parse_set(body.replace(token, "y"), "y")
    truth = function_range(4 - 3 * exp(2 * x), x, S.Reals)
    if got != truth:
        raise AssertionError(f"the range of g is {truth}, not {got}")


# ------------------------------------------------------------------------------------------------ examples

def ex_cubic(text):
    """f(x) = 2(x - 1)^3 + 5, all real x. Sample points for the branch are x > 1, where the principal cube root is real;
    the published \\sqrt[3]{} parses to the same principal root, so the comparison is exact."""
    f = 2 * (x - 1) ** 3 + 5
    truth = true_inverse(f, Interval.open(1, 7))
    same_function(published_inverse(text, "f"), truth, Interval.open(5, oo), "f^-1(x)")
    # and f(f^-1(x)) = x symbolically on x > 5
    p = published_inverse(text, "f")
    if simplify(f.subs(x, p) - x) != 0:
        raise AssertionError("f(f^-1(x)) is not x")


def ex_rational_show(text):
    """g(x) = (4x + 1)/(x - 3) on x > 3. Show that g^-1(x) = (3x + 1)/(x - 4): the published line must be the given
    target AND the target must be the true inverse."""
    g = (4 * x + 1) / (x - 3)
    target = (3 * x + 1) / (x - 4)
    truth = true_inverse(g, Interval.open(3, oo))
    if simplify(target - truth) != 0:
        raise RuntimeError("the result the question asks to show is not the inverse of g")
    published = published_inverse(text, "g")
    if simplify(published - target) != 0:
        raise AssertionError(f"the published result {published} is not the given {target}")


def ex_exp(text):
    """f(x) = (1/2)e^{4x} - 3, all real x; f^-1 and its domain (the range of f)."""
    check_inverse(text, "f", exp(4 * x) / 2 - 3, S.Reals, with_domain=True)


def ex_log(text):
    """g(x) = 3 - 2 ln(x + 5) on x > -5."""
    check_inverse(text, "g", 3 - 2 * log(x + 5), Interval.open(-5, oo))


def ex_quad(text):
    """f(x) = 3x^2 - 12x + 5 on x <= 2: the domain picks the negative root; domain of f^-1 is the range of f."""
    check_inverse(text, "f", 3 * x**2 - 12 * x + 5, Interval(-oo, 2), with_domain=True)


# ------------------------------------------------------------------------------------------------ checks

def check_reciprocal_form(text):
    """q(x) = 5 + 2/(x - 1) on x > 1."""
    check_inverse(text, "q", 5 + 2 / (x - 1), Interval.open(1, oo))


def check_exp_neg(text):
    """k(x) = 2e^{1 - x} + 7, all real x."""
    check_inverse(text, "k", 2 * exp(1 - x) + 7, S.Reals)


def check_trig(text):
    """f(x) = 4 - 2 sin 3x on 0 <= x <= pi/6 (radians): the branch kept is the one returning x in that interval."""
    check_inverse(text, "f", 4 - 2 * sin(3 * x), Interval(0, pi / 6))


def check_domain_range(text):
    """f(x) = 5 - x^3 on -2 <= x <= 1. Domain of f^-1 = range of f (function_range); range of f^-1 = the range of the
    true inverse branch over that domain (computed, not copied from the domain of f)."""
    f = 5 - x**3
    domain_f = Interval(-2, 1)
    dom_inv = function_range(f, x, domain_f)
    # solve() gives complex cube-root branches here, so build the real inverse and prove f(inv(t)) = t and inv(f(t)) = t
    inv_real = real_root(5 - x, 3)
    for t in interior_points(dom_inv):
        if abs(N(f.subs(x, inv_real.subs(x, t)), 30) - t) > 1e-20:
            raise RuntimeError("real-root inverse is not the inverse of f")
    for t in interior_points(domain_f):
        if abs(N(inv_real.subs(x, f.subs(x, t)), 30) - t) > 1e-20:
            raise RuntimeError("real-root inverse does not undo f")
    range_inv = Interval(Min(inv_real.subs(x, dom_inv.inf), inv_real.subs(x, dom_inv.sup)),
                         Max(inv_real.subs(x, dom_inv.inf), inv_real.subs(x, dom_inv.sup)))
    token = "\\mathrm{f}^{-1}(x)"
    m = find(r"^domain \$([^$]+)\$, range \$([^$]+)\$$", text.strip(), "domain $...$, range $...$")
    got_dom = parse_set(m.group(1), "x")
    if token not in m.group(2):
        raise AssertionError(f"the range of f^-1 is written in terms of f^-1(x): {text!r}")
    got_rng = parse_set(m.group(2).replace(token, "y"), "y")
    if got_dom != dom_inv:
        raise AssertionError(f"the domain of f^-1 is the range of f, {dom_inv}, not {got_dom}")
    if got_rng != range_inv:
        raise AssertionError(f"the range of f^-1 is {range_inv}, not {got_rng}")


def check_plus_root(text):
    """g(x) = 2x^2 + 8x + 3 on x >= -1 (vertex at x = -2 lies outside): positive root."""
    check_inverse(text, "g", 2 * x**2 + 8 * x + 3, Interval(-1, oo))


def check_reverse(text):
    """h^-1(x) = 3 - sqrt(x + 2) for x >= -2. h is the inverse of h^-1; the domain of h is the range of h^-1."""
    hinv = 3 - sqrt(x + 2)
    hinv_domain = Interval(-2, oo)
    truth = true_inverse(hinv, hinv_domain)
    domain_h = function_range(hinv, x, hinv_domain)
    m = find(r"^\$\\mathrm\{h\}\(x\) = ([^$]+)\$, for (.+)$", text.strip(), "h(x) = ..., for <domain>")
    published = parse_answer(m.group(1))
    same_function(published, truth, domain_h, "h(x)")
    rest = m.group(2).strip()
    if rest == "all real $x$":
        got = S.Reals
    else:
        got = parse_set(find(r"^\$([^$]+)\$$", rest, "a domain").group(1), "x")
    if got != domain_h:
        raise AssertionError(f"the domain of h is the range of h^-1, {domain_h}, not {got}")


CHECKS = {
    "before-inverse-value": before_inverse_value,
    "before-exp-range": before_exp_range,
    "ex-cubic": ex_cubic,
    "ex-rational-show": ex_rational_show,
    "ex-exp": ex_exp,
    "ex-log": ex_log,
    "ex-quad": ex_quad,
    "check-reciprocal-form": check_reciprocal_form,
    "check-exp-neg": check_exp_neg,
    "check-trig": check_trig,
    "check-domain-range": check_domain_range,
    "check-plus-root": check_plus_root,
    "check-reverse": check_reverse,
}

NUMERIC = {"before-inverse-value": {"dp": 0}}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    if id in NUMERIC:
        CHECKS[id](value, tolerance)
    else:
        CHECKS[id](value)
