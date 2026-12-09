"""SymPy assertions for 0580 lesson 1.16 (money). Not shipped to the browser.

Only the "which city is cheaper, and by how much" answers need a sidecar: the `money` kind reads the amount but not the
city, so it would accept the right difference with the wrong city. `cheaper_by` reads the published right-hand side as
`<city>, by $<amount>`, works out both prices in dollars from the question's own numbers, and checks the city with the
lower price and the difference to the cent. A readable answer with the wrong city or amount raises AssertionError; text
that cannot be read raises ValueError. Everything else in the lesson uses its declarative `verify` block.
"""
import re

from sympy import Rational

CENT = Rational(1, 100)


def _plain(tex):
    text = str(tex).replace("$", " ")
    text = re.sub(r"\\(?:text|mathrm|textrm)\s*\{([^{}]*)\}", r" \1 ", text)
    text = text.replace("\\", " ").replace("{", " ").replace("}", " ")
    text = re.sub(r"\s+", " ", text).strip()
    return text.split("=")[-1].strip()


def cheaper_by(tex, prices):
    """`prices` maps each city to its price in dollars. The answer names the cheaper city and the difference."""
    rhs = _plain(tex)
    match = re.fullmatch(r"([A-Za-z ]+?)\s*,\s*by\s+(\d+(?:,\d{3})*(?:\.\d{2})?)", rhs)
    if not match:
        raise ValueError(f"no '<city>, by $<amount>' in {tex!r} (read {rhs!r})")
    city = match.group(1).strip().lower()
    if city not in prices:
        raise ValueError(f"{city!r} is not one of {sorted(prices)}")
    amount = Rational(match.group(2).replace(",", ""))
    cheaper = min(prices, key=prices.get)
    if city != cheaper:
        raise AssertionError(f"{tex!r}: the cheaper city is {cheaper}")
    (low, high) = sorted(prices.values())
    difference = (high - low) / CENT
    if amount != Rational(round(difference), 100):
        raise AssertionError(f"{tex!r}: the difference is {float(high - low):.4f} dollars")


CHECKS = {
    # 64 pounds in London at 1 pound = $1.27, against $83.50 in New York.
    "ex-compare-trainers": lambda tex: cheaper_by(tex, {"london": 64 * Rational(127, 100), "new york": Rational(8350, 100)}),
    # 420 euros in Paris at $1 = 0.92 euros, against $445 in Chicago.
    "check-compare-phone": lambda tex: cheaper_by(tex, {"paris": 420 / Rational(92, 100), "chicago": Rational(445)}),
}
NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)
