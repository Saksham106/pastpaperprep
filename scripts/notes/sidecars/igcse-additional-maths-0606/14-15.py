"""SymPy assertions for 0606 lesson 14.15 (kinematics graphs). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text. The multiple-choice and numeric checks use
declarative `verify` blocks; this sidecar covers the six worked examples, whose answers describe graphs piece by piece
(a velocity or acceleration on each time interval, the corner points of a distance-time or speed-time graph, the start,
end and turning points of a sketch) together with a distance or displacement. No single verify kind reads those.

Every truth is computed from the question's own data:
  - straight-line graphs: gradients between the given corner points, areas as integrals of the piecewise function;
  - the cubic: v = ds/dt and a = dv/dt by differentiation, rest times from v = 0, the nature of each turning point
    from the sign of a there, speed = |v| at the corners, distance = integral of |v|.
"""
import re
import sys
from pathlib import Path

from sympy import Abs, Eq, Piecewise, Rational, S, diff, expand, integrate, solve, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer, parse_point  # noqa: E402

t, V = symbols("t V")

UNIT = re.compile(r"\\text\{[^}]*\}(\^\{[^}]*\})?")


def number(tex):
    return parse_answer(UNIT.sub("", tex).strip())


def same(a, b):
    return (S(a) - S(b)).simplify() == 0


def gradients(points):
    return [Rational(points[i + 1][1] - points[i][1]) / (points[i + 1][0] - points[i][0]) for i in range(len(points) - 1)]


def linear(points):
    """The piecewise-linear function through the corner points (t, y)."""
    pieces = []
    for (t0, y0), (t1, y1) in zip(points, points[1:]):
        pieces.append((y0 + Rational(y1 - y0, t1 - t0) * (t - t0), t < t1))
    return Piecewise(*pieces[:-1], (pieces[-1][0], True))


STEP = re.compile(r"\$([va]) = ([^$]+)\$ for \$([^$<]+?) < t < ([^$]+?)\$")


def check_steps(tex, letter, truth_values, breaks):
    """`$v = 3$ for $0 < t < 8$, ...`: one value per interval, intervals in order, matching the true breaks."""
    found = [m for m in STEP.finditer(tex) if m.group(1) == letter]
    if len(found) != len(truth_values):
        raise AssertionError(f"{tex!r} gives {len(found)} interval(s), {len(truth_values)} expected")
    for m, want, (lo, hi) in zip(found, truth_values, zip(breaks, breaks[1:])):
        if not same(number(m.group(2)), want):
            raise AssertionError(f"{letter} on {lo} < t < {hi} is {want}, not {m.group(2)}")
        if not (same(number(m.group(3)), lo) and same(number(m.group(4)), hi)):
            raise AssertionError(f"interval {m.group(3)} < t < {m.group(4)} is not {lo} < t < {hi}")


POINT = re.compile(r"\$(\\left\(.+?\\right\)|\([^$]+?\))\$")


def check_points(text, truth_points, what):
    published = [parse_point(p) for p in POINT.findall(text)]
    if len(published) != len(truth_points):
        raise AssertionError(f"{what}: {len(published)} point(s) given, {len(truth_points)} expected")
    for got, want in zip(published, truth_points):
        if len(got) != 2 or not (same(got[0], want[0]) and same(got[1], want[1])):
            raise AssertionError(f"{what}: expected {want}, got {got}")


def labelled(tex, label):
    """The number after `<label> $...$`."""
    m = re.search(rf"{label} \$([^$]+)\$", tex)
    if not m:
        raise ValueError(f"{tex!r} does not give the {label}")
    return number(m.group(1))


# ------------------------------------------------------------------------------------------------ straight-line graphs

S_A = [(0, 0), (8, 24), (14, 24), (30, -8)]  # Example A: the displacement-time graph's corners


def ex_steps_velocity(tex):
    check_steps(tex, "v", gradients(S_A), [p[0] for p in S_A])


def ex_trapezium_unknown(tex):
    """From rest: uniform acceleration for 40 s, constant V for 100 s, uniform deceleration to rest in 20 s; 2.6 km."""
    part_a, _, part_b = tex.partition(";")
    corners = [(0, 0), (40, V), (140, V), (160, 0)]
    distance = integrate(linear([(0, 0), (40, 1), (140, 1), (160, 0)]) * V, (t, 0, 160))
    v_max = solve(Eq(distance, 2600), V)
    if len(v_max) != 1:
        raise RuntimeError(v_max)
    m = re.search(r"V = ([^$]+)\$", part_a)
    if not m or not same(number(m.group(1)), v_max[0]):
        raise AssertionError(f"V is {v_max[0]}, not {part_a!r}")
    corners = [(a, S(b).subs(V, v_max[0])) for a, b in corners]
    check_steps(part_b, "a", gradients(corners), [c[0] for c in corners])


