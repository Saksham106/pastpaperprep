"""SymPy assertions for 0606 lesson 14.10 (integration as reverse differentiation). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: ex-show-that-exp has two parts published together, a "show that" derivative and a "hence" integral.
No declarative kind reads both, so each part is checked here:
  (a) the published derivative equals d/dx[(x^2 - 1) e^(x^2)] computed by SymPy AND equals the target the question
      prints (2x^3 e^(x^2)), so the shown result is both true and the one asked for;
  (b) the published antiderivative differentiates to the integrand x^3 e^(x^2) (mathparse's check_antiderivative),
      it ends with the arbitrary constant + c (checked here: check_antiderivative ignores a missing constant), and
      its left side names that integral.
"""
import re
import sys
from pathlib import Path

from sympy import exp, diff, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_antiderivative, parse_answer, proves_zero  # noqa: E402

x = symbols("x")


def parts(tex):
    """'(a) $...$ (b) $...$' -> {'a': '...', 'b': '...'} (the maths inside each part's $...$)."""
    found = dict(re.findall(r"\((a|b)\)\s*\$([^$]+)\$", tex))
    if set(found) != {"a", "b"}:
        raise ValueError(f"{tex!r} should give parts (a) and (b), each as $...$")
    return found


def rhs(maths):
    if "=" not in maths:
        raise AssertionError(f"{maths!r} is not written as an equation")
    left, right = maths.rsplit("=", 1)
    return left.strip(), right.strip()


def ex_show_that_exp(tex):
    found = parts(tex)
    function = (x**2 - 1) * exp(x**2)
    target = 2 * x**3 * exp(x**2)  # the result the question prints
    integrand = x**3 * exp(x**2)
    if not proves_zero(diff(function, x) - target):
        raise RuntimeError("the printed result is not the derivative of the given function")
    left, right = rhs(found["a"])
    if r"(x^2 - 1)\mathrm{e}^{x^2}" not in left.replace("\\left[", "").replace("\\right]", ""):
        raise AssertionError(f"part (a) does not differentiate (x^2 - 1)e^(x^2): {left!r}")
    published = parse_answer("$" + right + "$")
    published = published.subs({s: x for s in published.free_symbols if s.name == "x"})
    if not proves_zero(published - diff(function, x)) or not proves_zero(published - target):
        raise AssertionError(f"part (a) gives {published}, not {target}")
    left, right = rhs(found["b"])
    if not left.startswith(r"\int x^3\mathrm{e}^{x^2}"):
        raise AssertionError(f"part (b) does not integrate x^3 e^(x^2): {left!r}")
    if not re.search(r"\+\s*c$", right):
        raise AssertionError(f"part (b) has no arbitrary constant + c: {right!r}")
    check_antiderivative("$" + right + "$", integrand)


CHECKS = {
    "ex-show-that-exp": ex_show_that_exp,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)
