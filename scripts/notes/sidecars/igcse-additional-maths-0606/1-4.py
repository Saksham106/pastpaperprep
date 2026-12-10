"""SymPy assertions for 0606 lesson 1.4 (modulus functions and graphs). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError). A numeric check gets verify(id, value, tolerance=...)
and declares its precision in NUMERIC.

Why a sidecar: three kinds of answer no declarative kind reads.
  1. Sketches of y = |f(x)| described by their key features, in labelled groups separated by semicolons:
         On or above the $x$-axis; sharp corners on the $x$-axis at $(-2, 0)$ and $(8, 0)$;
         maximum point at $(3, 25)$; meets the $y$-axis at $(0, 16)$
     with "ends at" (a stated domain) and "asymptote $x = ...$" (tan) where the question asks for them, x-values in
     degrees (with °) or radians.
  2. "Find the two possible expressions for f(x)": a pair written with \\text{ or } or with \\pm.
  3. The values of k for which |f(x)| = k has exactly n solutions (`0 < k \\leqslant 1`, or `k = 0 \\text{ or } k > ...`),
     and a count of solutions.

How the truths are built from the question's own f (no answer is typed in):
  - sharp corners: the roots of f inside the domain (solveset) where f changes sign; touches: roots without a sign
    change. A root at an end of the domain is refused (none of these questions has one);
  - maximum points of |f|: the stationary points s of f strictly inside the domain with f(s) != 0 and
    f(s) * f''(s) < 0 (a minimum of f below the axis, or a maximum above it), at (s, |f(s)|);
  - y-intercept (0, |f(0)|); ends (lo, |f(lo)|) and (hi, |f(hi)|); tan asymptotes: solveset of cos(inner) = 0;
  - the pair: k from |k * g(0)| = |stated y-intercept| (solve), giving {k g, -k g};
  - the k values: the number of solutions of f = k or f = -k on the domain, at each critical height (0, the |f| values
    at stationary points of f and at the ends) and between and beyond them; the count is constant between critical
    heights because |f| is continuous and monotonic between those points.
"""
import re
import sys
from pathlib import Path

from sympy import (
    Abs, EmptySet, Eq, FiniteSet, Interval, N, Rational, S, Union, cos, diff, expand, nsimplify, oo, pi, simplify,
    sin, solve, solveset, symbols, tan,
)

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_numeric, parse_answer, parse_set  # noqa: E402

x = symbols("x", real=True)
k = symbols("k", real=True)
DEG = pi / 180


# ------------------------------------------------------------------------------------------------ truths

def ordered(values):
    return sorted(values, key=lambda v: float(N(v)))


def finite(found, what):
    if found == EmptySet:
        return []
    if not isinstance(found, FiniteSet):
        raise RuntimeError(f"{what}: SymPy returned {found}")
    return ordered(found)


def modulus_features(f, lo=-oo, hi=oo, degrees=False, inner=None):
    """Key features of y = |f(x)| for x (radians) in [lo, hi]."""
    inside = Interval.open(lo, hi)
    corners, touches = [], []
    for r in finite(solveset(f, x, Interval(lo, hi)), "roots"):
        if r in (lo, hi):
            raise RuntimeError(f"root {r} at an end of the domain")
        left, right = N(f.subs(x, r - Rational(1, 10**6))), N(f.subs(x, r + Rational(1, 10**6)))
        (corners if left * right < 0 else touches).append((r, S(0)))
    second = diff(f, x, 2)
    maxima = []
    for s in finite(solveset(diff(f, x), x, inside), "stationary points"):
        value = simplify(f.subs(x, s))
        if value != 0 and N(value * second.subs(x, s)) < 0:
            maxima.append((s, Abs(value)))
    features = {"corner": corners, "touch": touches, "max": maxima, "yint": [], "ends": [], "asym": []}
    if lo <= 0 <= hi:
        features["yint"] = [(S(0), Abs(f.subs(x, 0)))]
    if lo != -oo and hi != oo:
        features["ends"] = [(lo, Abs(f.subs(x, lo))), (hi, Abs(f.subs(x, hi)))]
    if inner is not None:
        features["asym"] = [(v, None) for v in finite(solveset(cos(inner), x, inside), "asymptotes")]
    if degrees:
        features = {key: [(simplify(px / DEG), py) for px, py in pts] for key, pts in features.items()}
    return features


def count_solutions(f, value, lo, hi):
    dom = Interval(lo, hi)
    found = solveset(f - value, x, dom)
    if value != 0:
        found = Union(found, solveset(f + value, x, dom))
    return len(finite(found, f"solutions of |f| = {value}"))


