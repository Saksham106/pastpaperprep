"""SymPy assertions for 0606 lesson 13.2 (position vectors and unit vectors). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: the answers are vectors written as a i + b j (no declarative kind reads bold i and j), column vectors
with a scalar in front (the `vector` kind reads only the matrix and would ignore a wrong 1/sqrt(13)), two named
vectors in one answer, and a reverse question with two values of k.

How the truths are built (no final answer is typed in):
  - vectors between points: end position vector minus start position vector;
  - a point reached from a known point: its position vector plus the given vector;
  - the parallelograms ABCD and KLMN: D = A + (C - B) and L = K + (M - N), each checked against the other pair of sides;
  - points on a line: a + m/(m + n) (b - a) from the stated ratio, and the midpoint relation solved for the end;
  - unit vectors: the vector divided by sqrt(x^2 + y^2) computed here; a given magnitude times that unit vector;
  - the reverse question: SymPy solves |AB|^2 = 10^2 for k.

Every column vector in the published text, with any scalar in front of it, is turned into x i + y j before parsing,
so the scalar is part of the value compared.
"""
import re
import sys
from pathlib import Path

from sympy import Eq, Matrix, Rational, simplify, solve, sqrt, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer  # noqa: E402

i, j, k = symbols("i j k")


def _columns_to_ij(tex):
    """\\begin{pmatrix} x \\\\ y \\end{pmatrix} -> \\left((x)\\mathbf{i} + (y)\\mathbf{j}\\right), so a scalar in front stays."""
    def repl(match):
        entries = [e.strip() for e in match.group(2).split("\\\\")]
        if len(entries) != 2 or not all(entries):
            raise AssertionError(f"{match.group(0)!r} is not a two-dimensional column vector")
        return rf"\left(({entries[0]})\mathbf{{i}} + ({entries[1]})\mathbf{{j}}\right)"
    return re.sub(r"\\begin\{([pb]matrix)\}(.*?)\\end\{\1\}", repl, tex, flags=re.S)


def _value(piece):
    """A sympy expression in i and j for one side of a statement."""
    piece = _columns_to_ij(piece.strip())
    if "\\mathbf" not in piece:
        raise ValueError(f"{piece!r} has no vector in it")
    piece = re.sub(r"\\mathbf\{\s*([ij])\s*\}", r" \1 ", piece)
    if "\\mathbf" in piece:
        raise ValueError(f"unreadable bold letter in {piece!r}")
    expr = parse_answer(piece)
    stray = expr.free_symbols - {i, j}
    if stray:
        raise ValueError(f"{piece!r} has stray symbols {stray}")
    return expr


def _same(expr, truth, where):
    if simplify(expr - truth) != 0:
        raise AssertionError(f"{where}: {expr} is not {truth}")


def _statements(tex):
    """[(name or None, [rhs pieces])] for each $...$ statement in the published text."""
    chunks = re.findall(r"\$([^$]+)\$", tex) or [tex]
    out = []
    for chunk in chunks:
        sides = chunk.split("=")
        lhs = sides[0].strip()
        named = re.fullmatch(r"\\overrightarrow\{([A-Z]{2})\}", lhs)
        if len(sides) == 1:
            out.append((None, [lhs]))
        elif named:
            out.append((named.group(1), sides[1:]))
        else:
            raise ValueError(f"cannot read the left side {lhs!r}")
    return out


def check_named(tex, truths):
    """Every named vector in `truths` ({'AB': expr}) is published once, and every form of it equals the truth."""
    seen = set()
    for name, pieces in _statements(tex):
        if name is None:
            continue
        if name not in truths:
            raise AssertionError(f"published statement {name!r} is not one of {sorted(truths)}")
        if name in seen:
            raise AssertionError(f"{name} is published twice")
        for piece in pieces:
            _same(_value(piece), truths[name], name)
        seen.add(name)
    missing = set(truths) - seen
    if missing:
        raise AssertionError(f"no answer for {sorted(missing)}")


def check_option(tex, truth):
    """A single vector expression (no name), such as a multiple-choice option or a unit vector."""
    (name, pieces), = _statements(tex)
    if name is not None or len(pieces) != 1:
        raise ValueError(f"{tex!r} should be a single expression")
    _same(_value(pieces[0]), truth, "option")


def check_k_values(tex, truths):
    """`k = p \\text{ or } k = q`: the same values as the truth, in increasing order."""
    body = tex.strip().strip("$")
    parts = re.split(r"\\text\{\s*or\s*\}", body)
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
        _same(g, w, "k")


def ij(vec):
    return vec[0] * i + vec[1] * j


def unit(vec):
    return vec / sqrt(vec.dot(vec))


# ------------------------------------------------------------------------------------------------ truths
# before-reverse: KL = (-4, 9), so LK = -KL.
before_reverse = ij(-Matrix([-4, 9]))

