"""SymPy assertions for 0580 lesson 6.6 (three-dimensional trigonometry). Not shipped to the browser.

`ex-face-diagonals` answers two parts, an angle and an area, so no single verify kind reads it. The answer is split at
its top-level comma and each part is checked with its own kind's checker (`angle` to 1 d.p., `rounded` to 3 s.f. in
cm^2). The truth comes from coordinates of the cuboid's corners (dot product for the angle, half the cross product's
length for the area), not from the lesson's cosine-rule route. Everything else uses its declarative `verify` block.
"""
import sys
from pathlib import Path

from sympy import Matrix, acos, pi

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import verify_kinds as vk  # noqa: E402
from mathparse import _split, _strip_decorations, _top_level_cuts  # noqa: E402


def parts(tex, checks):
    cleaned = _strip_decorations(tex).strip()
    pieces = [piece.strip() for piece in _split(cleaned, _top_level_cuts(cleaned, r",")) if piece.strip()]
    if len(pieces) != len(checks):
        raise AssertionError(f"{tex!r} gives {len(pieces)} part(s), {len(checks)} expected")
    with vk.mp.keep_constant():
        for piece, (kind, truth, opts) in zip(pieces, checks):
            kind(piece, truth, opts)


# Cuboid ABCDEFGH, AB = 8 along x, BC = 6 along y, height 4; F is above B.
A, C, F = Matrix([0, 0, 0]), Matrix([8, 6, 0]), Matrix([8, 0, 4])
AC, AF = C - A, F - A
ANGLE_CAF = acos(AC.dot(AF) / (AC.norm() * AF.norm())) * 180 / pi
AREA_ACF = AC.cross(AF).norm() / 2

CHECKS = {
    "ex-face-diagonals": lambda tex: parts(tex, [
        (vk.k_angle, ANGLE_CAF, {"dp": 1}),
        (vk.k_rounded, AREA_ACF, {"sf": 3, "unit": "cm^2"}),
    ]),
}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)
