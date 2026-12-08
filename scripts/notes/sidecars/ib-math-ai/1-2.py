"""SymPy assertions for IB Maths AI lesson 1.2 (arithmetic sequences and series). Not shipped to the browser.

Why a sidecar: ex-water-tank asks for two things, the amount on day 12 and the last day with a positive amount, and its
answer names them `u_{12}` and `n`. The declarative `assignments` kind only takes plain names such as `x` or `n12`, so it
cannot read `u_{12}`. Here the published answer must give exactly those two names, `u_{12}` with its unit (litres), and
both values must equal the truths computed from the question's data. Every other block uses its own `verify` block.
"""
import sys
from pathlib import Path

from sympy import floor, simplify

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_assignments  # noqa: E402

# ex-water-tank: u_1 = 2350 litres at the end of day 1, 85 litres used each day after that.
TANK_START, TANK_USE = 2350, 85
TANK_DAY_12 = TANK_START + (12 - 1) * (-TANK_USE)
# Last n with u_n = 2350 - 85(n - 1) > 0: n - 1 < 2350/85, and 2350/85 is not a whole number.
TANK_LAST_DAY = floor(TANK_START / TANK_USE) + 1
assert TANK_START % TANK_USE != 0


def named_values(truths, units):
    """The published text gives exactly the names in `truths`, each equal to its truth; a name in `units` must be
    followed by that unit as \\text{ unit}, which is removed before the values are read."""
    def check(tex):
        text = tex
        for name, unit in units.items():
            marker = f"\\text{{ {unit}}}"
            if marker not in text:
                raise AssertionError(f"{tex!r} does not give {name} in {unit}")
            text = text.replace(marker, "", 1)
        published = parse_assignments(text)
        if set(published) != set(truths):
            raise AssertionError(f"published names {sorted(published)} are not {sorted(truths)}")
        for name, value in truths.items():
            if simplify(published[name] - value) != 0:
                raise AssertionError(f"published {name} = {published[name]} is not {value}")
    return check


CHECKS = {
    "ex-water-tank": named_values({"u_{12}": TANK_DAY_12, "n": TANK_LAST_DAY}, {"u_{12}": "litres"}),
}
NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)
