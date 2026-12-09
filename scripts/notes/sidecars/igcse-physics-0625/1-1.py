"""Answer checks for IGCSE Physics 0625 lesson 1.1 (physical quantities and measurement). Not shipped to the browser.

Only an answer that pairs a size with a direction needs a sidecar: no verify kind reads
"$F \\approx 8.1\\ \\text{N}$ at $\\theta \\approx 30°$ north of east".
CHECKS[id] gives:
  values  one verify block per maths span of the answer, in order (verify_kinds kind, truth from the question's data)
  says    phrases the prose must contain (the direction), matched case-insensitively after collapsing spaces
  never   phrases it must not contain (the wrong direction)
A wrong value, unit, angle or direction is an AssertionError. Everything else in the lesson uses its `verify` block.
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import verify_kinds  # noqa: E402

CHECKS = {
    # 7.0 N east and 4.0 N north: size by Pythagoras, angle from tan(theta) = 4.0/7.0, measured from east towards north
    "ex-two-forces-calc": {
        "values": [
            {"kind": "rounded", "truth": "sqrt(7.0**2 + 4.0**2)", "sf": 2, "unit": "N"},
            {"kind": "angle", "truth": "atand(4.0/7.0)", "sf": 2},
        ],
        "says": ["north of east"],
        "never": ["east of north", "south"],
    },
    # 2.4 m/s north through the water, river 1.0 m/s east: angle from north towards east, tan(theta) = 1.0/2.4
    "ex-boat-scale-drawing": {
        "values": [
            {"kind": "exact", "truth": "sqrt(2.4**2 + 1.0**2)", "unit": "m/s"},
            {"kind": "angle", "truth": "atand(1.0/2.4)", "sf": 2},
        ],
        "says": ["east of north"],
        "never": ["north of east", "west"],
    },
}


def verify(id_, text, tolerance=None):
    spec = CHECKS[id_]
    spans = re.findall(r"\$[^$]+\$", str(text))
    if len(spans) != len(spec["values"]):
        raise AssertionError(f"{text!r} has {len(spans)} maths span(s), {len(spec['values'])} expected")
    for span, value in zip(spans, spec["values"]):
        verify_kinds.check(value, span, physics=True)
    prose = re.sub(r"\s+", " ", str(text)).lower()
    for phrase in spec["says"]:
        if phrase not in prose:
            raise AssertionError(f"{text!r} does not state {phrase!r}")
    for phrase in spec.get("never", []):
        if phrase in prose:
            raise AssertionError(f"{text!r} says {phrase!r}, the wrong direction")