# ex-ab: a = -5i + 2j, b = 4i - 3j, BD = -2i + 7j.
a_ab, b_ab = Matrix([-5, 2]), Matrix([4, -3])
ex_ab = {"AB": ij(b_ab - a_ab), "OD": ij(b_ab + Matrix([-2, 7]))}

# ex-parallelogram: ABCD in order, a, b, c given; AD = BC.
A_p, B_p, C_p = Matrix([-1, -3]), Matrix([6, -1]), Matrix([4, 5])
D_p = A_p + (C_p - B_p)
assert C_p - D_p == B_p - A_p  # DC = AB, so ABCD really is a parallelogram with this D
ex_parallelogram = {"OD": ij(D_p)}

# check-parallelogram-l: KLMN in order, k, m, n given; KL = NM.
K_l, M_l, N_l = Matrix([2, 5]), Matrix([9, -1]), Matrix([-3, 1])
L_l = K_l + (M_l - N_l)
assert M_l - L_l == N_l - K_l  # LM = KN, so KLMN really is a parallelogram with this L
check_parallelogram_l = ij(L_l)

# ex-ratio (show that): AP : PB = 2 : 3 from A(-7, 5) to B(8, -5); the target is the given (-1, 1).
A_r, B_r = Matrix([-7, 5]), Matrix([8, -5])
p_r = A_r + Rational(2, 2 + 3) * (B_r - A_r)
assert p_r == B_r + Rational(3, 2 + 3) * (A_r - B_r)  # the same point measured from B
ex_ratio = {"OP": ij(p_r)}

# check-midpoint-reverse: M is the midpoint of PQ, p and m given: m = (p + q)/2 solved for q.
qx, qy = symbols("qx qy")
p_m, m_m = Matrix([6, -1]), Matrix([2, 3])
sol = solve([Eq((p_m[0] + qx) / 2, m_m[0]), Eq((p_m[1] + qy) / 2, m_m[1])], [qx, qy], dict=True)[0]
check_midpoint_reverse = ij(Matrix([sol[qx], sol[qy]]))

# check-ratio-from-b: BQ : QA = 1 : 4 on AB, a = (7, -4), b = (-3, 11).
a_q, b_q = Matrix([7, -4]), Matrix([-3, 11])
check_ratio_from_b = ij(b_q + Rational(1, 1 + 4) * (a_q - b_q))

# ex-unit: A(7, 2), B(1, 6); unit vector in the direction of AB.
ex_unit = ij(unit(Matrix([1, 6]) - Matrix([7, 2])))

# check-unit-qp: p = 4i - 5j, q = 6i - 11j; unit vector in the direction of QP = p - q.
check_unit_qp = ij(unit(Matrix([4, -5]) - Matrix([6, -11])))

# ex-drone: start 4i + 6j, move 35 in the direction of -9i + 12j.
ex_drone = {"OC": ij(Matrix([4, 6]) + 35 * unit(Matrix([-9, 12])))}

# check-scale-ac: A(-5, 1), C(15, -14); B on AC with AB = 10, so b = a + 10 * (unit vector along AC).
check_scale_ac = ij(Matrix([-5, 1]) + 10 * unit(Matrix([15, -14]) - Matrix([-5, 1])))

# ex-reverse-k: A(3, -1), B(k, 5), |AB| = 10.
AB_k = Matrix([k, 5]) - Matrix([3, -1])
ex_reverse_k = solve(Eq(AB_k.dot(AB_k), 10 ** 2), k)


CHECKS = {
    "before-reverse": lambda tex: check_option(tex, before_reverse),
    "ex-ab": lambda tex: check_named(tex, ex_ab),
    "ex-parallelogram": lambda tex: check_named(tex, ex_parallelogram),
    "check-parallelogram-l": lambda tex: check_option(tex, check_parallelogram_l),
    "ex-ratio": lambda tex: check_named(tex, ex_ratio),
    "check-midpoint-reverse": lambda tex: check_option(tex, check_midpoint_reverse),
    "check-ratio-from-b": lambda tex: check_option(tex, check_ratio_from_b),
    "ex-unit": lambda tex: check_option(tex, ex_unit),
    "check-unit-qp": lambda tex: check_option(tex, check_unit_qp),
    "ex-drone": lambda tex: check_named(tex, ex_drone),
    "check-scale-ac": lambda tex: check_option(tex, check_scale_ac),
    "ex-reverse-k": lambda tex: check_k_values(tex, ex_reverse_k),
}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    for name in ("before_reverse", "ex_ab", "ex_parallelogram", "check_parallelogram_l", "ex_ratio", "check_midpoint_reverse",
                 "check_ratio_from_b", "ex_unit", "check_unit_qp", "ex_drone", "check_scale_ac", "ex_reverse_k"):
        print(name, globals()[name])
