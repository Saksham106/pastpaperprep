"""SymPy assertions for 0606 lesson 10.3 (trigonometric graph sketches). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError). A numeric check gets verify(id, value, tolerance=...)
and declares its precision in NUMERIC.

Why a sidecar: the sketch answers are key features written in words with several labelled groups of points
(maxima, minima, ends, axis crossings, asymptotes), in degrees (with °) or radians (multiples of pi). Other answers
are sets of values of k read from a sketch, ranges written in function notation, points in degrees and lists of
asymptotes in degrees. No declarative kind reads these.

How the truths are built (no final answer is typed in). Every function is handled in radians; a degree question
converts its domain to radians and its x-values back to degrees at the end.
  - maxima and minima: the stationary points strictly inside the domain (solveset of f' = 0), classified by the sign
    of f'' there (never 0 for these functions);
  - axis crossings: solveset of f = 0 on the domain and f(0); ends: f at each end of the domain;
  - tan asymptotes: solveset of cos(bx) = 0 on the domain;
  - values of k with exactly n solutions: the number of solutions of f(x) = k (solveset on the domain) at every
    critical height (stationary values and end values), between neighbouring heights and outside them; the count is
    constant between critical heights because f is continuous and monotonic between its stationary points;
  - ranges: SymPy's minimum and maximum of f on the domain;
  - a, b, c of a tan curve: solve the equations the stated asymptotes and points give.
"""
import re
import sys
from pathlib import Path

from sympy import (
    EmptySet, Eq, FiniteSet, Interval, N, Rational, S, Union, cos, diff, maximum, minimum, nsimplify, pi, simplify,
    sin, solve, solveset, symbols, tan,
)

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_numeric, parse_answer, parse_set  # noqa: E402

x = symbols("x", real=True)
a, b, c = symbols("a b c")
DEG = pi / 180


# ------------------------------------------------------------------------------------------------ truths

def ordered(values):
    return sorted(values, key=lambda v: float(N(v)))


def finite(found, what):
    if not isinstance(found, FiniteSet):
        raise RuntimeError(f"{what}: SymPy returned {found}")
    return ordered(found)


def wave_features(f, lo, hi, degrees=False):
    """Key features of a continuous sin/cos curve y = f(x), x in radians on [lo, hi]."""
    dom = Interval(lo, hi)
    stationary = [s for s in finite(solveset(diff(f, x), x, dom), "stationary points") if s != lo and s != hi]
    second = diff(f, x, 2)
    maxima = [(s, f.subs(x, s)) for s in stationary if N(second.subs(x, s)) < 0]
    minima = [(s, f.subs(x, s)) for s in stationary if N(second.subs(x, s)) > 0]
    if len(maxima) + len(minima) != len(stationary):
        raise RuntimeError("a stationary point is not a maximum or a minimum")
    roots = solveset(f, x, dom)
    crossings = [] if roots == EmptySet else [(r, S(0)) for r in finite(roots, "x-intercepts")]
    features = {
        "max": maxima,
        "min": minima,
        "xint": crossings,
        "yint": [(S(0), f.subs(x, 0))] if lo <= 0 <= hi else [],
        "ends": [(lo, f.subs(x, lo)), (hi, f.subs(x, hi))],
    }
    return to_degrees(features) if degrees else features


def tan_features(f, inner, lo, hi):
    """Key features of y = f(x) = a tan(inner) + c, x in radians on [lo, hi]."""
    dom = Interval(lo, hi)
    asymptotes = finite(solveset(cos(inner), x, dom), "asymptotes")
    crossings = [(r, S(0)) for r in finite(solveset(f, x, dom), "x-intercepts")]
    for r, _ in crossings:
        if simplify(f.subs(x, r)) != 0:
            raise RuntimeError(f"{r} is not a root")
    return {
        "asym": [(v, None) for v in asymptotes],
        "xint": crossings,
        "yint": [(S(0), f.subs(x, 0))] if lo <= 0 <= hi else [],
        "ends": [(lo, f.subs(x, lo)), (hi, f.subs(x, hi))],
    }


def to_degrees(features):
    return {key: [(simplify(px / DEG), py) for px, py in pts] for key, pts in features.items()}


