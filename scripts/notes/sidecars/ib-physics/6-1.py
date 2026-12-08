"""Answer checks for IB Physics lesson 6.1 (units, measurement and estimation). Not shipped to the browser.

Only answers that combine a calculated value with a written reason need a sidecar: no verify kind reads both. CHECKS[id]:
  value     the `verify` block for the final $...$ segment of the answer (the calculated value)
  reasoning the `verify` block for the prose before it (an explanation kind with `requires` phrases)
The published answer must end with one $...$ segment holding the value; the text before it is the reasoning. A wrong
value or missing reasoning is an AssertionError; an answer with no final maths segment is a ValueError.
Everything else in the lesson uses its declarative `verify` block.
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import verify_kinds  # noqa: E402

CHECKS = {
    # 25 oscillations take 31.5 s: T = 31.5 / 25; reaction time counts once, so its share per period is 25 times smaller
    "ex-pendulum-timing": {
        "value": {"kind": "exact", "truth": "31.5/25", "unit": "s"},
        "reasoning": {
            "kind": "explanation",
            "truth": "reaction time affects the total once; spread over 25 oscillations; percentage uncertainty 25 times smaller",
            "requires": ["reaction time", "once", "25 oscillations", "25 times smaller"],
        },
    },
}

_FINAL_MATH = re.compile(r"^(.*)\$([^$]+)\$\s*$", re.S)


def verify(id_, text, tolerance=None):
    spec = CHECKS[id_]
    match = _FINAL_MATH.match(str(text))
    if not match:
        raise ValueError(f"{text!r} does not end with a $...$ value")
    reasoning, value = match.group(1).strip(), match.group(2)
    if not reasoning:
        raise AssertionError(f"{text!r} gives the value but no reasoning")
    verify_kinds.check(spec["value"], value, physics=True)
    verify_kinds.check(spec["reasoning"], reasoning, physics=True)
