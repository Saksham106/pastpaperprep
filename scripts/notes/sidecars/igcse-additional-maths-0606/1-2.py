"""SymPy assertions for 0606 lesson 1.2 (domain and range). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text (an example's `answer`, or each option of a
multiple-choice check). Each entry must raise AssertionError for a wrong answer.

Why a sidecar: 0606 writes a range in terms of the function, as in -5 <= f(x) <= 13, gf(x) >= 4 or f^{-1}(x) <= 3.
The `inequality` kind only compares x (or one plain variable) with numbers, so it cannot read these. Several examples
also have named parts (a domain and a range of f^{-1}; a value of k and a range of gf) and a prose part ("explain why
gf exists", "show that gf does not exist") whose claimed values are recomputed here from the question's own functions.
"""
import re
import sys
from pathlib import Path

from sympy import (Eq, Interval, Lambda, S, Symbol, cos, exp, imageset, log, maximum, minimum, oo, pi, simplify,
                   solve, solveset, sqrt)

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer, parse_set  # noqa: E402
from verify_kinds import check as vk_check  # noqa: E402

x = Symbol("x", real=True)


def phrases(text, requires, forbids=()):
    vk_check({"kind": "explanation", "truth": "prose", "requires": requires, "forbids": list(forbids)}, text)


def find(pattern, text, what):
    match = re.search(pattern, text)
    if not match:
        raise AssertionError(f"the answer does not state {what}")
    return match


def fn_set(tex, name):
    """The set described by an inequality written in terms of \\mathrm{name}(x), e.g. -5 \\leqslant \\mathrm{f}(x)."""
    token = "\\mathrm{" + name + "}(x)"
    body = tex.strip().strip("$").strip()
    if token not in body:
        raise AssertionError(f"write the range in terms of {name}(x): {tex!r}")
    rest = body.replace(token, "")
    if re.search(r"(?<![a-z])x(?![a-z])", rest):
        raise AssertionError(f"a range is about {name}(x), not x: {tex!r}")
    return parse_set(body.replace(token, "y"), "y")


def x_set(tex):
    body = tex.strip().strip("$").strip()
    if "\\mathrm" in body:
        raise AssertionError(f"a domain is written in terms of x: {tex!r}")
    return parse_set(body, "x")


def same(published, truth, what):
    if published != truth:
        raise AssertionError(f"{what} is {truth}, not {published}")


def range_of(expr, domain):
    """Range of a continuous function on an interval, from its least and greatest values (or limits at open ends)."""
    lo = minimum(expr, x, domain)
    hi = maximum(expr, x, domain)
    return Interval(lo, hi)


# ------------------------------------------------------------------------------------------------ examples

def ex_largest_domain(text):
    """(a) sqrt(12 - 3x): 12 - 3x >= 0. (b) ln(7 - 2x): 7 - 2x > 0. (c) 5/(2x + 3): 2x + 3 != 0."""
    parts = re.split(r"\(([abc])\)", text)
    got = {parts[i]: parts[i + 1].strip().strip(";").strip() for i in range(1, len(parts) - 1, 2)}
    if set(got) != {"a", "b", "c"}:
        raise AssertionError("the answer must give parts (a), (b) and (c)")
    same(x_set(got["a"]), solveset(12 - 3 * x >= 0, x, S.Reals), "the domain in (a)")
    same(x_set(got["b"]), solveset(7 - 2 * x > 0, x, S.Reals), "the domain in (b)")
    m = find(r"^\$x \\neq (.+)\$$", got["c"], "(c) in the form x \\neq value")
    excluded = solveset(Eq(2 * x + 3, 0), x, S.Reals)
    if len(excluded) != 1 or simplify(parse_answer(m.group(1)) - next(iter(excluded))) != 0:
        raise AssertionError(f"(c) excludes {excluded}, not {m.group(1)}")