def k_values(f, lo, hi, n):
    """Every k for which |f(x)| = k has exactly n solutions on [lo, hi] (lo, hi may be -oo, oo)."""
    heights = {S(0)} | {simplify(Abs(f.subs(x, end))) for end in (S(lo), S(hi)) if end.is_finite}
    heights |= {simplify(Abs(f.subs(x, s))) for s in finite(solveset(diff(f, x), x, Interval(lo, hi)), "stationary")}
    heights = ordered(heights)
    pieces = []
    for i, h in enumerate(heights):
        if count_solutions(f, h, lo, hi) == n:
            pieces.append(FiniteSet(h))
        upper = heights[i + 1] if i + 1 < len(heights) else h + 2
        if count_solutions(f, (h + upper) / 2, lo, hi) == n:
            pieces.append(Interval.open(h, heights[i + 1]) if i + 1 < len(heights) else Interval.open(h, oo))
    return Union(*pieces)


def pair_from_intercept(shape, y_intercept):
    """The two cubics c * shape with |c * shape(0)| = y_intercept."""
    c = symbols("c", real=True)
    found = solve(Eq(Abs(c * shape.subs(x, 0)), y_intercept), c)
    if len(found) != 2:
        raise RuntimeError(f"expected two constants, got {found}")
    return [expand(v * shape) for v in found]


# ------------------------------------------------------------------------------------------------ reading answers

LABELS = [
    ("above", r"^On or above the \$x\$-axis$"),
    ("corner", r"corners? on the \$x\$-axis at"),
    ("touch", r"touch(es)? the \$x\$-axis at"),
    ("max", r"maximum points? at"),
    ("yint", r"meets the \$y\$-axis at"),
    ("ends", r"^ends at"),
    ("asym", r"^asymptotes?\b"),
]
DEGREE = re.compile(r"\^\s*\{?\s*\\circ\s*\}?")


def exact_number(tex, degrees, what):
    has_degree = bool(DEGREE.search(tex))
    value = parse_answer(DEGREE.sub("", tex).strip())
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
    body = re.sub(r"\\right\s*\)", ")", re.sub(r"\\left\s*\(", "(", math.strip()))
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
        if key in groups:
            raise AssertionError(f"{segment!r}: {key} given twice")
        if key == "above":
            groups[key] = []
            continue
        maths = [m for m in re.findall(r"\$([^$]+)\$", segment) if m.strip() not in ("x", "y")]
        if not maths:
            raise AssertionError(f"{segment!r}: no coordinates given")
        reader = read_vertical if key == "asym" else read_point
        groups[key] = [reader(m, degrees) for m in maths]
    return groups


def same_points(published, truth, what):
    if len(published) != len(truth):
        raise AssertionError(f"{what}: {len(published)} given, {len(truth)} expected ({truth})")
    for (px, py), (tx, ty) in zip(published, truth):
        if simplify(px - tx) != 0 or (ty is not None and simplify(py - ty) != 0):
            raise AssertionError(f"{what}: ({px}, {py}) given, ({tx}, {ty}) expected")


def sketch(features, needed, degrees):
    """Assertion for a sketch answer that must give exactly the `needed` groups, after 'On or above the x-axis'."""
    def check(text):
        if not text.startswith("On or above the $x$-axis"):
            raise AssertionError(f"{text!r}: y = |f(x)| is on or above the x-axis; say so first")
        groups = read_groups(text, degrees)
        want = set(needed) | {"above"}
        if set(groups) != want:
            raise AssertionError(f"the answer gives {sorted(groups)}, the question asks for {sorted(want)}")
        for key in needed:
            if not features[key]:
                raise RuntimeError(f"the truth has no {key} points; don't ask for them")
            same_points(groups[key], features[key], key)
        for key, pts in features.items():
            if pts and key not in needed and key in ("corner", "touch"):
                raise RuntimeError(f"the truth has {key} points {pts}; the answer must give them")
    return check


def one_math(text):
    maths = re.findall(r"\$([^$]+)\$", text)
    if len(maths) != 1 or text.strip() != f"${maths[0]}$":
        raise AssertionError(f"{text!r}: write the answer as one $...$ statement")
    return maths[0]


def check_pair(text, truths, letter):
    body = one_math(text)
    expressions = []
    for piece in re.split(r"\\text\{\s*or\s*\}", body):
        match = re.fullmatch(r"\s*\\mathrm\{" + letter + r"\}\(x\)\s*=\s*(.+?)\s*", piece, re.S)
        if not match:
            raise AssertionError(f"{piece!r}: write each answer as {letter}(x) = ...")
        rhs = match.group(1)
        if re.search(r"x\s*\^\s*\{?\s*3", rhs):
            raise AssertionError(f"{rhs!r}: the question asks for factorised form")
        if "\\pm" in rhs:
            expressions += [rhs.replace("\\pm", "+", 1), rhs.replace("\\pm", "-", 1)]
        else:
            expressions.append(rhs)
    if len(expressions) != 2:
        raise AssertionError(f"{text!r}: give both possible expressions")
    plain = symbols("x")
    published = [expand(parse_answer(e).subs(plain, x)) for e in expressions]
    for want in truths:
        if not any(simplify(got - want) == 0 for got in published):
            raise AssertionError(f"{text!r} does not include {want}")
    if simplify(published[0] - published[1]) == 0:
        raise AssertionError(f"{text!r}: the two expressions are the same")


