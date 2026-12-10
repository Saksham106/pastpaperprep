"""SymPy assertions for 0606 lesson 13.4 (velocity vectors and relative motion). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: the answers are velocity vectors in i and j with units, bearings (three figures, exact or 1 d.p.),
speeds and times with units, position vectors in terms of t, labelled multi-part answers and a collision conclusion.
No declarative kind reads bold i and j with a unit, or several labelled quantities in one answer.

How the truths are built (no final answer is typed in):
  - a speed V on a bearing b is the vector (V sin b, V cos b) with i east and j north;
  - a speed in the direction of a vector is speed * a / |a|;
  - resultants are SymPy sums of the given velocities; speeds are sqrt(v . v); bearings come from atan2(east, north);
  - steering: the heading h is solved from own(h) + current = R * (unit vector along the path) with R > 0, by setting
    the component across the path to zero (SymPy solve) and keeping the root with R > 0;
  - positions are r0 + (t - T) v; collisions solve each component for t and compare the two times.
"""
import re
import sys
from pathlib import Path

from sympy import (
    Eq, Matrix, Mod, N, Rational, Symbol, asin, atan2, cos, pi, simplify, sin, solve, sqrt, symbols,
)

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_rounded, parse_answer, split_unit  # noqa: E402

i, j, t, q, k = symbols("i j t q k")
ALLOWED = {i, j, t}
DEG = pi / 180


# ------------------------------------------------------------------------------------------------ vectors

def on_bearing(speed, bearing):
    """Speed on a bearing (degrees), i east and j north."""
    return Matrix([speed * sin(bearing * DEG), speed * cos(bearing * DEG)])


def bearing_of(vec):
    """Bearing of a vector in degrees, 0 <= b < 360."""
    return simplify(Mod(atan2(vec[0], vec[1]) / DEG, 360))


def mag(vec):
    return sqrt(simplify(vec.dot(vec)))


def ij(vec):
    return vec[0] * i + vec[1] * j


# ------------------------------------------------------------------------------------------------ reading

def _columns_to_ij(tex):
    def repl(match):
        entries = [e.strip() for e in match.group(2).split("\\\\")]
        if len(entries) != 2 or not all(entries):
            raise AssertionError(f"{match.group(0)!r} is not a two-dimensional column vector")
        return rf"\left(({entries[0]})\mathbf{{i}} + ({entries[1]})\mathbf{{j}}\right)"
    return re.sub(r"\\begin\{([pb]matrix)\}(.*?)\\end\{\1\}", repl, tex, flags=re.S)


def value(piece):
    """A SymPy expression: bold i, j become symbols; t stays t."""
    piece = _columns_to_ij(piece.strip())
    piece = re.sub(r"\\mathbf\{\s*([ij])\s*\}", r" \1 ", piece)
    if "\\mathbf" in piece or "overrightarrow" in piece:
        raise ValueError(f"unreadable vector in {piece!r}")
    expr = parse_answer(piece)
    stray = expr.free_symbols - ALLOWED
    if stray:
        raise ValueError(f"{piece!r} has stray symbols {stray}")
    return expr


def same(expr, truth, where):
    if simplify(expr - truth) != 0:
        raise AssertionError(f"{where}: {expr} is not {truth}")


def chunks(tex):
    return re.findall(r"\$([^$]+)\$", tex)


def norm(tex):
    return re.sub(r"\s+", "", tex)


def strip_unit(piece, unit, where):
    """The piece without its trailing unit; the unit must be there and match (km h^-1, m s^-1, m, s, hours)."""
    if unit is None:
        return piece
    rest, found = split_unit(piece)
    _, wanted = split_unit(f"1 {unit}")
    if found is None or found != wanted:
        raise AssertionError(f"{where}: unit {found!r} is not {wanted!r}")
    return rest


def statement(chunk, lhs, truth, where, unit=None):
    """`lhs = value unit`: the left side is exactly `lhs` and the value equals the truth exactly."""
    sides = chunk.split("=")
    if len(sides) != 2 or norm(sides[0]) != norm(lhs):
        raise AssertionError(f"{where}: expected {lhs!r} = ..., got {chunk!r}")
    same(value(strip_unit(sides[1], unit, where)), truth, where)


def rounded(chunk, lhs, truth, where, unit=None, sf=3, dp=None):
    """`lhs \\approx value unit`, rounded to the stated precision."""
    sides = chunk.split("\\approx")
    if len(sides) != 2 or norm(sides[0]) != norm(lhs):
        raise AssertionError(f"{where}: expected {lhs!r} \\approx ..., got {chunk!r}")
    check_rounded("\\approx " + strip_unit(sides[1], unit, where), truth, sf=sf, dp=dp)


