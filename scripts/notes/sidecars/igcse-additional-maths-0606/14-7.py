"""SymPy assertions for 0606 lesson 14.7 (connected rates, increments and approximations). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar:
- Small-increment answers are written `\\delta y \\approx 36h`: an approximate change that is a multiple of h. The
  declarative kinds refuse \\approx unless the value is a bare rounded number, so `increment` reads the coefficient of
  h (exact, or rounded to 3 s.f. when `sf` is given) and compares it with dy/dx at the starting x times the sign of
  delta x. A reverse answer `\\delta x \\approx 0.16` is compared exactly with delta y / (dy/dx).
- ex-pyramid has two parts, a show-that (V in terms of h) and a rate, published together; both are checked.
Every truth is computed here from the question's data (the function, the starting value, the rates).
"""
import re
import sys
from pathlib import Path

from sympy import Rational, diff, nsimplify, simplify, solve, sqrt, symbols, cos

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_rounded, parse_answer  # noqa: E402

x, h = symbols("x h", positive=True)


def as_symbol(expr, sym):
    """The parsed expression with any free symbol named like `sym` replaced by `sym` itself."""
    return expr.subs({s: sym for s in expr.free_symbols if s.name == sym.name})


def increment(tex, name, truth, step=True, sf=None):
    """`\\delta <name> \\approx <coefficient>h` (step=True) or `\\delta <name> \\approx <value>` (step=False)."""
    m = re.fullmatch(r"\$\\delta (\w) \\approx (.+)\$", tex.strip())
    if not m:
        raise ValueError(f"{tex!r} is not written as \\delta {name} \\approx ...")
    if m.group(1) != name:
        raise AssertionError(f"{tex!r} gives the change in {m.group(1)}, not in {name}")
    body = m.group(2).strip()
    if step:
        if not body.endswith("h"):
            raise AssertionError(f"{tex!r} is not a multiple of h")
        coefficient = body[:-1].strip()
        if coefficient in ("", "+"):
            coefficient = "1"
        elif coefficient == "-":
            coefficient = "-1"
    else:
        coefficient = body
    if sf is not None:
        check_rounded(r"\approx " + coefficient, truth, sf=sf)
        return
    published = nsimplify(parse_answer(coefficient), rational=True)
    if simplify(published - truth) != 0:
        raise AssertionError(f"published coefficient {published} is not {truth}")


def ex_pyramid(tex):
    """(a) V in terms of h: water surface side s = (30/20) h by similar triangles, V = (1/3) s^2 h.
    (b) dV/dt = 12; at V = 162 solve for h, then dh/dt = 12 / V'(h)."""
    side = Rational(30, 20) * h
    volume = Rational(1, 3) * side**2 * h
    parts = [p.strip() for p in tex.strip().strip("$").split(r", \;")]
    if len(parts) != 2:
        raise ValueError(f"{tex!r} should give V and dh/dt separated by ', \\;'")
    v_text, rate_text = parts
    if not v_text.startswith("V ="):
        raise AssertionError("part (a) must state V = ...")
    claimed = as_symbol(parse_answer("$" + v_text + "$"), h)
    if simplify(claimed - volume) != 0:
        raise AssertionError(f"V is {volume}, not {claimed}")
    if not rate_text.startswith(r"\frac{\mathrm{d}h}{\mathrm{d}t} ="):
        raise AssertionError("part (b) must state dh/dt = ...")
    rate_text = re.sub(r"\\text\{[^}]*\}(\^\{-1\})?\s*$", "", rate_text).strip()
    depth = [r for r in solve(volume - 162, h) if r.is_positive]
    if len(depth) != 1:
        raise RuntimeError("expected one positive depth")
    truth = Rational(12) / diff(volume, h).subs(h, depth[0])
    published = nsimplify(parse_answer("$" + rate_text + "$"), rational=True)
    if simplify(published - truth) != 0:
        raise AssertionError(f"dh/dt is {truth}, not {published}")


def ex_increment_exact(tex):
    y = (x**2 + 7) ** Rational(3, 2)
    increment(tex, "y", diff(y, x).subs(x, 3) * 1)  # x increases: delta x = +h


def check_increment_quotient(tex):
    y = 6 * x / (x**2 + 2)
    increment(tex, "y", diff(y, x).subs(x, 2) * -1)  # x decreases: delta x = -h


def ex_increment_trig(tex):
    y = (2 + cos(x)) ** 3
    increment(tex, "y", diff(y, x).subs(x, Rational(6, 5)) * 1, sf=3)  # radians, delta x = +h


def ex_increment_reverse(tex):
    y = sqrt(3 * x + 7)
    start = [r for r in solve(y - 5, x)]
    if len(start) != 1:
        raise RuntimeError("expected one starting x")
    increment(tex, "x", Rational(6, 100) / diff(y, x).subs(x, start[0]), step=False)


CHECKS = {
    "ex-pyramid": ex_pyramid,
    "ex-increment-exact": ex_increment_exact,
    "check-increment-quotient": check_increment_quotient,
    "ex-increment-trig": ex_increment_trig,
    "ex-increment-reverse": ex_increment_reverse,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)
