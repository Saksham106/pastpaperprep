"""SymPy assertions for 0606 lesson 12.2 (general term of a binomial expansion). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError). A numeric check gets verify(id, value, tolerance=...)
and must declare its required precision in NUMERIC.

Why a sidecar:
  - ex-show-no-constant is a "show that": its answer is prose that claims the power of x in the general term and the
    value of r that would make it zero. The `explanation` kind matches phrases only, so the claimed power and r are
    parsed and compared with values computed from the bracket, and the full expansion is checked to have no constant.
  - check-which-term asks for a term's position. The truth expands the bracket, orders the terms by descending powers
    of x and counts to the constant term, so it does not reuse the lesson's r + 1 rule.
"""
import re
import sys
from pathlib import Path

from sympy import Symbol, expand, simplify, solve

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer  # noqa: E402

x = Symbol("x")
r = Symbol("r")


# ---------------------------------------------------------------------------------------------------- truths

def show_no_constant():
    """(2x^5 + 1/x^2)^6: power of x in C(6, r)(2x^5)^(6 - r)(1/x^2)^r, the r that makes it 0, and the expansion's constant."""
    n, power_a, power_b = 6, 5, -2
    power = expand(power_a * (n - r) + power_b * r)
    roots = solve(power, r)
    root = roots[0] if len(roots) == 1 else None
    constant = expand((2 * x**5 + 1 / x**2) ** n).coeff(x, 0)
    return power, root, constant


def which_term():
    """Position, counted from the highest power of x, of the constant term of (x^4 + 1/x^2)^9."""
    terms = expand((x**4 + 1 / x**2) ** 9).as_ordered_terms()
    powers = sorted((term.as_coeff_exponent(x)[1] for term in terms), reverse=True)
    if powers.count(0) != 1:
        raise RuntimeError(f"expected one constant term, got powers {powers}")
    return powers.index(0) + 1


# ---------------------------------------------------------------------------------------------------- readers

def maths(text):
    return re.findall(r"\$([^$]+)\$", text)


def check_show_no_constant(text):
    power, root, constant = show_no_constant()
    if root is None or constant != 0:
        raise RuntimeError("the set-up no longer matches the question")
    if root.is_integer:
        raise RuntimeError("r is a whole number, so the expansion has a constant term")
    segments = maths(text)
    powers = [s for s in segments if "=" not in s and "r" in s]
    if not powers or any(simplify(parse_answer(s).subs(Symbol("r"), r) - power) != 0 for s in powers):
        raise AssertionError(f"the published power of x {powers} is not {power}")
    roots = [s for s in segments if s.replace(" ", "").startswith("r=")]
    if len(roots) != 1 or simplify(parse_answer(roots[0]) - root) != 0:
        raise AssertionError(f"the published r {roots} is not {root}")
    words = re.sub(r"\s+", " ", text.lower())
    if "not a whole number" not in words:
        raise AssertionError("the answer must say that r is not a whole number")
    if "no term independent of" not in words:
        raise AssertionError("the answer must conclude that there is no term independent of x")


def check_which_term(value, tolerance=None):
    if tolerance not in (None, 0):
        raise AssertionError(f"tolerance {tolerance}: a term's position is exact")
    if float(value) != which_term():
        raise AssertionError(f"published {value} is not term {which_term()}")


CHECKS = {
    "ex-show-no-constant": check_show_no_constant,
    "check-which-term": check_which_term,
}

NUMERIC = {
    "check-which-term": {"dp": 0},
}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    print(show_no_constant(), which_term())
    good = (
        "The power of $x$ in the general term is $30 - 7r$, and $30 - 7r = 0$ gives $r = \\frac{30}{7}$. "
        "This is not a whole number, so there is no term independent of $x$."
    )
    verify("ex-show-no-constant", good)
    verify("check-which-term", 7, 0)
    bad = [
        good.replace("30 - 7r$,", "30 - 5r$,"),
        good.replace("\\frac{30}{7}", "\\frac{30}{5}"),
        good.replace("not a whole number", "a whole number"),
    ]
    for wrong in bad:
        try:
            verify("ex-show-no-constant", wrong)
        except AssertionError:
            continue
        raise SystemExit(f"accepted {wrong}")
    for wrong in (6, 8):
        try:
            verify("check-which-term", wrong, 0)
        except AssertionError:
            continue
        raise SystemExit(f"accepted {wrong}")
    print("ok")
