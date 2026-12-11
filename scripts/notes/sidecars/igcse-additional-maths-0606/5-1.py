"""SymPy assertions for 0606 lesson 5.1 (solving simultaneous equations). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError). A numeric check gets verify(id, value, tolerance=...)
and must declare its required precision in NUMERIC.

Why a sidecar: three answers need more than the `solutions` kind reads.
  - ex-divide: SymPy's solve also returns the complex solutions of x^3 = 8; only the REAL pairs are wanted.
  - ex-reverse-k: a constant k, then the other solution pair ("k = 2; x = ..., y = ...").
  - ex-show-that: a "show that" equation in x, then the real solution pairs ("x^4 - ... = 0; x = ..., y = ... or ...").

How the truths are built (no final answer is typed in): every solution set is solve() of the question's own two
equations, filtered to real pairs; k comes from substituting the given solution into the equation that contains k; the
show-that target is the second equation with y = 6/x substituted, multiplied by x^2 (proved equal symbolically).
Published pairs are read as `x = a, y = b` pieces separated by `\\text{ or }` and compared as a set: same count, every
true pair present, each x with its own y.
"""
import re
import sys
from pathlib import Path

from sympy import Eq, expand, simplify, solve, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_same_equation, parse_assignments, proves_zero  # noqa: E402

x, y, k = symbols("x y k")


# ------------------------------------------------------------------------------------------------ truth machinery

def real_pairs(equations):
    """Every real solution (x, y) of the system, from solve()."""
    found = []
    for item in solve(equations, [x, y], dict=True):
        pair = (simplify(item[x]), simplify(item[y]))
        if all(value.is_real for value in pair):
            found.append(pair)
    if not found:
        raise RuntimeError(f"{equations} has no real solution")
    return found


def divide_truth():
    """x^2 y = 12 and x y^2 = 18."""
    return real_pairs([Eq(x**2 * y, 12), Eq(x * y**2, 18)])


def reverse_truth():
    """y = 2x - 1 and x^2 + kxy = 16 have the solution (2, 3): k from that, then every other real pair."""
    ks = solve(Eq((x**2 + k * x * y).subs({x: 2, y: 3}), 16), k)
    if len(ks) != 1:
        raise RuntimeError("k should be unique")
    k0 = ks[0]
    if simplify((2 * x - 1).subs(x, 2) - 3) != 0:
        raise RuntimeError("(2, 3) is not on the line")
    pairs = real_pairs([Eq(y, 2 * x - 1), Eq(x**2 + k0 * x * y, 16)])
    others = [pair for pair in pairs if simplify(pair[0] - 2) != 0 or simplify(pair[1] - 3) != 0]
    if len(others) != 1:
        raise RuntimeError("there should be exactly one other pair")
    return k0, others


def show_that_target():
    """Eliminate y from x^2 - y^2 = 5 using xy = 6 (y = 6/x, x != 0), then clear the fraction: x^2 times the result."""
    eliminated = (x**2 - y**2 - 5).subs(y, 6 / x)
    target = expand(eliminated * x**2)
    if not proves_zero(target - x**2 * eliminated):
        raise RuntimeError("clearing the fraction changed the equation")
    return target


def show_that_pairs():
    return real_pairs([Eq(x**2 - y**2, 5), Eq(x * y, 6)])


# ------------------------------------------------------------------------------------------------ reading answers

def body(tex):
    return tex.strip().strip("$").strip()


def same_pairs(tex, truth):
    """`x = a, y = b \\text{ or } x = c, y = d` lists exactly the true pairs (any order of pairs)."""
    chunks = [chunk for chunk in re.split(r"\\text\{\s*or\s*\}", tex) if chunk.strip()]
    published = []
    for chunk in chunks:
        values = parse_assignments(chunk)
        if set(values) != {"x", "y"}:
            raise AssertionError(f"{chunk!r}: each solution names x and y once")
        published.append((values["x"], values["y"]))
    if len(published) != len(truth):
        raise AssertionError(f"{tex!r} gives {len(published)} pair(s), {len(truth)} expected")
    remaining = list(published)
    for want in truth:
        match = next((i for i, got in enumerate(remaining)
                      if simplify(got[0] - want[0]) == 0 and simplify(got[1] - want[1]) == 0), None)
        if match is None:
            raise AssertionError(f"the pair x = {want[0]}, y = {want[1]} is missing from {tex!r}")
        remaining.pop(match)


def check_divide(tex):
    same_pairs(body(tex), divide_truth())


def check_reverse(tex):
    first, sep, second = body(tex).partition(";")
    if not sep:
        raise ValueError(f"{tex!r}: give k, then ; then the other solution")
    k0, others = reverse_truth()
    values = parse_assignments(first)
    if set(values) != {"k"}:
        raise AssertionError(f"{first!r} should give k only")
    if simplify(values["k"] - k0) != 0:
        raise AssertionError(f"k = {values['k']} is not {k0}")
    same_pairs(second, others)


def check_show_that(tex):
    first, sep, second = body(tex).partition(";")
    if not sep:
        raise ValueError(f"{tex!r}: give the equation, then ; then the solutions")
    if "y" in first:
        raise AssertionError(f"{first!r}: y should be eliminated")
    check_same_equation(first, show_that_target())
    same_pairs(second, show_that_pairs())


CHECKS = {
    "ex-divide": check_divide,
    "ex-reverse-k": check_reverse,
    "ex-show-that": check_show_that,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    print("divide", divide_truth())
    print("reverse", reverse_truth())
    print("show-that", show_that_target(), show_that_pairs())