DEGREE = re.compile(r"\^\s*\{?\s*\\circ\s*\}?\s*\Z")


def bearing_text(piece, truth, where, dp=None):
    """A bearing written with three figures before any decimal point and a degree sign: 090^{\\circ}, 307.2^{\\circ}."""
    piece = piece.strip()
    if not DEGREE.search(piece):
        raise AssertionError(f"{where}: {piece!r} needs a degree sign")
    number = DEGREE.sub("", piece).strip()
    match = re.fullmatch(r"(\d+)(?:\.(\d+))?", number)
    if not match or len(match.group(1)) != 3:
        raise AssertionError(f"{where}: {piece!r} is not a three-figure bearing")
    if dp is None:
        if match.group(2) or simplify(Rational(int(match.group(1))) - truth) != 0:
            raise AssertionError(f"{where}: {piece!r} is not {truth} degrees")
    else:
        check_rounded("\\approx " + number, truth, dp=dp)


def bearing_option(tex, truth):
    found = chunks(tex)
    if len(found) != 1:
        raise ValueError(f"{tex!r}: one bearing expected")
    bearing_text(found[0], truth, "bearing")


def bearing_statement(chunk, truth, where, dp=None):
    rel = "\\approx" if dp is not None else "="
    sides = chunk.split(rel)
    if len(sides) != 2 or norm(sides[0]) != norm(r"\text{bearing}"):
        raise AssertionError(f"{where}: expected \\text{{bearing}} {rel} ..., got {chunk!r}")
    bearing_text(sides[1], truth, where, dp)


def single(tex, truth, where="option"):
    found = chunks(tex)
    if len(found) != 1 or "=" in found[0]:
        raise ValueError(f"{tex!r} should be a single expression")
    same(value(found[0]), truth, where)


def named(tex, name, truth):
    """`name = value` as the only statement."""
    found = chunks(tex)
    if len(found) != 1:
        raise ValueError(f"{tex!r} should be one statement")
    match = re.fullmatch(rf"\s*{name}\s*=\s*(.+?)\s*", found[0])
    if not match:
        raise ValueError(f"cannot read {found[0]!r}: write {name} = ...")
    same(parse_answer(match.group(1)), truth, name)


def count(tex, n):
    found = chunks(tex)
    if len(found) != n:
        raise AssertionError(f"expected {n} maths parts, got {len(found)}: {tex!r}")
    return found


# ------------------------------------------------------------------------------------------------ truths

# before-unit: magnitude 15 in the direction of 4i - 3j.
d_before = Matrix([4, -3])
before_unit = ij(15 * d_before / mag(d_before))

# before-equate: (3 + 2t) i + (k - t) j = 11 i + 2 j.
t_before = solve(Eq(3 + 2 * t, 11), t)[0]
before_equate = solve(Eq(k - t_before, 2), k)[0]

# ex-speed-direction: 39 km/h in the direction of 12i - 5j.
d1 = Matrix([12, -5])
ex_speed_direction = ij(39 * d1 / mag(d1))

# check-speed-k: velocity k i + (k + 1) j, speed 29, moving between due south and due west (both components < 0).
speed_k = [r for r in solve(Eq(k**2 + (k + 1) ** 2, 29**2), k) if r < 0 and r + 1 < 0]
assert len(speed_k) == 1
check_speed_k = speed_k[0]

# ex-resolve-bearing: 12 m/s on a bearing of 300 degrees.
ex_resolve_bearing = ij(on_bearing(12, 300))

# check-resolve-150: 18 km/h on a bearing of 150 degrees.
check_resolve_150 = ij(on_bearing(18, 150))

# check-bearing-back: velocity 4 sqrt3 i - 4 j.
check_bearing_back = bearing_of(Matrix([4 * sqrt(3), -4]))

# ex-three-velocities: engine 10i + 3j, current -i - 4j, wind drift 3i + 6j; 65 km.
v3 = Matrix([10, 3]) + Matrix([-1, -4]) + Matrix([3, 6])
ex3_velocity, ex3_speed, ex3_time = ij(v3), mag(v3), Rational(65) / mag(v3)

# check-drone-resultant: 6 m/s due east (bearing 090) plus wind 4 m/s towards 330.
check_drone_resultant = mag(on_bearing(6, 90) + on_bearing(4, 330))

# ex-ship-current: 18 km/h steered on 320, current 4 km/h towards 215.
v5 = on_bearing(18, 320) + on_bearing(4, 215)
ex5_speed, ex5_bearing = mag(v5), bearing_of(v5)

# check-relative: v_A = 8i + 6j, v_B = -4i + 10j; velocity of B relative to A.
check_relative = ij(Matrix([-4, 10]) - Matrix([8, 6]))


