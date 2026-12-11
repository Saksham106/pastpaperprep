"""SymPy assertions for 0606 lesson 14.1 (derived functions). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text (an example's `answer`). Each entry must raise
AssertionError for a wrong answer.

Why a sidecar: ex-show-increasing is a "show that ... hence explain" answer. The `explanation` kind checks its marking
phrases, but not the values it claims: the derived function g'(x) = 3x^2 + 6 and its lower bound 6. This entry checks
the phrases AND recomputes the derivative from g(x) and the bound as the true minimum of g'(x) over the reals, which
must be positive for the conclusion to hold.
"""
import re
import sys
from pathlib import Path

from sympy import S, diff, minimum, simplify, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer  # noqa: E402
from verify_kinds import check as vk_check  # noqa: E402

x = symbols("x", real=True)


def phrases(text, requires, forbids=()):
    vk_check({"kind": "explanation", "truth": "prose", "requires": requires, "forbids": list(forbids)}, text)


def as_x(expr):
    """The parsed expression with any symbol named x replaced by the real x used here."""
    return expr.subs({s: x for s in expr.free_symbols if s.name == "x"})


def ex_show_increasing(text):
    """g(x) = x^3 + 6x - 2 on all real x. The answer must state g'(x) correctly, a lower bound equal to the true
    minimum of g'(x) (which is positive), and conclude increasing, one-one, has an inverse."""
    g = x**3 + 6 * x - 2
    g_prime = diff(g, x)
    least = minimum(g_prime, x, S.Reals)
    if not least > 0:
        raise RuntimeError("g'(x) is not positive everywhere; the question is wrong")
    phrases(text, [["always positive", "positive for every"], "increasing", "one-one", "has an inverse"],
            ["decreasing", "many-one", "no inverse"])
    m = re.search(r"\\mathrm\{g\}'\(x\) = (.+?) \\geqslant (-?\d+)", text)
    if not m:
        raise AssertionError("the answer does not state g'(x) and a lower bound for it")
    claimed = as_x(parse_answer(m.group(1)))
    if simplify(claimed - g_prime) != 0:
        raise AssertionError(f"g'(x) is {g_prime}, not {m.group(1)}")
    bound = int(m.group(2))
    if bound != least:
        raise AssertionError(f"the least value of g'(x) is {least}, not {bound}")


CHECKS = {
    "ex-show-increasing": ex_show_increasing,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)