def count_solutions(f, k, lo, hi):
    found = solveset(f - k, x, Interval(lo, hi))
    if found == EmptySet:
        return 0
    return len(finite(found, f"solutions of f = {k}"))


def k_values(f, lo, hi, n):
    """Every k for which f(x) = k has exactly n solutions on [lo, hi] (f continuous, a sin or cos curve)."""
    dom = Interval(lo, hi)
    heights = {simplify(f.subs(x, s)) for s in finite(solveset(diff(f, x), x, dom), "stationary points")}
    heights |= {simplify(f.subs(x, lo)), simplify(f.subs(x, hi))}
    heights = ordered(heights)
    pieces = []
    tests = [(heights[0] - 1, Interval.open(-S.Infinity, heights[0]))]
    for i, h in enumerate(heights):
        tests.append((h, FiniteSet(h)))
        if i + 1 < len(heights):
            tests.append(((h + heights[i + 1]) / 2, Interval.open(h, heights[i + 1])))
    tests.append((heights[-1] + 1, Interval.open(heights[-1], S.Infinity)))
    for k, region in tests:
        if count_solutions(f, k, lo, hi) == n:
            pieces.append(region)
    return Union(*pieces)


# ------------------------------------------------------------------------------------------------ reading answers

LABELS = [
    ("asym", r"asymptote"),
    ("ends", r"\bends?\b"),
    ("max", r"maxim"),
    ("min", r"minim"),
    ("xint", r"\$x\$-axis"),
    ("yint", r"\$y\$-axis"),
]
DEGREE = re.compile(r"\^\s*\{?\s*\\circ\s*\}?")


def exact_number(tex, degrees, what):
    has_degree = bool(DEGREE.search(tex))
    body = DEGREE.sub("", tex).strip()
    value = parse_answer(body)
    if any(atom.is_Float for atom in value.atoms()):
        value = nsimplify(value, rational=True)
    if degrees is not None:
        if degrees and not has_degree and value != 0:
            raise AssertionError(f"{tex!r}: {what} in degrees needs °")
        if not degrees and has_degree:
            raise AssertionError(f"{tex!r}: this question is in radians, so no °")
    return value


def split_top(text):
    depth, out, cur = 0, [], ""
    for ch in text:
        if ch in "({":
            depth += 1
        elif ch in ")}":
            depth -= 1
        if ch == "," and depth == 0:
            out.append(cur)
            cur = ""
        else:
            cur += ch
    out.append(cur)
    return [p.strip() for p in out]


def read_point(math, degrees):
    body = math.strip()
    body = re.sub(r"\\left\s*\(", "(", body)
    body = re.sub(r"\\right\s*\)", ")", body)
    if not (body.startswith("(") and body.endswith(")")):
        raise AssertionError(f"{math!r}: expected a point (x, y)")
    parts = split_top(body[1:-1])
    if len(parts) != 2:
        raise AssertionError(f"{math!r}: a point has two coordinates")
    return exact_number(parts[0], degrees, "an x-coordinate"), exact_number(parts[1], None, "a y-coordinate")


def read_vertical(math, degrees):
    match = re.fullmatch(r"\s*x\s*=\s*(.+?)\s*", math, re.S)
    if not match:
        raise AssertionError(f"{math!r}: write an asymptote as x = ...")
    return exact_number(match.group(1), degrees, "an asymptote"), None


def read_groups(text, degrees):
    groups = {}
    for segment in re.split(r"(?<!\\);", text):
        segment = segment.strip()
        if not segment:
            continue
        keys = [key for key, pattern in LABELS if re.search(pattern, segment)]
        if len(keys) != 1:
            raise AssertionError(f"{segment!r}: cannot tell which feature this part gives")
        key = keys[0]
        maths = re.findall(r"\$([^$]+)\$", segment)
        maths = [m for m in maths if m.strip() not in ("x", "y")]
        if not maths:
            raise AssertionError(f"{segment!r}: no coordinates given")
        reader = read_vertical if key == "asym" else read_point
        if key in groups:
            raise AssertionError(f"{segment!r}: {key} given twice")
        groups[key] = [reader(m, degrees) for m in maths]
    return groups


def same_points(published, truth, what):
    if len(published) != len(truth):
        raise AssertionError(f"{what}: {len(published)} given, {len(truth)} expected")
    for (px, py), (tx, ty) in zip(published, truth):
        if simplify(px - tx) != 0 or (ty is not None and simplify(py - ty) != 0):
            raise AssertionError(f"{what}: ({px}, {py}) given, ({tx}, {ty}) expected")


