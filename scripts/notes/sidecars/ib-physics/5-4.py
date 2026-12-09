"""Answer checks for IB Physics lesson 5.4 (the photoelectric effect). Not shipped to the browser.

Only an answer that pairs a value with a conclusion needs a sidecar: no verify kind reads
"$E \\approx 2.1\\ \\text{eV}$. This is less than the ... work function, so no electrons are released ...".
CHECKS[id] gives:
  value  a verify block (verify_kinds kind, truth from the question's own data, sf, unit) for the answer's FIRST maths
         span, which must hold the calculated value
  says   phrases the prose must contain (the conclusion), matched case-insensitively after collapsing spaces
  never  phrases it must not contain (the opposite conclusion)
A wrong value, unit or conclusion is an AssertionError; an answer with no maths span is a ValueError.
Everything else in the lesson uses its declarative `verify` block.
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import verify_kinds  # noqa: E402

CHECKS = {
    # 590 nm photon against a 2.3 eV work function: E = hc/lambda in eV, below 2.3 eV, so no emission
    "ex-yellow-light-photon": {
        "value": {"kind": "rounded", "truth": "h*c/(590*10**-9)/e", "sf": 2, "unit": "eV"},
        "says": ["less than", "no electrons are released"],
        "never": ["more than", "greater than", "electrons are emitted"],
    },
}


def verify(id_, text, tolerance=None):
    spec = CHECKS[id_]
    match = re.match(r"\s*(\$[^$]+\$)", str(text))
    if not match:
        raise ValueError(f"{text!r} does not start with the calculated value in $...$")
    verify_kinds.check(spec["value"], match.group(1), physics=True)
    prose = re.sub(r"\s+", " ", str(text)).lower()
    for phrase in spec["says"]:
        if phrase not in prose:
            raise AssertionError(f"{text!r} does not state {phrase!r}")
    for phrase in spec.get("never", []):
        if phrase in prose:
            raise AssertionError(f"{text!r} says {phrase!r}, the wrong conclusion")
