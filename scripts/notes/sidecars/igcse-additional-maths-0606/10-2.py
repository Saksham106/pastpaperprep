"""SymPy assertions for 0606 lesson 10.2 (amplitude and period). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError). A numeric check gets verify(id, value, tolerance=...)
and declares its precision in NUMERIC.

Why a sidecar: several answers publish several labelled parts in one line, separated by `;`, e.g.
    \\text{amplitude} = 3; \\; 4 \\leqslant \\mathrm{f}(x) \\leqslant 10
    \\text{period} = 270^{\\circ} = \\frac{3\\pi}{2}
    y = 3\\cos\\frac{x}{4} - 5; \\; \\text{amplitude} = 3; \\; \\text{period} = 8\\pi; \\; -8 \\leqslant y \\leqslant -2
and ranges are written in function notation (a range in terms of x must FAIL), which the `inequality` kind can't read.
No declarative kind reads a labelled mix of an equation, amplitude, period (degrees and radians) and a range.

How the truths are built (no final answer is typed in):
  - amplitude = (max - min) / 2 and the range [min, max], from SymPy's maximum / minimum of the question's own function
    over one full period (which covers every value the function takes);
  - the period from the defining property: the smallest p > 0 among the candidates 2*pi*m/n (n <= 8, m <= 32) with
    f(x + p) - f(x) proved identically zero (mathparse.proves_zero), so a wrong period is never accepted;
  - a transformed graph's equation by applying the stated stretches and translation to cos x as substitutions;
  - a, b, c from the stated greatest / least values and the stated position of the first maximum, by solving
    the equations they give;
  - the number of solutions of sin x = 2 sin 3x on [0, 2pi] from solveset on that interval.
"""
import re
import sys
from pathlib import Path

from functools import lru_cache

from sympy import (
    N, EmptySet, Eq, Interval, Lambda, Rational, S, cos, imageset, maximum, minimum, nsimplify, pi, simplify, sin,
    solve, solveset, symbols,
)

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_numeric, parse_answer, parse_set, proves_zero  # noqa: E402

x = symbols("x", real=True)
a, b, c = symbols("a b c")
DEG = pi / 180


# ------------------------------------------------------------------------------------------------ truths

def period_of(f):
    """Smallest p > 0 (from the candidates 2pi*m/n, n <= 8, m <= 32) with f(x + p) == f(x) identically; f takes x in radians."""
    candidates = sorted({2 * pi * Rational(m, n) for n in range(1, 9) for m in range(1, 33)}, key=lambda v: float(v))
    for p in candidates:
        difference = f.subs(x, x + p) - f
        # Numeric screen first (cheap); a candidate is accepted only when the identity is proved symbolically.
        if any(abs(N(difference.subs(x, point), 30)) > 1e-20 for point in (Rational(3, 7), Rational(-11, 13), Rational(29, 5))):
            continue
        if proves_zero(difference):
            return p
    raise RuntimeError(f"no period found for {f}")


def extremes(f):
    p = period_of(f)
    return minimum(f, x, Interval(0, p)), maximum(f, x, Interval(0, p))


@lru_cache(None)
def ex_amplitude_range():
    f = 7 - 3 * cos(2 * x)
    low, high = extremes(f)
    return (high - low) / 2, Interval(low, high)


@lru_cache(None)
def check_range_sin4x():
    f = 2 * sin(4 * x) - 9
    low, high = extremes(f)
    return Interval(low, high)


@lru_cache(None)
def before_range_sin():
    return Interval(minimum(sin(x), x, Interval(0, 2 * pi)), maximum(sin(x), x, Interval(0, 2 * pi)))


@lru_cache(None)
def ex_period_both():
    """Period of 6 sin(4x/3) - 1 in radians; in degrees it is that times 180/pi."""
    p = period_of(6 * sin(Rational(4, 3) * x) - 1)
    return p / DEG, p


@lru_cache(None)
def ex_transform_cos():
    """cos x: stretch factor 3 parallel to y (y -> 3y), factor 4 parallel to x (x -> x/4), then 5 units down."""
    g = cos(x)
    g = 3 * g
    g = g.subs(x, x / 4)
    g = g - 5
    low, high = extremes(g)
    return g, (high - low) / 2, period_of(g), Interval(low, high)


@lru_cache(None)
def ex_abc_facts():
    """Greatest 8, least -4, first maximum for x > 0 at x = pi/10 (where b x = pi/2, as a > 0 and b > 0)."""
    solution = solve([Eq(c + a, 8), Eq(c - a, -4), Eq(b * pi / 10, pi / 2)], [a, b, c], dict=True)[0]
    f = solution[a] * sin(solution[b] * x) + solution[c]
    if simplify(f.subs(x, pi / 10) - 8) != 0:
        raise RuntimeError("the curve does not reach its greatest value at pi/10")
    return solution, period_of(f)


@lru_cache(None)
def check_count_crossings():
    return len(solveset(sin(x) - 2 * sin(3 * x), x, Interval(0, 2 * pi)))


# ------------------------------------------------------------------------------------------------ reading answers

def parts_of(tex):
    body = tex.strip()
    if not (body.startswith("$") and body.endswith("$")) or body.count("$") != 2:
        raise AssertionError(f"{tex!r}: write the answer as one $...$ statement")
    return [re.sub(r"^\\;\s*", "", part.strip()).strip() for part in re.split(r"(?<!\\);", body.strip("$"))]