def ex_range_quadratic(text):
    """f(x) = 2x^2 + 4x - 3 on -2 <= x <= 2: the minimum point (-1, -5) is inside the domain."""
    same(fn_set(text, "f"), imageset(Lambda(x, 2 * x**2 + 4 * x - 3), Interval(-2, 2)), "the range of f")


def ex_range_exponential(text):
    """h(x) = 4e^{2x} - 3 on x <= ln 3: -3 is approached, never reached; h(ln 3) = 33 is included."""
    same(fn_set(text, "h"), imageset(Lambda(x, 4 * exp(2 * x) - 3), Interval(-oo, log(3))), "the range of h")


def real_or_set(tex, name=None):
    """A published set: "every real x" / "\\in \\mathbb{R}" is all reals; otherwise an inequality in x or name(x)."""
    body = tex.strip().strip(";").strip()
    if "\\mathbb{R}" in body or "every real" in body:
        if re.search(r"[<>]|leqslant|geqslant", body):
            raise AssertionError(f"all real values carries no inequality: {tex!r}")
        return S.Reals
    m = find(r"(\$[^$]+\$)", body, "a set")
    return fn_set(m.group(1), name) if name else x_set(m.group(1))


def ex_range_log(text):
    """f(x) = 1 - 4 ln(9 - 3x) on x < 3: unbounded both ways, so every real value; f increasing, so f^-1 exists."""
    f = 1 - 4 * log(9 - 3 * x)
    domain = Interval.open(-oo, 3)
    if solveset(f.diff(x) <= 0, x, domain) != S.EmptySet:
        raise RuntimeError("f is not increasing on its domain, so the inverse part is wrong")
    range_f = imageset(Lambda(x, f), domain)
    m = find(r"\(a\)(.*?)\(b\)", text, "part (a)")
    same(real_or_set(m.group(1), "f"), range_f, "the range of f")
    m = find(r"domain of \$\\mathrm\{f\}\^\{-1\}\$:(.*?);", text, "the domain of f^{-1}")
    same(real_or_set(m.group(1)), range_f, "the domain of f^-1")
    m = find(r"range of \$\\mathrm\{f\}\^\{-1\}\$: (\$[^$]+\$)", text, "the range of f^{-1}")
    same(fn_set(m.group(1), "f}^{-1"), domain, "the range of f^-1")


def ex_inverse_domain_range(text):
    """f(x) = sqrt(2x + 1) - 4 on x >= 4. Domain f^-1 = range f; range f^-1 = domain f. The given f^-1 is checked."""
    f = sqrt(2 * x + 1) - 4
    inverse = ((x + 4) ** 2 - 1) / 2
    if simplify(inverse.subs(x, f) - x) != 0:
        raise RuntimeError("the f^-1 printed in the question is wrong")
    range_f = imageset(Lambda(x, f), Interval(4, oo))
    m = find(r"[Dd]omain of \$\\mathrm\{f\}\^\{-1\}\$: (\$[^$]+\$)", text, "the domain of f^{-1}")
    same(x_set(m.group(1)), range_f, "the domain of f^-1")
    m = find(r"range of \$\\mathrm\{f\}\^\{-1\}\$: (\$[^$]+\$)", text, "the range of f^{-1}")
    same(fn_set(m.group(1), "f}^{-1"), Interval(4, oo), "the range of f^-1")


def ex_restrict_inverse(text):
    """f(x) = 7 + 6x - x^2 for x <= k. Greatest k is the vertex's x; then domain f^-1 = range f, range f^-1 = x <= k."""
    f = 7 + 6 * x - x**2
    k = solve(Eq(f.diff(x), 0), x)[0]
    m = find(r"\(a\) \$k = ([^$]+)\$", text, "k")
    if simplify(parse_answer(m.group(1)) - k) != 0:
        raise AssertionError(f"k is {k}, not {m.group(1)}")
    m = find(r"domain of \$\\mathrm\{f\}\^\{-1\}\$: (\$[^$]+\$)", text, "the domain of f^{-1}")
    same(x_set(m.group(1)), imageset(Lambda(x, f), Interval(-oo, k)), "the domain of f^-1")
    m = find(r"range of \$\\mathrm\{f\}\^\{-1\}\$: (\$[^$]+\$)", text, "the range of f^{-1}")
    same(fn_set(m.group(1), "f}^{-1"), Interval(-oo, k), "the range of f^-1")


