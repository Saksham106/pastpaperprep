"""SymPy assertions for lesson 5.18 (first-order differential equations). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError). A numeric check gets verify(id, value, tolerance=...)
and must declare its required precision in NUMERIC.

Truths are computed independently: dsolve / integrate for exact solutions, an exact Euler recurrence for the
numerical estimates. A solution published implicitly must be the same curve as the true solution's implicit equation
(the square root of dsolve's solution removed by a resultant), and a general solution must be the whole family, not
just a family of solutions.
"""
import sys
from pathlib import Path

from sympy import (Eq, Function, Pow, Rational, Symbol, cos, diff, dsolve, exp, integrate, nsolve, resultant, simplify,
                   sin, solve, sqrt, symbols)

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from mathparse import (  # noqa: E402
    check_antiderivative, check_numeric, check_rounded, check_same_equation, parse_answer, parse_equation,
)

x, t, k, n = symbols("x t k n")
yf = Function("y")
Y = Symbol("y")
C = Symbol("C")


def same(tex, truth, functions=()):
    published = parse_answer(tex, functions)
    if simplify(published - truth) != 0:
        raise AssertionError(f"published {published} is not {truth}")


def solve_ivp(rhs, x0, y0, var=x):
    """Particular solution of dy/dvar = rhs(var, y) through (x0, y0), by SymPy's dsolve."""
    f = Function("f")
    sol = dsolve(Eq(f(var).diff(var), rhs(var, f(var))), f(var), ics={f(x0): y0})
    return sol.rhs


def is_solution(tex, rhs, x0, y0):
    """Published explicit y(x): compare with dsolve's particular solution, then also substitute back."""
    published = parse_answer(tex)
    truth = solve_ivp(rhs, x0, y0)
    if simplify(published - truth) != 0:
        raise AssertionError(f"published {published} is not the particular solution {truth}")
    if simplify(diff(published, x) - rhs(x, published)) != 0 or simplify(published.subs(x, x0) - y0) != 0:
        raise AssertionError("published function does not satisfy the equation and the condition")


def general_family(tex, rhs):
    """A published general solution must contain the constant C, satisfy the equation for every C, AND be the whole
    family: dsolve's general solution y = g(x, C1) must be reached by C1 = h(C) with h free of x and affine in C with
    a non-zero slope, so every C1 comes from some C. (y = x ln x + e^C x satisfies the equation for every C, but
    misses every solution with C1 <= 0.)"""
    published = parse_answer(tex)
    if C not in published.free_symbols:
        raise AssertionError(f"published {published} has no arbitrary constant")
    if simplify(diff(published, x) - rhs(x, published)) != 0:
        raise AssertionError(f"published {published} does not satisfy the equation")
    f, C1 = Function("f"), Symbol("C1")
    general = dsolve(Eq(f(x).diff(x), rhs(x, f(x))), f(x)).rhs
    matches = solve(Eq(published, general), C1)
    if len(matches) != 1 or x in matches[0].free_symbols:
        raise AssertionError(f"published {published} is not a reparametrisation of {general}")
    slope = simplify(diff(matches[0], C))
    if slope == 0 or slope.free_symbols or simplify(diff(matches[0], C, 2)) != 0:
        raise AssertionError(f"C1 = {matches[0]} does not reach every C1, so {published} misses solutions")


def is_solution_of_form(tex, rhs):
    """Multiple choice: which function satisfies dy/dx = rhs(x, y)?"""
    published = parse_answer(tex)
    if simplify(diff(published, x) - rhs(x, published)) != 0:
        raise AssertionError(f"{published} is not a solution")


def sep_parts(tex):
    # e^x dy/dx = x/y, y(0) = 2 -> y dy = x e^{-x} dx. Integrate both sides independently.
    c = Symbol("c")
    lhs = integrate(Y, Y)
    rhs = integrate(x * exp(-x), x) + c
    cval = solve(lhs.subs(Y, 2) - rhs.subs(x, 0), c)[0]
    truth_y2 = simplify(2 * (rhs.subs(c, cval)))
    same(tex, truth_y2)
    # and the curve y = sqrt(published) satisfies the equation
    yy = sqrt(parse_answer(tex))
    if simplify(exp(x) * diff(yy, x) - x / yy) != 0:
        raise AssertionError("y^2 published does not satisfy the equation")


def logistic_rumour(tex):
    published = parse_answer(tex)
    if published.free_symbols - {t}:
        raise AssertionError(f"unexpected symbols in {published}")
    truth = solve_ivp(lambda tt, f: Rational(2, 1000) * f * (500 - f), 0, 50, var=t)
    if simplify(published - truth) != 0:
        raise AssertionError(f"published {published} is not {truth}")


