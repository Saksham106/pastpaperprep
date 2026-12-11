"""SymPy assertions for 0606 lesson 14.8 (optimisation problems). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text. The checks use declarative kinds; this sidecar
covers the worked examples, whose answers give the optimal value of the variable, the greatest or least value of the
quantity, the word "maximum" or "minimum", and (for "show that" parts) the expression that was shown. No single kind
reads that mix.

Truths are built from each question's own data, never typed in:
  * the quantity is assembled from the set-up (the constraint is solved for the second variable and substituted);
  * the optimal value is the ONLY root of the derivative inside the open interval the context allows (anything else
    raises), and its nature comes from the sign of the second derivative there, or, if that is 0, from the sign of the
    first derivative either side;
  * a "show that" piece must equal the quantity built from the set-up, and must be the quantity, not just its value.
"""
import re
import sys
from pathlib import Path

from sympy import (
    Interval, N, Rational, S, cos, diff, oo, pi, simplify, sin, solve, solveset, symbols,
)

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_rounded, parse_answer  # noqa: E402

x, h, t, theta = symbols("x h t theta", positive=True)


# ------------------------------------------------------------------------------------------------ truth machinery

def optimum(f, var, lo, hi):
    """(value of var, value of f, "maximum" | "minimum") at the only stationary point of f in lo < var < hi."""
    roots = solveset(diff(f, var), var, Interval.open(lo, hi))
    roots = list(roots) if roots.is_FiniteSet else None
    if not roots or len(roots) != 1:
        raise RuntimeError(f"{f} should have exactly one stationary point in ({lo}, {hi}), found {roots}")
    best = roots[0]
    second = simplify(diff(f, var, 2).subs(var, best))
    if second != 0:
        nature = "maximum" if second < 0 else "minimum"
    else:
        step = Rational(1, 1000)
        before, after = (diff(f, var).subs(var, best + d) for d in (-step, step))
        if before > 0 > after:
            nature = "maximum"
        elif before < 0 < after:
            nature = "minimum"
        else:
            raise RuntimeError("not a maximum or minimum")
    return best, simplify(f.subs(var, best)), nature


# ------------------------------------------------------------------------------------------------ reading answers

UNIT = re.compile(r"\\text\{[^}]*\}\s*(\^\s*\{?\d\}?)?\s*\Z")


def maths_pieces(tex, count):
    pieces = re.findall(r"\$(.+?)\$", tex)
    if len(pieces) != count:
        raise ValueError(f"{tex!r}: expected {count} maths pieces, found {len(pieces)}")
    return [UNIT.sub("", piece).strip() for piece in pieces]


def named(piece, name):
    if not re.match(rf"\s*{re.escape(name)}\s*(=|\\approx)", piece):
        raise AssertionError(f"{piece!r} should give {name}")
    return piece


def exact_value(piece, name, truth):
    published = parse_answer(named(piece, name).replace("\\theta", " t "))
    if simplify(published - truth) != 0:
        raise AssertionError(f"{piece!r}: {name} is {truth}")


def rounded_value(piece, name, truth):
    check_rounded(named(piece, name), truth, sf=3)


def shown_expression(piece, name, truth, var):
    """The published expression in var equals the quantity built from the set-up (and is not a constant)."""
    text = named(piece, name)
    published = parse_answer(text.replace("\\theta", " t "))
    names = {"t": theta} if var == theta else {str(var): var}
    published = published.subs({s: names[s.name] for s in published.free_symbols if s.name in names})
    if not published.has(var) or simplify(published - truth) != 0:
        raise AssertionError(f"{piece!r} is not {name} = {truth}")


def nature_word(tex, nature):
    other = "minimum" if nature == "maximum" else "maximum"
    if nature not in tex or other in tex:
        raise AssertionError(f"{tex!r}: the stationary value is a {nature}")


# ------------------------------------------------------------------------------------------------ the questions

def box_card():
    """Open box from a 16 cm by 10 cm card, squares of side x cut from the corners: 0 < x < 5."""
    volume = x * (16 - 2 * x) * (10 - 2 * x)
    return optimum(volume, x, 0, 5)


def crate():
    """Closed crate, base x by 2x, height h, volume 3 m^3; base and lid $10 per m^2, four sides $6 per m^2."""
    height = solve(x * 2 * x * h - 3, h)[0]
    cost = 10 * (2 * (x * 2 * x)) + 6 * (2 * (x * height) + 2 * (2 * x * height))
    return cost, optimum(cost, x, 0, oo)


def cone_in_sphere():
    """Cone of height h with vertex and base circle on a sphere of radius 15: r^2 + (h - 15)^2 = 15^2, 0 < h < 30."""
    radius_squared = 15**2 - (h - 15) ** 2
    volume = Rational(1, 3) * pi * radius_squared * h
    return radius_squared, volume, optimum(volume, h, 0, 30)


def gutter():
    """Base 10, two sides 10 leaning out at theta to the vertical: depth 10 cos, top width 10 + 2(10 sin); 0 < theta < pi/2."""
    depth = 10 * cos(theta)
    top = 10 + 2 * 10 * sin(theta)
    area = (10 + top) / 2 * depth
    return area, optimum(area, theta, 0, pi / 2)


def concentration():
    """Rate R = 60t / (t^2 + 36) for t > 0."""
    return optimum(60 * t / (t**2 + 36), t, 0, oo)


# ------------------------------------------------------------------------------------------------ the checks

def ex_box_card(tex):
    best, value, nature = box_card()
    first, second = maths_pieces(tex, 2)
    exact_value(first, "x", best)
    exact_value(second, "V", value)
    nature_word(tex, nature)


def ex_crate_cost(tex):
    cost, (best, value, nature) = crate()
    shown, first, second = maths_pieces(tex, 3)
    shown_expression(shown, "C", cost, x)
    rounded_value(first, "x", best)
    rounded_value(second, "C", value)
    nature_word(tex, nature)


def ex_cone_sphere(tex):
    radius_squared, volume, (best, value, nature) = cone_in_sphere()
    r2, shown, first, second = maths_pieces(tex, 4)
    shown_expression(r2, "r^2", radius_squared, h)
    shown_expression(shown, "V", volume, h)
    exact_value(first, "h", best)
    exact_value(second, "V", value)
    nature_word(tex, nature)


def ex_gutter_trig(tex):
    area, (best, value, nature) = gutter()
    shown, first, second = maths_pieces(tex, 3)
    shown_expression(shown, "A", area, theta)
    exact_value(first, "\\theta", best)
    exact_value(second, "A", value)
    nature_word(tex, nature)


def ex_quotient_drug(tex):
    best, value, nature = concentration()
    first, second = maths_pieces(tex, 2)
    exact_value(first, "t", best)
    exact_value(second, "R", value)
    nature_word(tex, nature)


CHECKS = {
    "ex-box-card": ex_box_card,
    "ex-crate-cost": ex_crate_cost,
    "ex-cone-sphere": ex_cone_sphere,
    "ex-gutter-trig": ex_gutter_trig,
    "ex-quotient-drug": ex_quotient_drug,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    print("box", box_card())
    c, o = crate()
    print("crate", simplify(c), o, N(o[0]), N(o[1]))
    print("cone", cone_in_sphere())
    a, o = gutter()
    print("gutter", simplify(a), o)
    print("drug", concentration())
