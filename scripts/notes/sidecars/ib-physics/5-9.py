"""Answer checks for IB Physics lesson 5.9 (nuclear stability and the neutrino). Not shipped to the browser.

Only an answer that gives one quantity in several units needs a sidecar: a verify kind reads only the last value of
$\\Delta m = 1020\\ \\text{MeV}\\,c^{-2} \\approx 1.1\\ \\text{u} \\approx 1.8 \\times 10^{-27}\\ \\text{kg}$.
CHECKS[id] lists, in the order the answer gives them, one value per unit:
  kind   a verify_kinds number kind for that value ("exact" with =, "rounded" or "standard-form" with \\approx)
  truth  the value, computed from the question's own data (physics data booklet names allowed)
  sf     the significant figures required (left out for an exact value)
  unit   the unit, compared after mathparse._normal_unit
The value after each "=" or "\\approx" is checked by verify_kinds with its own kind; a wrong number or unit, or the
wrong count of values, is an AssertionError; unreadable text is a ValueError.
Everything else in the lesson uses its declarative `verify` block.
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import mathparse  # noqa: E402
import verify_kinds  # noqa: E402

CHECKS = {
    # A = 120, binding energy per nucleon 8.5 MeV; 1 u = 931.5 MeV c-2 = 1.661e-27 kg
    "ex-mass-defect-estimate": [
        {"kind": "exact", "truth": "120*8.5", "unit": "MeV c-2"},
        {"kind": "rounded", "truth": "120*8.5/u_MeV", "sf": 2, "unit": "u"},
        {"kind": "standard-form", "truth": "120*8.5/u_MeV*u_kg", "sf": 2, "unit": "kg"},
    ],
}

_PIECE = re.compile(r"^\s*(-?\d+(?:\.\d+)?(?:\s*\\times\s*10\^\{-?\d+\})?)\s*(.*?)\s*$", re.S)


def published(text):
    """[(relation, number TeX, normalised unit)] for each value after an = or \\approx."""
    cleaned = mathparse._strip_decorations(str(text))
    cuts = mathparse._top_level_cuts(cleaned, r"\\approx|=")
    if not cuts:
        raise ValueError(f"{text!r} has no = or \\approx")
    values = []
    for k, (start, end) in enumerate(cuts):
        piece = cleaned[end:cuts[k + 1][0] if k + 1 < len(cuts) else len(cleaned)]
        match = _PIECE.match(piece)
        if not match:
            raise ValueError(f"cannot read a value in {piece!r}")
        values.append((cleaned[start:end], match.group(1), mathparse._normal_unit(match.group(2)) if match.group(2) else ""))
    return values


def verify(id_, text, tolerance=None):
    specs = CHECKS[id_]
    values = published(text)
    if len(values) != len(specs):
        raise AssertionError(f"{text!r} gives {len(values)} value(s), {len(specs)} expected")
    for (relation, number, unit), spec in zip(values, specs):
        if unit != mathparse._normal_unit(spec["unit"]):
            raise AssertionError(f"{text!r}: {number} has unit {unit!r}, expected {mathparse._normal_unit(spec['unit'])!r}")
        options = {key: spec[key] for key in ("kind", "truth", "sf") if key in spec}
        verify_kinds.check(options, f"x {relation} {number}", physics=True)
