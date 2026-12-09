"""Answer checks for IGCSE Physics 0625 lesson 1.6 (momentum). Not shipped to the browser.

Only an answer that pairs a value with a direction in words needs a sidecar: no verify kind reads
"$v = 6.2\\ \\text{m/s}$ due north" or "$v = -2.0\\ \\text{m/s}$: ... bounces back ...".
CHECKS[id] gives:
  values  one verify block per maths span of the answer, in order (verify_kinds kind, truth from the question's data)
  says    phrases the prose must contain (the direction), matched case-insensitively after collapsing spaces
  never   phrases it must not contain (the wrong direction)
A wrong value, sign, unit or direction is an AssertionError. Everything else in the lesson uses its `verify` block.
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import verify_kinds  # noqa: E402

CHECKS = {
    # p = 527 kg m/s due north, m = 85 kg: v = p/m, in the direction of the momentum
    "ex-cyclist-velocity": {
        "values": [{"kind": "exact", "truth": "527/85", "unit": "m/s"}],
        "says": ["north"],
        "never": ["south"],
    },
    # 0.50 kg at +4.0 m/s hits 1.5 kg at rest; the 1.5 kg trolley leaves at +2.0 m/s: 0.50*4.0 = 0.50v + 1.5*2.0.
    # Second span: the speed it bounces back at, the size of v.
    "ex-trolley-bounces-back": {
        "values": [
            {"kind": "exact", "truth": "(0.50*4.0 + 1.5*0 - 1.5*2.0)/0.50", "unit": "m/s"},
            {"kind": "exact", "truth": "Abs((0.50*4.0 + 1.5*0 - 1.5*2.0)/0.50)", "unit": "m/s"},
        ],
        "says": ["bounces back"],
        "never": ["moves forwards", "same direction"],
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