def steer(own_speed, current, track):
    """(heading angle in radians from north, resultant speed along the track) so that own(heading) + current points
    along the track vector. With the track at angle T from north and the heading at T + a, the own velocity's part
    across the track is own_speed * sin(a), so sin(a) = -(current . across) / own_speed (two candidates for a); the
    candidate whose resultant points forwards along the track is kept, and the result is re-checked to be parallel."""
    along = track / mag(track)
    across = Matrix([along[1], -along[0]])  # to the right of the track
    T = atan2(track[0], track[1])
    s = simplify(-current.dot(across) / own_speed)
    if N(abs(s)) > 1:
        raise RuntimeError("the boat cannot hold the track")
    found = []
    for a in (asin(s), pi - asin(s)):
        heading = T + a
        own = Matrix([own_speed * sin(heading), own_speed * cos(heading)])
        if simplify((own + current).dot(across)) != 0:
            raise RuntimeError("heading does not cancel the cross-track part")
        speed = simplify((own + current).dot(along))
        if N(speed) > 0:
            found.append((heading, speed))
    if len(found) != 1:
        raise RuntimeError(f"expected one heading, got {found}")
    return found[0]


def as_bearing(angle):
    return simplify(Mod(angle / DEG, 360))


# ex-steer-exact: track 060, 20 km; current due north 4 km/h; boat 4 sqrt3 km/h.
_h6, ex6_speed = steer(4 * sqrt(3), on_bearing(4, 0), on_bearing(1, 60))
ex6_heading = as_bearing(_h6)
ex6_time = Rational(20) / ex6_speed

# check-steer-drone: track 150; wind 4 sqrt2 m/s towards 015; drone 8 m/s.
check_steer_heading = as_bearing(steer(8, on_bearing(4 * sqrt(2), 15), on_bearing(1, 150))[0])

# ex-river-upstream: river 40 m wide, current 1 m/s, boat 2.6 m/s, B 30 m upstream of the point opposite A.
# Same machinery with "north" = straight across the river and "east" = downstream: the current is (1, 0), the path
# AB is (-30, 40), and the upstream bank direction is (-1, 0), at 270 degrees. The steering angle to the bank is the
# heading minus 270 degrees.
path7 = Matrix([-30, 40])
_h7, ex7_speed = steer(Rational(13, 5), Matrix([1, 0]), path7)
ex7_angle = as_bearing(_h7) - 270
ex7_time = mag(path7) / ex7_speed


# check-ferry-speed: passes 2i - 5j at 10:00 and 8i + 3j at 10:30 (half an hour) with constant velocity.
check_ferry_speed = mag((Matrix([8, 3]) - Matrix([2, -5])) / Rational(1, 2))

# ex-drones: A from 2i - 3j at t = 0 with 5i + 2j; B from 28i + 32j at t = 2 with -4i - 2j; distance at t = 6.
rA8 = Matrix([2, -3]) + t * Matrix([5, 2])
rB8 = Matrix([28, 32]) + (t - 2) * Matrix([-4, -2])
ex8_rA, ex8_rB = ij(rA8), ij(rB8)
ex8_distance = mag((rA8 - rB8).subs(t, 6))


def collide_time(rA, rB):
    """The common t from both components, or None."""
    tx = solve(Eq(rA[0], rB[0]), t)
    ty = solve(Eq(rA[1], rB[1]), t)
    if len(tx) == 1 and len(ty) == 1 and simplify(tx[0] - ty[0]) == 0:
        return tx[0]
    return None


# ex-collide: P from (-7, 3) with (4, 3); Q from (11, -3) with (-2, 5).
rP9 = Matrix([-7, 3]) + t * Matrix([4, 3])
rQ9 = Matrix([11, -3]) + t * Matrix([-2, 5])
ex9_t = collide_time(rP9, rQ9)
assert ex9_t is not None
ex9_point = ij(rP9.subs(t, ex9_t))

# check-collide-q: A from (1, -4) at t = 0 with (3, 2); B from (19, 10) at t = 1 with (q, -2).
rA10 = Matrix([1, -4]) + t * Matrix([3, 2])
rB10 = Matrix([19, 10]) + (t - 1) * Matrix([q, -2])
_t10 = solve(Eq(rA10[1], rB10[1]), t)[0]
check_collide_q = solve(Eq(rA10[0].subs(t, _t10), rB10[0].subs(t, _t10)), q)[0]

# check-collide-not: P from (3, -1) with (2, 4); Q from (-5, 5) with (4, 3).
rP11 = Matrix([3, -1]) + t * Matrix([2, 4])
rQ11 = Matrix([-5, 5]) + t * Matrix([4, 3])
_t11 = collide_time(rP11, rQ11)
check_collide_not = (
    r"No: the $\mathbf{i}$ and $\mathbf{j}$ times differ" if _t11 is None else f"Yes: they collide when $t = {_t11}$"
)


