"""Answer checks for IB Chemistry lesson 3.9 (mass spectrometry and infrared spectroscopy). Not shipped to the browser.

No verify kind asks "which ion gives this peak": the formula kind compares a species with a typed-in truth, which would
only restate the answer. This sidecar works the answer out from the set-up instead.

CHECKS maps a check id to the molecule (its molecular formula) and the m/z of the peak. The published species must:
  - be a positive ion with charge 1+ (only ions are detected; a neutral piece is WRONG);
  - have m/z equal to the peak, using the whole-number masses the lesson uses (C 12, H 1, O 16, N 14, Cl 35, Br 79);
  - contain no more of any element than the molecule has (a fragment of that molecule).
A readable but wrong species is an AssertionError, so it can stand as a distractor; unreadable text is a ValueError.
Everything else in the lesson uses its declarative `verify` block.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import chemparse as cp  # noqa: E402
import mathparse  # noqa: E402,F401  (kept for the shared sidecar contract)

MASS = {"C": 12, "H": 1, "O": 16, "N": 14, "Cl": 35, "Br": 79}

#: id -> (molecular formula, m/z of the peak)
CHECKS = {
    "check-ms-butanone-57": ("C4H8O", 57),
}


def verify(id_, value, tolerance=None):
    if id_ not in CHECKS:
        raise KeyError(f"no assertion for {id_}")
    molecule, peak = CHECKS[id_]
    whole = cp.parse_formula(molecule)
    species = cp.parse_formula(str(value))
    unknown = set(species.counts) - set(MASS)
    if unknown:
        raise ValueError(f"{value!r}: no whole-number mass for {sorted(unknown)}")
    if species.charge != 1:
        raise AssertionError(f"{value!r} has charge {species.charge}: only 1+ ions give a peak at m/z = mass")
    mass = sum(MASS[element] * n for element, n in species.counts.items())
    if mass != peak:
        raise AssertionError(f"{value!r} has m/z {mass}, not {peak}")
    for element, n in species.counts.items():
        if n > whole.counts.get(element, 0):
            raise AssertionError(f"{value!r} has more {element} than {molecule}")
    return None


if __name__ == "__main__":
    verify("check-ms-butanone-57", r"$\ce{CH3CH2CO+}$")
    for wrong in (r"$\ce{CH3CH2CO}$", r"$\ce{CH3+}$", r"$\ce{CH3CO+}$"):
        try:
            verify("check-ms-butanone-57", wrong)
        except AssertionError:
            pass
        else:
            raise SystemExit(f"{wrong} accepted")
    print("ok")
