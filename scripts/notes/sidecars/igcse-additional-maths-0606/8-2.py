"""SymPy assertions for 0606 lesson 8.2 (circle-line intersections). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: these answers mix words and maths (a "show that" conclusion plus the point of contact; a verdict and a
discriminant for each of two lines; two values of a constant, each with its point of contact; two points plus a chord
length; a word verdict in multiple choice computed from the discriminant). No single verify kind reads those, so each
answer is split into its $...$ pieces and every piece is checked.

How the truths are built (no final answer is typed in):
  - the line is substituted into the circle with SymPy, giving a quadratic in one variable;
  - the verdict comes from the sign of that quadratic's discriminant (after dividing out the common factor, as the
    lesson's working does, which keeps the sign);
  - points come from solving the circle and the line together; a chord length is the distance between them;
  - a tangent's constant comes from setting the discriminant to 0, and its point of contact from the repeated root.
"""
import re
import sys
from pathlib import Path

from sympy import Poly, discriminant, expand, simplify, solve, sqrt, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer, parse_point  # noqa: E402

x, y, k = symbols("x y k")


# ------------------------------------------------------------------------------------------------ truth machinery

def reduced_quadratic(expr, var):
    """The quadratic expr = 0 in var with its common factor divided out (the sign of the leading term kept)."""
    poly = Poly(expand(expr), var)
    if poly.degree() != 2:
        raise RuntimeError(f"{expr} = 0 is not a quadratic in {var}")
    _, primitive = poly.primitive()
    return primitive


def verdict(disc):
    if disc > 0:
        return "chord"
    if disc == 0:
        return "tangent"
    return "misses"


def meeting_points(circle, line):
    sols = solve([circle, line], [x, y], dict=True)
    if any(not (s[x].is_real and s[y].is_real) for s in sols):
        raise RuntimeError("expected real meeting points")
    return sorted(((s[x], s[y]) for s in sols), key=lambda p: float(p[0]))


def ex_chord_length():
    """x + 3y = 4 and x^2 + y^2 - 4x + 2y - 20 = 0: the two points (left to right) and AB."""
    circle = x**2 + y**2 - 4 * x + 2 * y - 20
    points = meeting_points(circle, x + 3 * y - 4)
    (x1, y1), (x2, y2) = points
    return points, sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2)


def ex_show_tangent():
    """3x + y = 5 and (x + 2)^2 + (y - 1)^2 = 10: discriminant of the reduced quadratic in x, and the contact point."""
    circle = (x + 2) ** 2 + (y - 1) ** 2 - 10
    q = reduced_quadratic(circle.subs(y, 5 - 3 * x), x)
    points = meeting_points(circle, 3 * x + y - 5)
    return q.discriminant(), points


def ex_chord_or_miss():
    """(x - 1)^2 + (y + 3)^2 = 8 with (a) y = x + 2, (b) y = x - 6: (discriminant, verdict) for each line."""
    circle = (x - 1) ** 2 + (y + 3) ** 2 - 8
    result = []
    for c in (2, -6):
        disc = reduced_quadratic(circle.subs(y, x + c), x).discriminant()
        result.append((disc, verdict(disc)))
    return result


def ex_tangent_values():
    """y = x + k tangent to x^2 + y^2 - 8x + 2y + 9 = 0: [(k, contact point)] in increasing k."""
    circle = x**2 + y**2 - 8 * x + 2 * y + 9
    q = expand(circle.subs(y, x + k))
    result = []
    for value in sorted(solve(discriminant(q, x), k)):
        xs = solve(q.subs(k, value), x)
        if len(xs) != 1:
            raise RuntimeError(f"k = {value} does not give a repeated root")
        result.append((value, (xs[0], xs[0] + value)))
    return result


def check_classify_truth():
    """y = 3x + 21 and x^2 + y^2 + 8x - 2y + 7 = 0."""
    circle = x**2 + y**2 + 8 * x - 2 * y + 7
    return verdict(reduced_quadratic(circle.subs(y, 3 * x + 21), x).discriminant())


# ------------------------------------------------------------------------------------------------ reading answers

def pieces(tex):
    found = re.findall(r"\$(.+?)\$", tex, re.S)
    if not found:
        raise ValueError(f"no maths in {tex!r}")
    return found


def words(tex):
    return re.sub(r"\$(.+?)\$", " ", tex, flags=re.S).lower()


