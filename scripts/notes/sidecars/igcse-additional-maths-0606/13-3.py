"""SymPy assertions for 0606 lesson 13.3 (vector magnitudes and operations). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError); a numeric check passes its value.

Why a sidecar: the answers are vectors in i and j, column vectors, vectors in a and b with unknown scalars lambda and
mu, labelled multi-part answers (a named vector, a magnitude, two routes to one point, the values of the scalars) and
a "show that" plus a ratio. No declarative kind reads bold letters with scalars attached.

How the truths are built (no final answer is typed in):
  - combinations: SymPy matrices multiplied and added from the question's vectors; magnitudes with sqrt(x^2 + y^2);
  - unknown constants: SymPy solves the component equations (or the squared-magnitude equation) built from the data;
  - parallel and collinear: solve u = s v component by component; AC / AB from the computed vectors;
  - geometry: points written as a + fraction (b - a) from the stated ratios, the two routes to X built symbolically,
    and lambda, mu from equating the coefficients of a and b.
"""
import re
import sys
from pathlib import Path

from sympy import Eq, Matrix, Rational, Symbol, simplify, solve, sqrt, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import check_numeric, parse_answer, parse_assignments  # noqa: E402

i, j, a, b, k = symbols("i j a b k")
lam, mu = Symbol("lambda"), Symbol("mu")
ALLOWED = {i, j, a, b, lam, mu}


def _columns_to_ij(tex):
    """\\begin{pmatrix} x \\\\ y \\end{pmatrix} -> ((x) i + (y) j), so a scalar in front stays part of the value."""
    def repl(match):
        entries = [e.strip() for e in match.group(2).split("\\\\")]
        if len(entries) != 2 or not all(entries):
            raise AssertionError(f"{match.group(0)!r} is not a two-dimensional column vector")
        return rf"\left(({entries[0]})\mathbf{{i}} + ({entries[1]})\mathbf{{j}}\right)"
    return re.sub(r"\\begin\{([pb]matrix)\}(.*?)\\end\{\1\}", repl, tex, flags=re.S)


def value(piece):
    """A SymPy expression for one side of a statement: bold i, j, a, b become symbols."""
    piece = _columns_to_ij(piece.strip())
    piece = re.sub(r"\\mathbf\{\s*([ijab])\s*\}", r" \1 ", piece)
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


def statement(chunk, lhs, truth, where):
    """`lhs = rhs (= rhs ...)`: the left side is exactly `lhs` and every right side equals the truth."""
    sides = chunk.split("=")
    if len(sides) < 2 or norm(sides[0]) != norm(lhs):
        raise AssertionError(f"{where}: expected {lhs!r} = ..., got {chunk!r}")
    for piece in sides[1:]:
        same(value(piece), truth, where)


def assignments(chunk, truths, where):
    """`\\alpha = ..., \\; \\beta = ...`: exactly the names in `truths` (TeX names), each equal to its truth."""
    published = parse_assignments(chunk)
    if set(published) != set(truths):
        raise AssertionError(f"{where}: names {sorted(published)} are not {sorted(truths)}")
    for name, want in truths.items():
        same(published[name], want, f"{where} {name}")


def one_assignment(tex, truths):
    found = chunks(tex)
    if len(found) != 1:
        raise AssertionError(f"{tex!r}: one statement expected")
    assignments(found[0], truths, "answer")


def ij(vec):
    return vec[0] * i + vec[1] * j


def mag(vec):
    return sqrt(vec.dot(vec))


def single(tex, truth, where="option"):
    found = chunks(tex)
    if len(found) != 1 or "=" in found[0]:
        raise ValueError(f"{tex!r} should be a single expression")
    same(value(found[0]), truth, where)


# ------------------------------------------------------------------------------------------------ truths
# before-ab: a = (-1, 4), b = (5, 2); AB = b - a.
before_ab = ij(Matrix([5, 2]) - Matrix([-1, 4]))

# before-ratio: P on AB with AP : PB = 1 : 2, so OP = a + 1/3 (b - a).
before_ratio = a + Rational(1, 1 + 2) * (b - a)