def distance_corners(points):
    out = [(points[0][0], 0)]
    for (t0, s0), (t1, s1) in zip(points, points[1:]):
        out.append((t1, out[-1][1] + abs(s1 - s0)))
    return out


def ex_distance_graph(tex):
    graph, _, rest = tex.partition(";")
    corners = distance_corners(S_A)
    check_points(graph, corners, "distance-time graph")
    if not same(labelled(rest, "total distance"), corners[-1][1]):
        raise AssertionError(f"the total distance is {corners[-1][1]}")


V_D = [(0, 8), (5, 8), (11, -4), (16, -4)]  # Example D: the velocity-time graph's corners


def ex_speed_graph(tex):
    graph, _, rest = tex.partition(";")
    v = linear(V_D)
    middle = linear(V_D[1:3])  # the sloping piece, where v changes sign
    times = sorted({S(c[0]) for c in V_D} | set(solve(middle, t)))
    check_points(graph, [(c, Abs(v.subs(t, c))) for c in times], "speed-time graph")
    if not same(labelled(rest, "distance"), integrate(Abs(v), (t, 0, 16))):
        raise AssertionError("wrong distance")
    if not same(labelled(rest, "displacement"), integrate(v, (t, 0, 16))):
        raise AssertionError("wrong displacement")


# ------------------------------------------------------------------------------------------------ the cubic

S_E = 2 * t**3 - 15 * t**2 + 24 * t + 21
T_END = 5


def ex_cubic_graphs(tex):
    first, s_part, a_part = [piece.strip() for piece in tex.split(";")]
    v, a = diff(S_E, t), diff(S_E, t, 2)
    m = re.match(r"\$v = ([^$]+)\$ and \$a = ([^$]+)\$\Z", first)
    if not m:
        raise ValueError(f"{first!r}: expected `$v = ...$ and $a = ...$`")
    if expand(parse_answer(m.group(1)) - v) != 0 or expand(parse_answer(m.group(2)) - a) != 0:
        raise AssertionError(f"v = {v} and a = {a}")
    rests = sorted(r for r in solve(v, t) if 0 <= r <= T_END)
    turning = []
    for r in rests:
        nature = "maximum" if a.subs(t, r) < 0 else "minimum"
        turning.append((nature, (r, S_E.subs(t, r))))
    for nature, point in turning:
        m = re.search(rf"{nature} \$(\([^$]+\))\$", s_part)
        if not m:
            raise AssertionError(f"{s_part!r} should name the {nature} point")
        check_points(f"${m.group(1)}$", [point], nature)
    check_points(s_part, [(0, S_E.subs(t, 0))] + [p for _, p in turning] + [(T_END, S_E.subs(t, T_END))], "s-t sketch")
    check_points(a_part, [(0, a.subs(t, 0)), (T_END, a.subs(t, T_END))], "a-t graph")
    if "straight line" not in a_part:
        raise AssertionError("the a-t graph of a quadratic v is a straight line")


def ex_show_distance(tex):
    graph, _, rest = tex.partition(";")
    v = diff(S_E, t)
    rests = sorted(r for r in solve(v, t) if 0 <= r <= T_END)
    vertex = solve(diff(v, t), t)[0]
    times = sorted({S(0), S(T_END), vertex, *rests})
    check_points(graph, [(c, Abs(v.subs(t, c))) for c in times], "speed-time graph")
    if not same(labelled(rest, "total distance"), integrate(Abs(v), (t, 0, T_END))):
        raise AssertionError("wrong total distance")


CHECKS = {
    "ex-steps-velocity": ex_steps_velocity,
    "ex-trapezium-unknown": ex_trapezium_unknown,
    "ex-distance-graph": ex_distance_graph,
    "ex-speed-graph": ex_speed_graph,
    "ex-cubic-graphs": ex_cubic_graphs,
    "ex-show-distance": ex_show_distance,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    print(distance_corners(S_A), gradients(S_A))