def ex_composite_range(text):
    """f(x) = x^2 - 6x + 10 (all real x), g(x) = 12/x (x > 0). gf exists since range f lies in x > 0; range gf."""
    f = x**2 - 6 * x + 10
    range_f = imageset(Lambda(x, f), S.Reals)
    if not range_f.is_subset(Interval.open(0, oo)):
        raise RuntimeError("gf would not exist")
    phrases(text, ["range of f", "domain", "gf exists"], ["does not exist"])
    m = find(r"range of f is (\$\\mathrm\{f\}\(x\)[^$]+\$)", text, "the range of f")
    same(fn_set(m.group(1), "f"), range_f, "the range of f")
    m = find(r"\(b\) (\$[^$]+\$)", text, "the range of gf in (b)")
    same(fn_set(m.group(1), "gf"), imageset(Lambda(x, 12 / x), range_f), "the range of gf")


def ex_composite_restrict(text):
    """f(x) = 3x - 7, g(x) = 4 + sqrt(x - 2) for x >= 2. (a) a claimed f(a) outside x >= 2. (b) least k, range gf."""
    f = 3 * x - 7
    g = 4 + sqrt(x - 2)
    phrases(text, ["gf does not exist", "domain"], ["gf exists"])
    m = find(r"\\mathrm\{f\}\((-?\d+)\) = (-?\d+)\$", text, "an output of f")
    a, b = int(m.group(1)), int(m.group(2))
    if f.subs(x, a) != b or b >= 2:
        raise AssertionError(f"f({a}) = {b} is false, or {b} lies in the domain of g")
    k = solveset(f >= 2, x, S.Reals).inf
    m = find(r"\(b\) \$k = ([^$]+)\$", text, "k")
    if simplify(parse_answer(m.group(1)) - k) != 0:
        raise AssertionError(f"k is {k}, not {m.group(1)}")
    m = find(r"range of gf: (\$[^$]+\$)", text, "the range of gf")
    range_f = imageset(Lambda(x, f), Interval(k, oo))
    same(fn_set(m.group(1), "gf"), imageset(Lambda(x, g), range_f), "the range of gf")


# ------------------------------------------------------------------------------------------------ checks

def check_range_ends(text):
    """g(x) = 5 + 4x - x^2 on 3 <= x <= 6 (vertex x = 2 outside the domain)."""
    same(fn_set(text, "g"), imageset(Lambda(x, 5 + 4 * x - x**2), Interval(3, 6)), "the range of g")


def check_range_trig(text):
    """f(x) = 4 - 3cos x on 0 <= x <= 2pi/3 (radians)."""
    same(fn_set(text, "f"), range_of(4 - 3 * cos(x), Interval(0, 2 * pi / 3)), "the range of f")


def check_composite_range(text):
    """f(x) = 2x + 1 on -2 <= x <= 1, g(x) = x^2 - 4: range gf = g over the range of f."""
    range_f = imageset(Lambda(x, 2 * x + 1), Interval(-2, 1))
    same(fn_set(text, "gf"), range_of(x**2 - 4, range_f), "the range of gf")


CHECKS = {
    "ex-largest-domain": ex_largest_domain,
    "ex-range-quadratic": ex_range_quadratic,
    "ex-range-exponential": ex_range_exponential,
    "ex-range-log": ex_range_log,
    "ex-inverse-domain-range": ex_inverse_domain_range,
    "ex-restrict-inverse": ex_restrict_inverse,
    "ex-composite-range": ex_composite_range,
    "ex-composite-restrict": ex_composite_restrict,
    "check-range-ends": check_range_ends,
    "check-range-trig": check_range_trig,
    "check-composite-range": check_composite_range,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)