# ex-combine: p = 3i - 5j, q = -2i + j.
p_c, q_c = Matrix([3, -5]), Matrix([-2, 1])
ex_combine_sum = ij(3 * p_c + 2 * q_c)
ex_combine_mag = mag(p_c - 2 * q_c)


def check_ex_combine(tex):
    found = chunks(tex)
    if len(found) != 2:
        raise AssertionError(f"expected two parts, got {len(found)}")
    statement(found[0], r"3\mathbf{p} + 2\mathbf{q}", ex_combine_sum, "(a)")
    statement(found[1], r"|\mathbf{p} - 2\mathbf{q}|", ex_combine_mag, "(b)")


def k_values(tex, truths):
    """`k = p \\text{ or } k = q` (or a single `k = p`): the same values as the truth, in increasing order."""
    found = chunks(tex)
    if len(found) != 1:
        raise ValueError(f"{tex!r} should be one statement")
    parts = re.split(r"\\text\{\s*or\s*\}", found[0])
    got = []
    for part in parts:
        match = re.fullmatch(r"\s*k\s*=\s*(.+?)\s*", part)
        if not match:
            raise ValueError(f"cannot read {part!r}: write each value as k = ...")
        got.append(parse_answer(match.group(1)))
    want = sorted(truths, key=float)
    if len(got) != len(want):
        raise AssertionError(f"{tex!r} gives {len(got)} value(s), {len(want)} expected")
    for g, w in zip(got, want):
        same(g, w, "k")


# ex-magnitude-k: a = -4i + 2j, b = 3i + j, |a + k b| = 10.
v_k = Matrix([-4, 2]) + k * Matrix([3, 1])
ex_magnitude_k = solve(Eq(v_k.dot(v_k), 10 ** 2), k)

# check-magnitude-combo: u = -2i + 5j, v = 3i - j; |2u - v|.
check_magnitude_combo = mag(2 * Matrix([-2, 5]) - Matrix([3, -1]))

# check-k-positive: c = -3i - 2j, d = -i - 5j, |c + k d| = 13, k > 0.
v_kp = Matrix([-3, -2]) + k * Matrix([-1, -5])
_roots = [r for r in solve(Eq(v_kp.dot(v_kp), 13 ** 2), k) if r > 0]
assert len(_roots) == 1
check_k_positive = _roots[0]


# ex-equate-numbers: alpha (2, 5) + beta (-3, 1) = (-13, -7).
al, be = symbols("alpha beta")
_eq = al * Matrix([2, 5]) + be * Matrix([-3, 1]) - Matrix([-13, -7])
_sol = solve(list(_eq), [al, be], dict=True)[0]
ex_equate_numbers = {r"\alpha": _sol[al], r"\beta": _sol[be]}

# ex-equate-abstract: (3 lambda - 2) a + 4 b = 7 a + (lambda - 2 mu) b, a and b not parallel.
_sol = solve([Eq(3 * lam - 2, 7), Eq(4, lam - 2 * mu)], [lam, mu], dict=True)[0]
ex_equate_abstract = {r"\lambda": _sol[lam], r"\mu": _sol[mu]}

# check-equate-inside: u = k i + 5 j, v = -2 i + m j, u + 3 v = m i + 2k j.
m = Symbol("m")
_lhs = Matrix([k, 5]) + 3 * Matrix([-2, m])
_sol = solve(list(_lhs - Matrix([m, 2 * k])), [k, m], dict=True)[0]
check_equate_inside = {"k": _sol[k], "m": _sol[m]}

# ex-parallel-k: p = -4i + 5j, q = 2i + j, p + k q = s(-5i + j).
s = Symbol("s")
_sol = solve(list(Matrix([-4, 5]) + k * Matrix([2, 1]) - s * Matrix([-5, 1])), [k, s], dict=True)[0]
ex_parallel_k = [_sol[k]]