def check_sketch(text, truth, needed, degrees):
    groups = read_groups(text, degrees)
    if set(groups) != set(needed):
        raise AssertionError(f"the answer gives {sorted(groups)}, the question asks for {sorted(needed)}")
    for key in needed:
        same_points(groups[key], truth[key], key)


def one_math(text):
    maths = re.findall(r"\$([^$]+)\$", text)
    if len(maths) != 1 or text.strip() != f"${maths[0]}$":
        raise AssertionError(f"{text!r}: write the answer as one $...$ statement")
    return maths[0]


def check_k_set(text, truth):
    published = parse_set(one_math(text), "k")
    if published.complement(truth) != EmptySet or truth.complement(published) != EmptySet:
        raise AssertionError(f"{text!r} is not {truth}")


def check_range(text, truth, letter):
    part = one_math(text)
    pattern = r"\\mathrm\{" + letter + r"\}\(x\)"
    if not re.search(pattern, part):
        raise AssertionError(f"{part!r}: a range is written in terms of {letter}(x), not x")
    replaced = re.sub(pattern, "y", part)
    if re.search(r"(?<![A-Za-z\\])x(?![A-Za-z])", replaced):
        raise AssertionError(f"{part!r} still uses x")
    published = parse_set(replaced, "y")
    if published.complement(truth) != EmptySet or truth.complement(published) != EmptySet:
        raise AssertionError(f"{part!r} is not the range {truth}")


def check_single_point(text, truth, degrees):
    got = read_point(one_math(text), degrees)
    same_points([got], [truth], "the point")


def check_asymptote_list(text, truth, degrees):
    maths = re.findall(r"\$([^$]+)\$", text)
    rest = re.sub(r"\$[^$]+\$", "", text).strip()
    if rest != "and":
        raise AssertionError(f"{text!r}: give only the asymptotes")
    published = [read_vertical(m, degrees) for m in maths]
    same_points(published, [(v, None) for v in truth], "the asymptotes")


def check_abc(text, truth):
    body = one_math(text)
    names = {}
    for piece in re.split(r",\s*(?:\\;)?", body):
        match = re.fullmatch(r"\s*([abc])\s*=\s*(.+?)\s*", piece, re.S)
        if not match:
            raise AssertionError(f"{piece!r}: write each constant as a = ...")
        names[match.group(1)] = parse_answer(match.group(2))
    if set(names) != {"a", "b", "c"}:
        raise AssertionError(f"{body!r}: give a, b and c")
    for symbol in (a, b, c):
        if simplify(names[symbol.name] - truth[symbol]) != 0:
            raise AssertionError(f"{symbol} is {truth[symbol]}, not {names[symbol.name]}")


# ------------------------------------------------------------------------------------------------ the questions

# Example 1: y = 2 sin(3x/2) + 1 for 0 <= x <= 360 degrees.
EX1 = 2 * sin(Rational(3, 2) * x) + 1
EX1_DOMAIN = (0, 2 * pi)
# Example 2: y = 6 cos(2x/3) + 3 for -3pi/4 <= x <= 3pi.
EX2 = 6 * cos(Rational(2, 3) * x) + 3
EX2_DOMAIN = (-3 * pi / 4, 3 * pi)


def minimum_left_point():
    """y = 2 sin 6x + 3 for -60 <= x <= 30 degrees: its only minimum point (left of the y-axis)."""
    minima = wave_features(2 * sin(6 * x) + 3, -pi / 3, pi / 6, degrees=True)["min"]
    if len(minima) != 1:
        raise RuntimeError(f"expected one minimum point, got {minima}")
    return minima[0]


def tan_abc_degrees():
    """Neighbouring asymptotes x = 60 and 180 degrees; through (30, 0) and (-30, -6). Angles in degrees."""
    return solve([Eq(180 / b, 180 - 60), Eq(a * tan(b * 30 * DEG) + c, 0), Eq(a * tan(b * (-30) * DEG) + c, -6)],
                 [a, b, c], dict=True)[0]


