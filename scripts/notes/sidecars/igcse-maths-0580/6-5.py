"""SymPy assertions for 0580 lesson 6.5 (non-right-angled triangles). Not shipped to the browser.

`ex-bearing-journey` answers two parts, a distance in km and a bearing, so no single verify kind reads it. The answer is
split at its top-level comma and each part is checked with its own kind's checker (`rounded` to 3 s.f. in km, `bearing`
to 1 d.p.). The truth comes from east/north components of the two legs, not from the lesson's cosine-then-sine-rule
route, so it checks that route independently. Everything else in the lesson uses its declarative `verify` block.
"""
import sys
from pathlib import Path

from sympy import atan2, cos, pi, sin, sqrt

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import verify_kinds as vk  # noqa: E402
from mathparse import _split, _strip_decorations, _top_level_cuts  # noqa: E402

DEG = pi / 180


def parts(tex, checks):
    cleaned = _strip_decorations(tex).strip()
    pieces = [piece.strip() for piece in _split(cleaned, _top_level_cuts(cleaned, r",")) if piece.strip()]
    if len(pieces) != len(checks):
        raise AssertionError(f"{tex!r} gives {len(pieces)} part(s), {len(checks)} expected")
    with vk.mp.keep_constant():
        for piece, (kind, truth, opts) in zip(pieces, checks):
            kind(piece, truth, opts)


def journey(legs):
    """(distance, bearing in degrees) of the end point from the start, for legs [(length, bearing in degrees)]."""
    east = sum(length * sin(bearing * DEG) for length, bearing in legs)
    north = sum(length * cos(bearing * DEG) for length, bearing in legs)
    return sqrt(east**2 + north**2), atan2(east, north) / DEG


DISTANCE, BEARING = journey([(14, 50), (9, 130)])

CHECKS = {
    "ex-bearing-journey": lambda tex: parts(tex, [
        (vk.k_rounded, DISTANCE, {"sf": 3, "unit": "km"}),
        (vk.k_bearing, BEARING, {"dp": 1}),
    ]),
}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)