# ex-collinear: A(-2, 5), B(1, 3), C(10, -3). AC = t AB; AB : BC.
A_c, B_c, C_c = Matrix([-2, 5]), Matrix([1, 3]), Matrix([10, -3])
AB_c, AC_c, BC_c = B_c - A_c, C_c - A_c, C_c - B_c
t_ac = AC_c[0] / AB_c[0]
assert AC_c == t_ac * AB_c
t_bc = BC_c[0] / AB_c[0]
assert BC_c == t_bc * AB_c and t_bc > 0  # C beyond B, so AB : BC = 1 : t_bc


def check_ex_collinear(tex):
    found = chunks(tex)
    if len(found) != 2:
        raise AssertionError(f"expected the shown result and the ratio, got {len(found)} statements")
    match = re.fullmatch(r"\s*\\overrightarrow\{AC\}\s*=\s*(.*?)\\overrightarrow\{AB\}\s*", found[0])
    if not match:
        raise AssertionError(f"cannot read {found[0]!r} as AC = t AB")
    same(parse_answer(match.group(1)), t_ac, "AC / AB")
    ratio = re.fullmatch(r"\s*AB\s*:\s*BC\s*=\s*(\d+)\s*:\s*(\d+)\s*", found[1])
    if not ratio:
        raise AssertionError(f"cannot read {found[1]!r} as AB : BC = p : q")
    p_, q_ = int(ratio.group(1)), int(ratio.group(2))
    if p_ * t_bc != q_ or Rational(p_, q_).q != q_:
        raise AssertionError(f"AB : BC = {p_} : {q_} is not 1 : {t_bc} in its simplest form")


# check-parallel-opposite: PQ = (k + 3) i + 4 j parallel to RS = 6 i - 8 j.
_sol = solve(list(Matrix([k + 3, 4]) - s * Matrix([6, -8])), [k, s], dict=True)[0]
check_parallel_opposite = [_sol[k]]

# ex-geometry: OC = 3/5 a (OC : CA = 3 : 2), OD = a + 1/4 (b - a) (AD : DB = 1 : 3),
# OX = mu OD (along OD) = b + lambda (OC - b) (along BC from B).
OC_g = Rational(3, 3 + 2) * a
OD_g = a + Rational(1, 1 + 3) * (b - a)
route_mu = mu * OD_g
route_lam = b + lam * (OC_g - b)
_diff = (route_mu - route_lam).expand()
_sol = solve([_diff.coeff(a), _diff.coeff(b)], [lam, mu], dict=True)[0]
geo_scalars = {r"\lambda": _sol[lam], r"\mu": _sol[mu]}
OX_g = route_mu.subs(mu, _sol[mu])
assert simplify(OX_g - route_lam.subs(lam, _sol[lam])) == 0


def check_ex_geometry(tex):
    found = chunks(tex)
    if len(found) != 5:
        raise AssertionError(f"expected OD, two routes to OX, the scalars and OX: got {len(found)} statements")
    statement(found[0], r"\overrightarrow{OD}", OD_g, "(a) OD")
    routes = []
    for chunk in found[1:3]:
        sides = chunk.split("=")
        if len(sides) != 2 or norm(sides[0]) != norm(r"\overrightarrow{OX}"):
            raise AssertionError(f"(b) expected OX = ..., got {chunk!r}")
        routes.append(value(sides[1]))
    by_symbol = {}
    for route in routes:
        scalar = route.free_symbols & {lam, mu}
        if len(scalar) != 1:
            raise AssertionError(f"(b) {route} should contain exactly one of lambda, mu")
        by_symbol[scalar.pop()] = route
    if set(by_symbol) != {lam, mu}:
        raise AssertionError("(b) needs one route in mu and one in lambda")
    same(by_symbol[mu], route_mu, "(b) route along OD")
    same(by_symbol[lam], route_lam, "(b) route along BC")
    assignments(found[3], geo_scalars, "(c)")
    statement(found[4], r"\overrightarrow{OX}", OX_g, "(c) OX")


# check-route: OP = 1/4 b (OP : PB = 1 : 3); Y on AP with AY = lambda AP.
check_route = a + lam * (Rational(1, 1 + 3) * b - a)