def same_point(piece, want):
    got = parse_point(piece)
    if len(got) != 2 or any(simplify(g - w) != 0 for g, w in zip(got, want)):
        raise AssertionError(f"{piece!r} is not the point {want}")


def same_value(piece, want):
    got = parse_answer(piece)
    if simplify(got - want) != 0:
        raise AssertionError(f"{piece!r} is not {want}")


VERDICT_WORDS = {
    "chord": ("chord",),
    "tangent": ("tangent",),
    "misses": ("does not meet", "no points"),
}


def says(text, label):
    """The text names this verdict and no other."""
    hit = any(phrase in text for phrase in VERDICT_WORDS[label])
    others = [other for other in VERDICT_WORDS if other != label and any(p in text for p in VERDICT_WORDS[other])]
    if not hit or others:
        raise AssertionError(f"{text!r} does not say '{label}' alone")


def check_chord_length(tex, truth):
    """`$(x1, y1)$ and $(x2, y2)$; $AB = L$`."""
    points, length = truth
    maths = pieces(tex)
    if len(maths) != 3:
        raise AssertionError(f"{tex!r} needs two points and the length")
    for piece, point in zip(maths[:2], points):
        same_point(piece, point)
    if not maths[2].replace(" ", "").startswith("AB="):
        raise AssertionError(f"{maths[2]!r} must give AB")
    same_value(maths[2], length)


def check_show_tangent(tex, truth):
    """`$b^2 - 4ac = 0$, so the line is a tangent; point of contact $(p, q)$`."""
    disc, points = truth
    if disc != 0 or len(points) != 1:
        raise RuntimeError("the question's line is not a tangent")
    maths = pieces(tex)
    if len(maths) != 2:
        raise AssertionError(f"{tex!r} needs the discriminant and the point of contact")
    if not maths[0].replace(" ", "").startswith("b^2-4ac="):
        raise AssertionError(f"{maths[0]!r} must give b^2 - 4ac")
    same_value(maths[0], disc)
    says(words(tex), "tangent")
    same_point(maths[1], points[0])


def check_chord_or_miss(tex, truth):
    """`(a) <verdict> ($b^2 - 4ac = d$); (b) <verdict> ($b^2 - 4ac = d$)`."""
    parts = re.split(r"\(b\)", tex)
    if len(parts) != 2 or "(a)" not in parts[0]:
        raise AssertionError(f"{tex!r} needs parts (a) and (b)")
    for part, (disc, label) in zip(parts, truth):
        maths = pieces(part)
        if len(maths) != 1 or not maths[0].replace(" ", "").startswith("b^2-4ac="):
            raise AssertionError(f"{part!r} needs one b^2 - 4ac value")
        same_value(maths[0], disc)
        says(words(part), label)


def check_tangent_values(tex, truth):
    """`$k = k1$, touching at $(p1, q1)$; $k = k2$, touching at $(p2, q2)$` in increasing k."""
    maths = pieces(tex)
    if len(maths) != 2 * len(truth):
        raise AssertionError(f"{tex!r} needs {len(truth)} values of k, each with its point")
    for i, (value, point) in enumerate(truth):
        if not maths[2 * i].replace(" ", "").startswith("k="):
            raise AssertionError(f"{maths[2 * i]!r} must give k")
        same_value(maths[2 * i], value)
        same_point(maths[2 * i + 1], point)


CLASSIFY_OPTIONS = {
    "chord": "Chord: it crosses the circle twice",
    "tangent": "Tangent: it touches the circle once",
    "misses": "Neither: it never reaches the circle",
}


def check_classify(text, truth):
    if text.strip() != CLASSIFY_OPTIONS[truth]:
        raise AssertionError(f"{text!r} is not the verdict {CLASSIFY_OPTIONS[truth]!r}")


# ------------------------------------------------------------------------------------------------ the checks

CHECKS = {
    "ex-chord-length": lambda tex: check_chord_length(tex, ex_chord_length()),
    "ex-show-tangent": lambda tex: check_show_tangent(tex, ex_show_tangent()),
    "ex-chord-or-miss": lambda tex: check_chord_or_miss(tex, ex_chord_or_miss()),
    "ex-tangent-values": lambda tex: check_tangent_values(tex, ex_tangent_values()),
    "check-classify": lambda text: check_classify(text, check_classify_truth()),
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if callable(fn) and (name.startswith("ex_") or name.endswith("_truth")) and fn.__code__.co_argcount == 0:
            print(name, fn())
