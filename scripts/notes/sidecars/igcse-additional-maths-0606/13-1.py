"""SymPy assertions for 0606 lesson 13.1 (vector notation). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError).

Why a sidecar: the answers are vectors written as a i + b j (no declarative kind reads bold i and j), as column vectors
next to an i, j form, or in terms of bold letters such as a and c, and one example has three named parts.

How the truths are built (no final answer is typed in):
  - grid and context questions: the vector is end point minus start point, from the coordinates or the stated
    east/north steps (i = east, j = north);
  - conversions: the i, j expression from the question is parsed and its coefficients read off;
  - reversals: the given vector times -1;
  - the parallelograms: vertices are placed as position vectors (O = 0, A = a, C = c, B = a + c; P = 0, Q = u,
    R = u + v, S = v), and each named vector XY is Y - X.

Published text is read piece by piece: every `$...$` statement `\\overrightarrow{XY} = ... = ...` must name the asked
vector, and EVERY expression after an `=` (an i, j form, a column vector, or bold letters) must equal the truth.
"""
import re
import sys
from pathlib import Path

from sympy import Matrix, simplify, symbols

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer, parse_vector  # noqa: E402

i, j, a, c, u, v = symbols("i j a c u v")
BASIS = (i, j)


def _bold_to_letters(tex):
    tex = tex.replace("$", "")
    tex = re.sub(r"\\(?:mathbf|boldsymbol|underline)\{\s*([a-z])\s*\}", r" \1 ", tex)
    if "\\mathbf" in tex or "\\boldsymbol" in tex:
        raise ValueError(f"unreadable bold letter in {tex!r}")
    return tex


def _value(piece):
    """A sympy expression in the bold letters (i, j, a, c, u, v) for one side: column vectors become x i + y j."""
    piece = re.sub(r"\\text\{\s*km\s*\}\s*$", "", piece.strip()).strip()  # a unit after the whole vector
    if "matrix" in piece:
        entries = parse_vector(piece)
        if len(entries) != 2:
            raise AssertionError(f"{piece!r} is not a two-dimensional column vector")
        return entries[0] * i + entries[1] * j
    if "\\mathbf" not in piece and "\\boldsymbol" not in piece and "\\underline" not in piece:
        raise ValueError(f"{piece!r} has no vector in it")
    expr = parse_answer(_bold_to_letters(piece))
    stray = expr.free_symbols - {i, j, a, c, u, v}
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
        sides = [s for s in chunk.split("=")]
        lhs = sides[0].strip()
        named = re.fullmatch(r"\\overrightarrow\{([A-Z]{2})\}", lhs)
        if len(sides) == 1:
            out.append((None, [lhs]))
        elif named:
            out.append((named.group(1), sides[1:]))
        else:
            out.append((lhs, sides[1:]))
    return out


def check_named(tex, truths, need_ij=False, need_column=False):
    """Every named vector in `truths` ({'PQ': expr}) is published once, and every form of it equals the truth."""
    seen = {}
    for name, pieces in _statements(tex):
        if name is None:
            continue
        if name not in truths:
            raise AssertionError(f"published statement {name!r} is not one of {sorted(truths)}")
        if name in seen:
            raise AssertionError(f"{name} is published twice")
        for piece in pieces:
            _same(_value(piece), truths[name], name)
        seen[name] = pieces
    missing = set(truths) - set(seen)
    if missing:
        raise AssertionError(f"no answer for {sorted(missing)}")
    for name, pieces in seen.items():
        if need_ij and not any("matrix" not in p for p in pieces):
            raise AssertionError(f"{name}: the i, j form is missing")
        if need_column and not any("matrix" in p for p in pieces):
            raise AssertionError(f"{name}: the column vector is missing")


