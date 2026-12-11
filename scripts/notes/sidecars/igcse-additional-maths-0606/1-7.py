"""SymPy assertions for 0606 lesson 1.7 (composite functions). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text (an example's `answer`, or each option of a
multiple-choice check). Each entry must raise AssertionError for a wrong answer.

Why a sidecar: ex-both-orders has four named parts, two values (fg(2), gf(2)) and two expanded expressions
(fg(x), gf(x)). No single verify kind reads named function values, so each part is matched by its name and compared
with the composite computed here from the question's own f and g. check-name-composite's options are function names
(fg, gf, g⁻¹): its `choice` verify only matches text, so each named function is computed here and compared with the
expression in the prompt. Every other block carries its own `verify`.
"""
import re
import sys
from pathlib import Path

from sympy import Eq, Symbol, expand, simplify, solve

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer  # noqa: E402
from verify_kinds import check as vk_check  # noqa: E402

x = Symbol("x")


def part(text, name, arg):
    """The right-hand side published for \\mathrm{name}(arg) = ..., up to the next $."""
    pattern = r"\$\\mathrm\{" + name + r"\}\(" + re.escape(arg) + r"\) = ([^$]+)\$"
    match = re.search(pattern, text)
    if not match:
        raise AssertionError(f"the answer does not state {name}({arg})")
    return match.group(1)


def ex_both_orders(text):
    """f(x) = x^2 + 5, g(x) = 3x - 2 for all real x. fg = f(g(x)), gf = g(f(x)); (b) fully expanded."""
    f = x**2 + 5
    g = 3 * x - 2
    fg = expand(f.subs(x, g))
    gf = expand(g.subs(x, f))
    for name, composite in (("fg", fg), ("gf", gf)):
        published = parse_answer(part(text, name, "2"))
        if published != composite.subs(x, 2):
            raise AssertionError(f"{name}(2) is {composite.subs(x, 2)}, not {published}")
        rhs = part(text, name, "x")
        vk_check({"kind": "expression", "truth": str(composite), "form": "expanded"}, f"${rhs}$")


def check_name_composite(text):
    """f(x) = 1/x, g(x) = 3x + 2 for x > 0. The option names the function equal to 1/(3x + 2)."""
    xp = Symbol("x", positive=True)
    f = 1 / xp
    g = 3 * xp + 2
    target = 1 / (3 * xp + 2)
    named = {
        "fg": f.subs(xp, g),
        "gf": g.subs(xp, f),
        "ff": f.subs(xp, f),
        "gg": g.subs(xp, g),
        "f⁻¹": solve(Eq(xp, f.subs(xp, Symbol("t", positive=True))), Symbol("t", positive=True))[0],
        "g⁻¹": (xp - 2) / 3,
    }
    # g⁻¹ is computed, not typed: check the typed form against solving y = g(x) for x.
    t = Symbol("t", positive=True)
    assert simplify(named["g⁻¹"] - solve(Eq(xp, g.subs(xp, t)), t)[0]) == 0
    label = text.strip()
    if label not in named:
        raise AssertionError(f"unreadable option {label!r}")
    if simplify(named[label] - target) != 0:
        raise AssertionError(f"{label}(x) = {simplify(named[label])}, not 1/(3x + 2)")


CHECKS = {
    "ex-both-orders": ex_both_orders,
    "check-name-composite": check_name_composite,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)
