"""Sine regression assertions for IB Maths AI lesson 4.13 (non-linear regression). Not shipped to the browser.

Why a sidecar: stats_data has no sine regression, and a verify truth is a single expression, so it cannot run the
search a GDC's SinReg does. Here the least squares fit y = a sin(bx + c) + d is computed from each question's own data:
for a fixed b the model p sin(bx) + q cos(bx) + d is linear, so p, q, d come from the normal equations; b is found by a
coarse scan, then a golden-section search, of the sum of square residuals. Then a = sqrt(p^2 + q^2) > 0 and c = atan2(q, p)
in (-pi, pi], the form a GDC usually shows (another GDC may show an equivalent c, or a negative a with c moved by pi).
Published values are read by verify_kinds' own `solutions` and `numeric` checkers. Every other block uses its own
`verify`.
"""
import sys
from pathlib import Path

import mpmath

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import verify_kinds  # noqa: E402
from sympy import Float  # noqa: E402

DIGITS = 30


def _linear_part(x, y, b):
    """(p, q, d, SS_res) of the least squares fit y = p sin(bx) + q cos(bx) + d for a fixed b."""
    rows = [[mpmath.sin(b * xi), mpmath.cos(b * xi), mpmath.mpf(1)] for xi in x]
    a = mpmath.matrix(3, 3)
    r = mpmath.matrix(3, 1)
    for row, yi in zip(rows, y):
        for i in range(3):
            r[i] += row[i] * yi
            for j in range(3):
                a[i, j] += row[i] * row[j]
    p, q, d = mpmath.lu_solve(a, r)
    ss = sum((p * row[0] + q * row[1] + d - yi) ** 2 for row, yi in zip(rows, y))
    return p, q, d, ss


def sinreg(x, y, low, high):
    """(a, b, c, d) of the least squares sine model, with b searched in [low, high] (radians per unit of x)."""
    with mpmath.workdps(DIGITS + 10):
        x = [mpmath.mpf(str(v)) for v in x]
        y = [mpmath.mpf(str(v)) for v in y]
        low, high = mpmath.mpf(str(low)), mpmath.mpf(str(high))
        steps = 800
        grid = [low + (high - low) * k / steps for k in range(steps + 1)]
        best = min(range(len(grid)), key=lambda k: _linear_part(x, y, grid[k])[3])
        if best in (0, steps):
            raise ValueError("the best b is at the edge of the search range: widen it")
        lo, hi = grid[best - 1], grid[best + 1]
        ratio = (mpmath.sqrt(5) - 1) / 2
        for _ in range(120):
            m1, m2 = hi - ratio * (hi - lo), lo + ratio * (hi - lo)
            if _linear_part(x, y, m1)[3] < _linear_part(x, y, m2)[3]:
                hi = m2
            else:
                lo = m1
        b = (lo + hi) / 2
        p, q, d, _ = _linear_part(x, y, b)
        a = mpmath.sqrt(p ** 2 + q ** 2)
        c = mpmath.atan2(q, p)
        return tuple(Float(str(v), DIGITS) for v in (a, b, c, d))


#: Harbour depth h (m), t hours after 6 am (ex-harbour-sinreg).
HARBOUR_T = [0, 2.5, 5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5]
HARBOUR_H = [5.3, 3.2, 2.1, 3.5, 5.5, 5.2, 3.1, 2.0, 3.7, 5.4]
#: Mean monthly temperature T (°C) in month t (check-city-sinreg-max).
CITY_T = list(range(1, 13))
CITY_TEMP = [5.0, 5.1, 9.5, 13.9, 18.6, 22.0, 22.6, 21.8, 18.1, 14.7, 9.1, 5.5]

HARBOUR = sinreg(HARBOUR_T, HARBOUR_H, 0.3, 0.8)
CITY = sinreg(CITY_T, CITY_TEMP, 0.3, 0.8)


def parameters(fit):
    a, b, c, d = fit

    def check(tex):
        verify_kinds.k_solutions(tex, [{"a": a, "b": b, "c": c, "d": d}], {"sf": 3})
    return check


def numeric(truth, sf):
    def check(value, tolerance=None):
        verify_kinds.k_numeric(value, truth, {"sf": sf}, tolerance)
    return check


CHECKS = {
    "ex-harbour-sinreg": parameters(HARBOUR),
    "check-city-sinreg-max": numeric(CITY[0] + CITY[3], 3),
}
NUMERIC = {"check-city-sinreg-max": {"sf": 3}}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)