def check_lhs(tex, lhs_tex, truth, need_ij=False, need_column=False):
    """One statement `lhs = ... = ...` whose left side is `lhs_tex` and whose every right side equals the truth."""
    (name, pieces), = _statements(tex)
    arrow = re.fullmatch(r"\\overrightarrow\{([A-Z]{2})\}", lhs_tex)
    wanted = arrow.group(1) if arrow else lhs_tex
    if name is None or re.sub(r"\s", "", name) != re.sub(r"\s", "", wanted):
        raise AssertionError(f"left side {name!r} is not {lhs_tex!r}")
    for piece in pieces:
        _same(_value(piece), truth, lhs_tex)
    if need_ij and not any("matrix" not in p for p in pieces):
        raise AssertionError("the i, j form is missing")
    if need_column and not any("matrix" in p for p in pieces):
        raise AssertionError("the column vector is missing")


def check_option(tex, truth):
    """A multiple-choice option: one vector expression (no name)."""
    (name, pieces), = _statements(tex)
    if name is not None and len(pieces) != 1:
        raise ValueError(f"option {tex!r} should be a single expression")
    _same(_value(pieces[0]), truth, "option")


def ij(vec):
    return vec[0] * i + vec[1] * j


def coefficients(tex):
    expr = _value(tex)
    poly = Matrix([expr.coeff(i), expr.coeff(j)])
    _same(ij(poly), expr, "conversion")
    return poly


# ------------------------------------------------------------------------------------------------ truths
EAST, NORTH = Matrix([1, 0]), Matrix([0, 1])

P, Q = Matrix([1, 5]), Matrix([6, 2])           # figure 13-1-grid-vectors
C_pt, D_pt = Matrix([8, 1]), Matrix([4, 6])     # same figure, the check's arrow

ex_grid = ij(Q - P)
ex_convert = ij(coefficients(r"6\mathbf{j} - \mathbf{i}"))
check_grid_cd = ij(D_pt - C_pt)
ex_reverse = -ij(coefficients(r"-6\mathbf{i} + 5\mathbf{j}"))
check_reverse_zero = -ij(Matrix([0, 8]))

# Parallelogram OABC as position vectors.
O_, A_, C_ = 0, a, c
B_ = A_ + (C_ - O_)
ex_parallelogram = {"CB": B_ - C_, "BA": A_ - B_, "AC": C_ - A_}

# Parallelogram PQRS: PQ = u, QR = v.
P_, Q_ = 0, u
R_ = Q_ + v
S_ = P_ + (R_ - Q_)
check_sq = Q_ - S_

# Context: i = 1 km east, j = 1 km north.
F_, I_ = Matrix([0, 0]), Matrix([0, 0]) + 9 * (-EAST) + 4 * NORTH
ex_context = ij(I_ - F_)
J_ = Matrix([0, 0])
B_buoy = J_ + 2 * EAST + 7 * (-NORTH)
check_context = ij(J_ - B_buoy)


CHECKS = {
    "ex-grid": lambda tex: check_lhs(tex, r"\overrightarrow{PQ}", ex_grid, need_ij=True, need_column=True),
    "ex-convert": lambda tex: check_lhs(tex, r"\mathbf{w}", ex_convert, need_column=True),
    "check-grid-cd": lambda tex: check_option(tex, check_grid_cd),
    "ex-reverse": lambda tex: check_lhs(tex, r"\overrightarrow{FE}", ex_reverse, need_column=True),
    "check-reverse-zero": lambda tex: check_option(tex, check_reverse_zero),
    "ex-parallelogram": lambda tex: check_named(tex, ex_parallelogram),
    "check-sq": lambda tex: check_option(tex, check_sq),
    "ex-context": lambda tex: check_lhs(tex, r"\overrightarrow{FI}", ex_context, need_ij=True, need_column=True),
    "check-context": lambda tex: check_option(tex, check_context),
}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)


if __name__ == "__main__":
    for name in ("ex_grid", "ex_convert", "check_grid_cd", "ex_reverse", "check_reverse_zero", "ex_parallelogram",
                 "check_sq", "ex_context", "check_context"):
        print(name, globals()[name])