# check-extended: OP = 2/3 a (OP : PA = 2 : 1). E on line BP: b + lambda (OP - b); on the line through A
# parallel to OB: a + mu b. AE = mu b.
_diff = (b + lam * (Rational(2, 2 + 1) * a - b) - (a + mu * b)).expand()
_sol = solve([_diff.coeff(a), _diff.coeff(b)], [lam, mu], dict=True)[0]
assert _sol[lam] > 1  # E lies on BP extended beyond P
check_extended = _sol[mu] * b

# check-ratio: OP = 1/2 a (mid-point), OQ = 2/3 b (OQ : QB = 2 : 1), OM = a + 2/5 (b - a) (AM : MB = 2 : 3).
# X on OM: mu OM; on PQ: OP + lambda (OQ - OP). OX : XM = mu : (1 - mu).
_OM = a + Rational(2, 2 + 3) * (b - a)
_OP, _OQ = Rational(1, 2) * a, Rational(2, 2 + 1) * b
_diff = (mu * _OM - (_OP + lam * (_OQ - _OP))).expand()
_sol = solve([_diff.coeff(a), _diff.coeff(b)], [lam, mu], dict=True)[0]
assert 0 < _sol[mu] < 1 and 0 < _sol[lam] < 1  # X lies inside both segments
check_ratio = _sol[mu] / (1 - _sol[mu])


def ratio(tex, truth):
    """`p : q` with whole numbers in lowest terms, equal to the truth p/q."""
    found = chunks(tex)
    if len(found) != 1:
        raise ValueError(f"{tex!r} should be one ratio")
    match = re.fullmatch(r"\s*(\d+)\s*:\s*(\d+)\s*", found[0])
    if not match:
        raise ValueError(f"cannot read {found[0]!r} as p : q")
    p_, q_ = int(match.group(1)), int(match.group(2))
    if Rational(p_, q_) != truth or Rational(p_, q_).q != q_:
        raise AssertionError(f"{p_} : {q_} is not {truth} in its simplest form")


CHECKS = {
    "before-ab": lambda tex: single(tex, before_ab),
    "before-ratio": lambda tex: single(tex, before_ratio),
    "ex-combine": check_ex_combine,
    "check-magnitude-combo": lambda tex: single(tex, check_magnitude_combo),
    "ex-magnitude-k": lambda tex: k_values(tex, ex_magnitude_k),
    "ex-equate-numbers": lambda tex: one_assignment(tex, ex_equate_numbers),
    "ex-equate-abstract": lambda tex: one_assignment(tex, ex_equate_abstract),
    "check-equate-inside": lambda tex: one_assignment(tex, check_equate_inside),
    "ex-parallel-k": lambda tex: k_values(tex, ex_parallel_k),
    "ex-collinear": check_ex_collinear,
    "check-parallel-opposite": lambda tex: k_values(tex, check_parallel_opposite),
    "ex-geometry": check_ex_geometry,
    "check-route": lambda tex: single(tex, check_route),
    "check-extended": lambda tex: single(tex, check_extended),
    "check-ratio": lambda tex: ratio(tex, check_ratio),
    "check-k-positive": lambda v, tolerance=None: check_numeric(v, check_k_positive, sf=None, dp=0, tolerance=tolerance),
}

NUMERIC = {
    "check-k-positive": {"dp": 0},
}


def verify(id, value_, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value_) if tolerance is None else CHECKS[id](value_, tolerance)


if __name__ == "__main__":
    for name in ("before_ab", "before_ratio", "ex_combine_sum", "ex_combine_mag", "ex_magnitude_k", "check_magnitude_combo",
                 "check_k_positive", "ex_equate_numbers", "ex_equate_abstract", "check_equate_inside", "ex_parallel_k",
                 "t_ac", "t_bc", "check_parallel_opposite", "OD_g", "geo_scalars", "OX_g", "check_route", "check_extended", "check_ratio"):
        print(name, globals()[name])
