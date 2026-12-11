"""SymPy assertions for 0606 lesson 9.1 (radians, arc lengths and sector areas). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text (an example's `answer`).

Why a sidecar: these answers name several quantities at once, including theta (`\\theta \\approx 0.980, \\; A \\approx
21.6\\text{ cm}^{2}`), mix exact and rounded values, carry units, or list two (r, theta) solution pairs. The `solutions`
kind cannot read a name written `\\theta`.

Every truth is computed from the question's own data (radius, angle, perimeter, area, chord, depth); no final answer
is typed in. Published values are read piece by piece: `name = exact` must equal the truth exactly, `name \\approx v`
must be the truth rounded half-up to 3 s.f. The unit after each value must be the expected one (or absent when none is
expected).
"""
import re
import sys
from pathlib import Path

from sympy import Rational, acos, asin, pi, simplify, sin, solve, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_rounded, parse_answer, round_half_up  # noqa: E402

r, t = symbols("r t", positive=True)

PIECE = re.compile(r"\s*(\\theta|[A-Za-z]+)\s*(=|\\approx)\s*(.+?)\s*\Z", re.S)
UNIT = re.compile(r"\\text\{\s*(cm|m)\s*\}\s*(\^\s*\{?\s*2\s*\}?)?\s*\Z")


def split_unit(rhs):
    match = UNIT.search(rhs)
    if not match:
        return rhs.strip(), None
    unit = match.group(1) + ("^2" if match.group(2) else "")
    return rhs[: match.start()].strip(), unit


def read_solutions(tex):
    """[[(name, relation, value text, unit)]], one list per solution (solutions are joined by \\text{ or })."""
    body = tex.strip().strip("$")
    out = []
    for chunk in re.split(r"\\text\{\s*or\s*\}", body):
        pieces = []
        for part in re.split(r",\s*\\;", chunk):
            match = PIECE.match(part)
            if not match:
                raise ValueError(f"cannot read {part!r} in {tex!r}: write each value as `name = ...` or `name \\approx ...`")
            name, relation, rhs = match.groups()
            value, unit = split_unit(rhs)
            pieces.append((name.lstrip("\\"), relation, value, unit))
        out.append(pieces)
    return out


def value_ok(relation, text, truth):
    """True when the published value matches the truth: exact for =, 3 s.f. half-up for \\approx."""
    if relation == "=":
        return simplify(parse_answer(text) - truth) == 0
    try:
        check_rounded(f"\\approx {text}", truth, sf=3)
    except AssertionError:
        return False
    return True


def same_named(tex, wanted, units):
    """One solution: exactly the names in `wanted` ({name: truth}), each with the right value and unit."""
    solutions = read_solutions(tex)
    if len(solutions) != 1:
        raise AssertionError(f"{tex!r} gives {len(solutions)} solutions, 1 expected")
    pieces = solutions[0]
    names = [p[0] for p in pieces]
    if sorted(names) != sorted(wanted):
        raise AssertionError(f"{tex!r} names {names}, expected {sorted(wanted)}")
    for name, relation, text, unit in pieces:
        if unit != units.get(name):
            raise AssertionError(f"{tex!r}: {name} has unit {unit}, expected {units.get(name)}")
        if not value_ok(relation, text, wanted[name]):
            raise AssertionError(f"{tex!r}: {name} = {text} is not {wanted[name]}")


def same_solution_set(tex, wanted):
    """Several solutions ({name: truth} each), all present, none extra, listed in increasing order of the first name."""
    solutions = read_solutions(tex)
    if len(solutions) != len(wanted):
        raise AssertionError(f"{tex!r} gives {len(solutions)} solution(s), {len(wanted)} expected")
    remaining = list(wanted)
    for pieces in solutions:
        if any(unit is not None for *_, unit in pieces):
            raise AssertionError(f"{tex!r}: no units expected here")
        got = {name: (relation, text) for name, relation, text, _ in pieces}
        match = next((w for w in remaining if sorted(w) == sorted(got) and all(value_ok(*got[n], w[n]) for n in w)), None)
        if match is None:
            raise AssertionError(f"{tex!r}: the solution {got} is not one of {wanted}")
        remaining.remove(match)
    firsts = [parse_answer(pieces[0][2]) for pieces in solutions]
    if firsts != sorted(firsts):
        raise AssertionError(f"{tex!r}: list the solutions in increasing order")


# ------------------------------------------------------------------------------------------------ the truths

def ex_sector_135():
    """Radius 14 cm, angle 135 degrees: arc, area, perimeter."""
    radius, theta = 14, 135 * pi / 180
    arc = radius * theta
    return {"s": arc, "A": Rational(1, 2) * radius**2 * theta, "P": 2 * radius + arc}


def ex_perimeter_area():
    """Sector with perimeter 22 cm and area 30 cm^2: every (r, theta) with 0 < theta < 2 pi."""
    found = solve([2 * r + r * t - 22, r**2 * t / 2 - 30], [r, t], dict=True)
    keep = [{"r": s[r], "theta": s[t]} for s in found if 0 < s[t] < 2 * pi]
    return sorted(keep, key=lambda s: s["r"])


SHOW_TARGET = Rational(980, 1000)


def ex_show_chord_angle():
    """Radius 17, chord 16: half the chord over the radius is sin(theta/2). Minor segment = sector - triangle."""
    radius, chord = 17, 16
    theta = 2 * asin(Rational(chord, 2) / radius)
    if round_half_up(theta, 3, None) != round_half_up(SHOW_TARGET, 3, None):
        raise RuntimeError("the question's given angle 0.980 is not theta to 3 s.f.")
    return {"theta": theta, "A": Rational(1, 2) * radius**2 * (theta - sin(theta))}


def ex_pipe():
    """Pipe radius 40 cm, water 15 cm deep: centre is 40 - 15 = 25 above the surface, cos(theta/2) = 25/40."""
    radius, depth = 40, 15
    theta = 2 * acos(Rational(radius - depth, radius))
    return {"theta": theta, "A": Rational(1, 2) * radius**2 * (theta - sin(theta))}


def ex_wiper():
    """Blade from 20 cm to 50 cm from the pivot, turning through 2 pi / 3: annular sector area and perimeter."""
    inner, outer, theta = 20, 50, 2 * pi / 3
    area = Rational(1, 2) * outer**2 * theta - Rational(1, 2) * inner**2 * theta
    perimeter = outer * theta + inner * theta + 2 * (outer - inner)
    return {"A": area, "P": perimeter}


# ------------------------------------------------------------------------------------------------ the checks

CHECKS = {
    "ex-sector-135": lambda tex: same_named(tex, ex_sector_135(), {"s": "cm", "A": "cm^2", "P": "cm"}),
    "ex-perimeter-area": lambda tex: same_solution_set(tex, ex_perimeter_area()),
    "ex-show-chord-angle": lambda tex: same_named(tex, ex_show_chord_angle(), {"A": "cm^2"}),
    "ex-pipe": lambda tex: same_named(tex, ex_pipe(), {"A": "cm^2"}),
    "ex-wiper": lambda tex: same_named(tex, ex_wiper(), {"A": "cm^2", "P": "cm"}),
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if callable(fn) and name.startswith("ex_") and fn.__code__.co_argcount == 0:
            print(name, fn())