# ------------------------------------------------------------------------------------------------ checks of answers

def check_ex_speed_direction(tex):
    found = count(tex, 1)
    statement(found[0], r"\mathbf{v}", ex_speed_direction, "velocity", unit=r"\text{km h}^{-1}")


def check_ex_resolve_bearing(tex):
    found = count(tex, 1)
    statement(found[0], r"\mathbf{v}", ex_resolve_bearing, "velocity", unit=r"\text{m s}^{-1}")


def check_ex_three(tex):
    found = count(tex, 3)
    statement(found[0], r"\mathbf{v}", ex3_velocity, "(a)", unit=r"\text{km h}^{-1}")
    statement(found[1], r"\text{speed}", ex3_speed, "(b)", unit=r"\text{km h}^{-1}")
    statement(found[2], r"\text{time}", ex3_time, "(c)", unit=r"\text{hours}")


def check_ex_ship(tex):
    found = count(tex, 2)
    rounded(found[0], r"\text{speed}", ex5_speed, "speed", unit=r"\text{km h}^{-1}", sf=3)
    bearing_statement(found[1], ex5_bearing, "bearing", dp=1)


def check_ex_steer(tex):
    found = count(tex, 2)
    bearing_statement(found[0], ex6_heading, "(a)")
    statement(found[1], r"\text{time}", ex6_time, "(b)", unit=r"\text{hours}")


def check_ex_river(tex):
    found = count(tex, 2)
    sides = found[0].split("\\approx")
    if len(sides) != 2 or norm(sides[0]) != norm(r"\theta"):
        raise AssertionError(f"(a): expected \\theta \\approx ..., got {found[0]!r}")
    if not DEGREE.search(sides[1]):
        raise AssertionError("(a): the angle needs a degree sign")
    check_rounded("\\approx " + DEGREE.sub("", sides[1]).strip(), ex7_angle, dp=1)
    if "upstream" not in tex:
        raise AssertionError("(a): say that the boat points upstream")
    rounded(found[1], r"\text{time}", ex7_time, "(b)", unit=r"\text{s}", sf=3)


def check_ex_drones(tex):
    found = count(tex, 3)
    statement(found[0], r"\mathbf{r}_A", ex8_rA, "(a)")
    statement(found[1], r"\mathbf{r}_B", ex8_rB, "(b)")
    statement(found[2], r"AB", ex8_distance, "(c)", unit=r"\text{m}")


def check_ex_collide(tex):
    found = count(tex, 2)
    match = re.fullmatch(r"\s*t\s*=\s*(.+?)\s*", found[0])
    if not match:
        raise ValueError(f"cannot read {found[0]!r}: write t = ...")
    same(parse_answer(match.group(1)), ex9_t, "time")
    if "collide" not in tex or "do not" in tex or "don't" in tex:
        raise AssertionError("state that they collide")
    same(value(found[1]), ex9_point, "point")


def check_choice(tex, truth):
    if re.sub(r"\s+", " ", tex).strip() != truth:
        raise AssertionError(f"{tex!r} is not {truth!r}")


CHECKS = {
    "before-unit": lambda tex: single(tex, before_unit),
    "before-equate": lambda tex: named(tex, "k", before_equate),
    "ex-speed-direction": check_ex_speed_direction,
    "check-speed-k": lambda tex: named(tex, "k", check_speed_k),
    "ex-resolve-bearing": check_ex_resolve_bearing,
    "check-resolve-150": lambda tex: single(tex, check_resolve_150),
    "check-bearing-back": lambda tex: bearing_option(tex, check_bearing_back),
    "ex-three-velocities": check_ex_three,
    "check-drone-resultant": lambda tex: single(tex, check_drone_resultant),
    "ex-ship-current": check_ex_ship,
    "check-relative": lambda tex: single(tex, check_relative),
    "ex-steer-exact": check_ex_steer,
    "check-steer-drone": lambda tex: bearing_option(tex, check_steer_heading),
    "ex-river-upstream": check_ex_river,
    "check-ferry-speed": lambda tex: single(tex, check_ferry_speed),
    "ex-drones": check_ex_drones,
    "ex-collide": check_ex_collide,
    "check-collide-q": lambda tex: named(tex, "q", check_collide_q),
    "check-collide-not": lambda tex: check_choice(tex, check_collide_not),
}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    for name in sorted(globals()):
        if name.startswith(("ex", "check_", "before_")) and not callable(globals()[name]):
            print(name, globals()[name], N(globals()[name], 8) if hasattr(globals()[name], "evalf") else "")