def logistic_time(tex):
    T = solve(Eq(500 / (1 + 9 * exp(-t)), 400), t)
    real = [r for r in T if r.is_real]
    same(tex, real[0])


def logistic_fastest_time(k, a, n0):
    """Time of fastest growth for dn/dt = k n (a - n), n(0) = n0. The n of greatest rate comes from maximising the
    quadratic rate in n (second derivative negative). The solution a / (1 + B e^{-akt}) named in the question is
    fitted to n(0) = n0 and checked against the equation by substitution, then solved for that n."""
    P, B = Symbol("P"), Symbol("B")
    rate = k * P * (a - P)
    (n_fast,) = solve(diff(rate, P), P)
    assert diff(rate, P, 2) < 0
    curve = a / (1 + B * exp(-a * k * t))
    (b,) = solve(curve.subs(t, 0) - n0, B)
    curve = curve.subs(B, b)
    assert simplify(diff(curve, t) - rate.subs(P, curve)) == 0
    (time,) = [r for r in solve(Eq(curve, n_fast), t) if r.is_real]
    return time


def implicit_particular(rhs, x0, y0):
    """dsolve's particular solution y = A(x) + B(x) sqrt(Q(x)) through (x0, y0), with the square root removed by a
    resultant: the polynomial relation P(x, y) = 0 of exactly the solution curve's conic."""
    sol = solve_ivp(rhs, x0, y0)
    roots = [p for p in sol.atoms(Pow) if p.exp == Rational(1, 2)]
    assert len(roots) == 1, sol
    (root,) = roots
    s_ = Symbol("s_")
    return resultant(Y - sol.subs(root, s_), s_**2 - root.base, s_)


def homog_pf(tex):
    """Published implicit curve F(x, y) = 0 must be the SAME curve as the true solution's implicit equation (equal up
    to a non-zero constant factor), so an extra factor that adds another branch fails. Through (3, 1), and the slope
    -F_x / F_y matching (x + 3y)/(3x + y) at points of the branch, stay as smoke checks."""
    F = parse_equation(tex)
    F = F.subs({s: Symbol(s.name) for s in F.free_symbols})
    check_same_equation(tex, implicit_particular(lambda xx, f: (xx + 3 * f) / (3 * xx + f), 3, 1))
    if simplify(F.subs({x: 3, Y: 1})) != 0:
        raise AssertionError("curve does not pass through (3, 1)")
    slope = -diff(F, x) / diff(F, Y)
    target = (x + 3 * Y) / (3 * x + Y)
    guess = 1.0
    for x0 in (3, 3.2, 3.5, 4, 5):
        y0 = nsolve(F.subs(x, x0), Y, guess)
        guess = float(y0)
        if abs(float((slope - target).subs({x: x0, Y: y0}))) > 1e-9:
            raise AssertionError(f"curve slope at x = {x0} does not match the equation")


def homog_value():
    """dy/dx = (x^2 + y^2)/(xy), y(1) = 2, x, y > 0: dsolve the equation directly, take the positive branch at x = 2."""
    f = Function("f")
    sols = dsolve(Eq(f(x).diff(x), (x**2 + f(x)**2) / (x * f(x))), f(x))
    sols = sols if isinstance(sols, list) else [sols]
    for sol in sols:
        c1 = Symbol("C1")
        for cval in solve(sol.rhs.subs(x, 1) - 2, c1):
            particular = sol.rhs.subs(c1, cval)
            value = particular.subs(x, 2)
            if simplify(particular.subs(x, 1) - 2) == 0 and value.is_real and value > 0:
                return value
    raise RuntimeError("no positive branch through (1, 2)")


def sep_value():
    """y dy/dx = 4x, y(1) = 3, y > 0: integrate y dy from 3 to Y and 4x dx from 1 to 2, take the positive Y."""
    Yend = Symbol("Yend", positive=True)
    return solve(Eq(integrate(Y, (Y, 3, Yend)), integrate(4 * x, (x, 1, 2))), Yend)[0]


def euler(f, x0, y0, h, steps):
    xs, ys = Rational(x0), Rational(y0)
    for _ in range(steps):
        ys = ys + h * f(xs, ys)
        xs = xs + h
    return ys


def concavity_word(text):
    # dy/dx = y^2 => d2y/dx2 = 2y dy/dx = 2y^3, positive for y > 0: concave up, tangents below, underestimate.
    yy = Symbol("y", positive=True)
    second = diff(yy**2, yy) * yy**2
    concave_up = bool(second.is_positive)
    lower = text.lower()
    expected = ("underestimate", "concave up", "below") if concave_up else ("overestimate", "concave down", "above")
    if not all(word in lower for word in expected):
        raise AssertionError(f"option {text!r} does not match the truth {expected}")