def labelled(part, label):
    match = re.fullmatch(r"\\text\{\s*" + label + r"\s*\}\s*=\s*(.+)", part, re.S)
    if not match:
        raise AssertionError(f"{part!r}: expected \\text{{{label}}} = ...")
    return match.group(1).strip()


def same_value(text, truth, what):
    value = parse_answer(text)
    if simplify(value - truth) != 0:
        raise AssertionError(f"{what} is {truth}, not {text}")


def same_degrees(text, truth, what):
    match = re.fullmatch(r"(.+?)\s*\^\s*\{?\s*\\circ\s*\}?", text.strip())
    if not match:
        raise AssertionError(f"{text!r}: a period in degrees needs °")
    same_value(match.group(1), truth, what)


def same_radians(text, truth, what):
    if "circ" in text:
        raise AssertionError(f"{text!r}: a period in radians has no °")
    same_value(text, truth, what)


def same_range(part, truth, letter):
    """A range in terms of letter: `\\mathrm{f}(x)` for a function, or a bare `y`. No bare x may remain."""
    if letter == "y":
        replaced = part
        if not re.search(r"(?<![A-Za-z\\])y(?![A-Za-z])", part):
            raise AssertionError(f"{part!r}: a range of values of y is written in terms of y")
    else:
        pattern = r"\\mathrm\{" + letter + r"\}\(x\)"
        if not re.search(pattern, part):
            raise AssertionError(f"{part!r}: a range is written in terms of {letter}(x), not x")
        replaced = re.sub(pattern, "y", part)
    if re.search(r"(?<![A-Za-z\\])x(?![A-Za-z])", replaced):
        raise AssertionError(f"{part!r} still uses x")
    published = parse_set(replaced, "y")
    if published.complement(truth) != EmptySet or truth.complement(published) != EmptySet:
        raise AssertionError(f"{part!r} is not the range {truth}")


def count(tex, n):
    parts = parts_of(tex)
    if len(parts) != n:
        raise AssertionError(f"{tex!r} gives {len(parts)} part(s), {n} expected")
    return parts


def verify_amplitude_range(tex):
    amplitude, rng = ex_amplitude_range()
    first, second = count(tex, 2)
    same_value(labelled(first, "amplitude"), amplitude, "the amplitude")
    same_range(second, rng, "f")


def verify_range_only(truth, letter):
    def check(tex):
        (part,) = count(tex, 1)
        same_range(part, truth, letter)
    return check


def verify_period_both(tex):
    degrees, radians = ex_period_both()
    (part,) = count(tex, 1)
    pieces = [piece.strip() for piece in labelled(part, "period").split("=")]
    if len(pieces) != 2:
        raise AssertionError(f"{part!r}: give the period in degrees = in radians")
    same_degrees(pieces[0], degrees, "the period in degrees")
    same_radians(pieces[1], radians, "the period in radians")


def verify_transform_cos(tex):
    g, amplitude, period, rng = ex_transform_cos()
    equation, amp, per, values = count(tex, 4)
    match = re.fullmatch(r"y\s*=\s*(.+)", equation, re.S)
    if not match:
        raise AssertionError(f"{equation!r}: write the equation as y = ...")
    published = parse_answer(match.group(1))
    published = published.subs({s: x for s in published.free_symbols if s.name == "x"})
    if not proves_zero(published - g):
        raise AssertionError(f"the equation is y = {g}, not {match.group(1)}")
    same_value(labelled(amp, "amplitude"), amplitude, "the amplitude")
    same_radians(labelled(per, "period"), period, "the period")
    same_range(values, rng, "y")


def verify_abc_facts(tex):
    solution, period = ex_abc_facts()
    parts = parts_of(tex)
    if len(parts) != 2:
        raise AssertionError(f"{tex!r}: give a, b, c, then the period, separated by ;")
    names = {}
    for piece in re.split(r",\s*(?:\\;)?", parts[0]):
        match = re.fullmatch(r"\s*([abc])\s*=\s*(.+?)\s*", piece, re.S)
        if not match:
            raise AssertionError(f"{piece!r}: write each constant as a = ...")
        names[match.group(1)] = parse_answer(match.group(2))
    if set(names) != {"a", "b", "c"}:
        raise AssertionError(f"{parts[0]!r}: give a, b and c")
    for symbol in (a, b, c):
        if simplify(names[symbol.name] - solution[symbol]) != 0:
            raise AssertionError(f"{symbol} is {solution[symbol]}, not {names[symbol.name]}")
    same_radians(labelled(parts[1], "period"), period, "the period")


# ------------------------------------------------------------------------------------------------ the checks

CHECKS = {
    "before-range-sin": verify_range_only(before_range_sin(), "f"),
    "ex-amplitude-range": verify_amplitude_range,
    "check-range-sin4x": verify_range_only(check_range_sin4x(), "g"),
    "ex-period-both": verify_period_both,
    "ex-transform-cos": verify_transform_cos,
    "ex-abc-facts": verify_abc_facts,
    "check-count-crossings": lambda v, tolerance=None: check_numeric(v, check_count_crossings(), sf=None, dp=0, tolerance=tolerance),
}

NUMERIC = {
    "check-count-crossings": {"dp": 0},
}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    print("amplitude/range", ex_amplitude_range())
    print("range g", check_range_sin4x())
    print("period", ex_period_both())
    print("transform", ex_transform_cos())
    print("facts", ex_abc_facts())
    print("crossings", check_count_crossings())
