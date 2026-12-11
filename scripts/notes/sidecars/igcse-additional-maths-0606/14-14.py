"""SymPy assertions for 0606 lesson 14.14 (calculus in kinematics). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text (an example's `answer`). Each entry must raise
AssertionError for a wrong answer.

Why a sidecar: ex-never-turns is an "explain why ... and find" answer. The `explanation` kind checks its marking
phrases, but not the values it claims: the completed square of v, its lower bound, the least speed and when it
occurs. This entry checks the phrases AND recomputes v from s, the bound as the true minimum of v for t >= 0 (which
must be positive for the conclusion to hold), and the least speed as the minimum of |v| over t >= 0.
"""
import re
import sys
from pathlib import Path

from sympy import Abs, Interval, diff, minimum, oo, simplify, solveset, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer  # noqa: E402
from verify_kinds import check as vk_check  # noqa: E402

t = symbols("t", real=True)
DOMAIN = Interval(0, oo)


def phrases(text, requires, forbids=()):
    vk_check({"kind": "explanation", "truth": "prose", "requires": requires, "forbids": list(forbids)}, text)


def as_t(expr):
    """The parsed expression with any symbol named t replaced by the real t used here."""
    return expr.subs({s: t for s in expr.free_symbols if s.name == "t"})


def number(tex):
    return parse_answer(tex.strip())


def ex_never_turns(text):
    """s = t^3 - 3t^2 + 5t for t >= 0. The answer must state v (in any equal form) with a lower bound equal to the
    true minimum of v for t >= 0 (which is positive), conclude no change of direction, and give the least speed and
    the time it occurs."""
    s = t**3 - 3 * t**2 + 5 * t
    v = diff(s, t)
    least_v = minimum(v, t, DOMAIN)
    if not least_v > 0:
        raise RuntimeError("v is not positive for every t >= 0; the question is wrong")
    least_speed = minimum(Abs(v), t, DOMAIN)
    when = solveset(v - least_speed, t, DOMAIN)
    phrases(text, [["never zero", "never 0"], "always positive", "never changes direction"],
            ["changes direction at", "at rest when"])
    m = re.search(r"v = (.+?) \\geqslant (-?[\d.]+)", text)
    if not m:
        raise AssertionError("the answer does not state v and a lower bound for it")
    if simplify(as_t(number(m.group(1))) - v) != 0:
        raise AssertionError(f"v is {v}, not {m.group(1)}")
    if number(m.group(2)) != least_v:
        raise AssertionError(f"the least value of v is {least_v}, not {m.group(2)}")
    m = re.search(r"[Ll]east speed \$(-?[\d.]+)\\ \\text\{m s\}\^\{-1\}\$, at \$t = (.+?)\$", text)
    if not m:
        raise AssertionError("the answer does not give the least speed and its time")
    if number(m.group(1)) != least_speed:
        raise AssertionError(f"the least speed is {least_speed}, not {m.group(1)}")
    if {as_t(number(m.group(2)))} != set(when):
        raise AssertionError(f"the least speed occurs at t in {when}, not {m.group(2)}")


CHECKS = {
    "ex-never-turns": ex_never_turns,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)