def tan_abc_radians():
    """Neighbouring asymptotes x = pi/6 and pi/2; through (pi/4, -2) and (5pi/12, 6)."""
    solutions = solve([Eq(pi / b, pi / 2 - pi / 6), Eq(a * tan(b * pi / 4) + c, -2),
                       Eq(a * tan(b * 5 * pi / 12) + c, 6)], [a, b, c], dict=True)
    if len(solutions) != 1:
        raise RuntimeError(f"expected one solution, got {solutions}")
    return solutions[0]


def tan_asymptotes_degrees():
    """y = 2 tan(x/3) - 1 for -360 <= x <= 360 degrees."""
    found = finite(solveset(cos(x / 3), x, Interval(-2 * pi, 2 * pi)), "asymptotes")
    return [simplify(v / DEG) for v in found]


def x_axis_count():
    """y = 4 sin(3x/4) + 1 for 0 <= x <= 2pi."""
    return count_solutions(4 * sin(Rational(3, 4) * x) + 1, 0, 0, 2 * pi)


def largest_tan_crossing_degrees():
    """y = 2 tan(2x/3) - 3 for 0 <= x <= 450 degrees: the largest x where it meets the x-axis, in degrees."""
    roots = finite(solveset(2 * tan(Rational(2, 3) * x) - 3, x, Interval(0, 450 * DEG)), "x-intercepts")
    return roots[-1] / DEG


def range_on(f, lo, hi):
    return Interval(minimum(f, x, Interval(lo, hi)), maximum(f, x, Interval(lo, hi)))


CHECKS = {
    "ex-sketch-sin-degrees": lambda t: check_sketch(t, wave_features(EX1, *EX1_DOMAIN, degrees=True),
                                                    ["max", "min", "xint", "yint"], True),
    "check-min-left": lambda t: check_single_point(t, minimum_left_point(), True),
    "ex-sketch-cos-radians": lambda t: check_sketch(t, wave_features(EX2, *EX2_DOMAIN),
                                                    ["ends", "max", "min", "xint", "yint"], False),
    "check-x-axis-count": lambda v, tolerance=None: check_numeric(v, x_axis_count(), sf=None, dp=0, tolerance=tolerance),
    "ex-sketch-tan": lambda t: check_sketch(t, tan_features(3 * tan(2 * x) + 3, 2 * x, -pi / 2, pi / 2),
                                            ["asym", "ends", "xint", "yint"], False),
    "check-tan-asymptotes": lambda t: check_asymptote_list(t, tan_asymptotes_degrees(), True),
    "check-tan-crossing-p2": lambda v, tolerance=None: check_numeric(v, largest_tan_crossing_degrees(), sf=None, dp=1,
                                                                    tolerance=tolerance),
    "check-tan-abc": lambda t: check_abc(t, tan_abc_radians()),
    "ex-k-four-solutions": lambda t: check_k_set(t, k_values(EX1, *EX1_DOMAIN, 4)),
    "check-k-three": lambda t: check_k_set(t, k_values(EX2, *EX2_DOMAIN, 3)),
    "ex-range-part-wave": lambda t: check_range(t, range_on(4 * sin(Rational(2, 3) * x) - 1, 0, 315 * DEG), "f"),
    "check-range-part": lambda t: check_range(t, range_on(3 * cos(x / 2) + 1, 0, 4 * pi / 3), "g"),
}

NUMERIC = {
    "check-x-axis-count": {"dp": 0},
    "check-tan-crossing-p2": {"dp": 1},
}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    print("ex1", wave_features(EX1, *EX1_DOMAIN, degrees=True))
    print("ex2", wave_features(EX2, *EX2_DOMAIN))
    print("tan", tan_features(3 * tan(2 * x) + 3, 2 * x, -pi / 2, pi / 2))
    print("min left", minimum_left_point())
    print("tan asymptotes", tan_asymptotes_degrees())
    print("tan abc deg", tan_abc_degrees(), "rad", tan_abc_radians())
    print("x-axis count", x_axis_count(), "tan crossing", N(largest_tan_crossing_degrees()))
    print("k four", k_values(EX1, *EX1_DOMAIN, 4), "k three", k_values(EX2, *EX2_DOMAIN, 3))
    print("ranges", range_on(4 * sin(Rational(2, 3) * x) - 1, 0, 315 * DEG), range_on(3 * cos(x / 2) + 1, 0, 4 * pi / 3))