def read_k_set(body):
    """`0 < k \\leqslant 1`, or pieces joined by \\text{ or }, where a piece may be a single value `k = 0`."""
    parts = []
    for piece in re.split(r"\\text\{\s*or\s*\}", body):
        single = re.fullmatch(r"\s*k\s*=\s*(.+?)\s*", piece, re.S)
        parts.append(FiniteSet(exact_number(single.group(1), None, "a value of k")) if single else parse_set(piece, "k"))
    return Union(*parts)


def check_k_set(text, truth):
    published = read_k_set(one_math(text))
    if published.complement(truth) != EmptySet or truth.complement(published) != EmptySet:
        raise AssertionError(f"{text!r} is not {truth}")


# ------------------------------------------------------------------------------------------------ the questions

LINEAR_EX = 5 * x - 3                     # ex-linear-v
LINEAR_CHECK = 9 - 2 * x                  # check-linear-v
QUAD_EX = x**2 - 6 * x - 16               # ex-quad-hump
QUAD_COUNT = 10 + x - 2 * x**2            # ex-quad-count: |f| = k with exactly two solutions, x any real
CUBIC_EX = (x + 1) * (x - 3) * (2 * x - 9)  # ex-cubic-reverse: corners at -1, 3, 4.5; y-intercept 54
CUBIC_CHECK = (x + 2) ** 2 * (x - 3)      # check-cubic-touch: touches at -2, corner at 3; y-intercept 24
COS_EX = 2 * cos(x) - 1                   # ex-trig-cos and ex-trig-k: 0 <= x <= 360 degrees
TAN_CHECK = 2 * tan(x / 2) - 2            # check-tan-sketch: 0 <= x <= 2 pi
SIN_CHECK = 3 * sin(2 * x) - 1            # check-sin-count: |f| = 2 for 0 <= x <= pi

CHECKS = {
    "ex-linear-v": sketch(modulus_features(LINEAR_EX), ["corner", "yint"], None),
    "check-linear-v": sketch(modulus_features(LINEAR_CHECK), ["corner", "yint"], None),
    "ex-quad-hump": sketch(modulus_features(QUAD_EX), ["corner", "max", "yint"], None),
    "ex-quad-count": lambda t: check_k_set(t, k_values(QUAD_COUNT, -oo, oo, 2)),
    "ex-cubic-reverse": lambda t: check_pair(t, pair_from_intercept(CUBIC_EX, 54), "f"),
    "check-cubic-touch": lambda t: check_pair(t, pair_from_intercept(CUBIC_CHECK, 24), "g"),
    "ex-trig-cos": sketch(modulus_features(COS_EX, 0, 2 * pi, degrees=True), ["corner", "max", "ends"], True),
    "ex-trig-k": lambda t: check_k_set(t, k_values(COS_EX, 0, 2 * pi, 4)),
    "check-tan-sketch": sketch(modulus_features(TAN_CHECK, 0, 2 * pi, inner=x / 2), ["asym", "corner", "ends"], False),
    "check-sin-count": lambda v, tolerance=None: check_numeric(v, count_solutions(SIN_CHECK, 2, 0, pi), sf=None, dp=0,
                                                               tolerance=tolerance),
}

NUMERIC = {
    "check-sin-count": {"dp": 0},
}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    print("linear ex", modulus_features(LINEAR_EX))
    print("linear check", modulus_features(LINEAR_CHECK))
    print("quad", modulus_features(QUAD_EX))
    print("quad count k=2", k_values(QUAD_COUNT, -oo, oo, 2), "k=3", k_values(QUAD_COUNT, -oo, oo, 3))
    print("cubic ex pair", pair_from_intercept(CUBIC_EX, 54), modulus_features(CUBIC_EX))
    print("cubic check pair", pair_from_intercept(CUBIC_CHECK, 24), modulus_features(CUBIC_CHECK))
    print("cos", modulus_features(COS_EX, 0, 2 * pi, degrees=True))
    print("cos k=4", k_values(COS_EX, 0, 2 * pi, 4), "k=2", k_values(COS_EX, 0, 2 * pi, 2))
    print("tan", modulus_features(TAN_CHECK, 0, 2 * pi, inner=x / 2))
    print("sin count", count_solutions(SIN_CHECK, 2, 0, pi))