CHECKS = {
    "before-int-ln": lambda tex: check_antiderivative(tex, 2 * x / (x**2 + 5)),
    "before-int-pf": lambda tex: check_antiderivative(tex, 2 / (x * (x + 2))),
    "before-int-parts": lambda tex: check_antiderivative(tex, x * exp(-x)),
    "ex-direct-integrate": lambda tex: is_solution(tex, lambda xx, f: 6 * xx**2 - 4, 1, 3),
    "check-is-solution": lambda tex: is_solution_of_form(tex, lambda xx, f: -3 * f),
    "ex-verify-k": lambda tex: same(tex, solve(x * diff(k * x**3, x) - k * x**3 - 4 * x**3, k)[0]),
    "check-direct-value": lambda v, tolerance: check_numeric(
        v, solve_ivp(lambda xx, f: 3 / xx, 1, 2).subs(x, exp(2)), sf=3, tolerance=tolerance),
    "ex-sep-exp": lambda tex: is_solution(tex, lambda xx, f: 3 * xx**2 * f, 0, 5),
    "check-sep-exp": lambda tex: is_solution(tex, lambda xx, f: (2 * xx + 1) * f, 0, 4),
    "ex-sep-parts": sep_parts,
    "check-sep-value": lambda v, tolerance: check_numeric(
        v, sep_value(), sf=3, tolerance=tolerance),
    "ex-logistic-solve": logistic_rumour,
    "check-logistic-pf": lambda tex: same(tex, 1 / (n * (10 - n))),
    "ex-logistic-time": logistic_time,
    "ex-logistic-fastest": lambda tex: same(tex, logistic_fastest_time(Rational(2, 1000), 500, 50)),
    "check-logistic-value": lambda v, tolerance: check_numeric(
        v, solve_ivp(lambda tt, f: Rational(1, 10) * f * (10 - f), 0, 2, var=t).subs(t, 1), sf=3, tolerance=tolerance),
    "check-logistic-fastest": lambda v, tolerance: check_numeric(
        v, logistic_fastest_time(Rational(4, 10000), 2000, 200), sf=3, tolerance=tolerance),
    "ex-homog-simple": lambda tex: is_solution(tex, lambda xx, f: (xx + 2 * f) / xx, 1, 3),
    "check-homog-general": lambda tex: general_family(tex, lambda xx, f: 1 + f / xx),
    "ex-homog-pf": homog_pf,
    "check-homog-value": lambda v, tolerance: check_numeric(v, homog_value(), sf=3, tolerance=tolerance),
    "ex-if-linear": lambda tex: is_solution(tex, lambda xx, f: xx + f, 0, 1),
    "check-if-factor": lambda tex: _integrating_factor(tex, 3 * x**2),
    "ex-if-divide": lambda tex: is_solution(tex, lambda xx, f: (1 - f * sin(xx)) / cos(xx), 0, 3),
    "check-if-value": lambda v, tolerance: check_numeric(
        v, solve_ivp(lambda xx, f: exp(-xx) - f, 0, 2).subs(x, 1), sf=3, tolerance=tolerance),
    "ex-if-power-x": lambda tex: is_solution(tex, lambda xx, f: (xx**3 - 2 * f) / xx, 1, 1),
    "check-if-reciprocal": lambda tex: _integrating_factor(tex, -1 / x),
    "ex-euler-hand": lambda tex: same(tex, euler(lambda a, b: 2 * a - b, 0, 1, Rational(1, 2), 2)),  # exact: 3/4
    "check-euler-value": lambda v, tolerance: check_numeric(
        v, euler(lambda a, b: a * b, 1, 2, Rational(1, 10), 2), sf=3, tolerance=tolerance),
    "ex-euler-gdc": lambda tex: check_rounded(tex, euler(lambda a, b: sqrt(a + b), 1, 3, Rational(1, 5), 5), sf=3),
    "check-euler-concavity": concavity_word,
}


def _integrating_factor(tex, P):
    """The published factor I must satisfy I' = P I (so d/dx(I y) = I(y' + P y)); constant multiples aside, it is
    e^{int P}. Compare with the exact e^{int P dx}."""
    published = parse_answer(tex)
    truth = exp(integrate(P, x))
    ratio = simplify(published / truth)
    # I = 0 satisfies I' = P I, but multiplying by zero destroys the equation: the factor must be a nonzero multiple.
    if ratio == 0 or ratio.free_symbols or simplify(diff(published, x) - P * published) != 0:
        raise AssertionError(f"{published} is not an integrating factor for P = {P}")


NUMERIC = {
    "check-direct-value": {"sf": 3},
    "check-sep-value": {"sf": 3},
    "check-logistic-value": {"sf": 3},
    "check-logistic-fastest": {"sf": 3},
    "check-homog-value": {"sf": 3},
    "check-if-value": {"sf": 3},
    "check-euler-value": {"sf": 3},
}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)
