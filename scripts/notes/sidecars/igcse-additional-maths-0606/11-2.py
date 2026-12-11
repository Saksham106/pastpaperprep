"""SymPy assertions for 0606 lesson 11.2 (factorial and arrangement notation). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError). A numeric check gets verify(id, value, tolerance=...)
and must declare its required precision in NUMERIC.

Why a sidecar:
  - ex-factorial-cancel and ex-hand-values have labelled parts, (a) (b) (c). The `list` kind would accept values swapped
    between parts, so each part is read by its label and checked against its own truth.
  - ex-show-hence is a "show that" plus a "hence": part (a) must be the identity the question asks for (same left-hand
    side, and a right-hand side equal to it as a polynomial in n), part (b) the value of n.
  - ex-two-r and check-find-r ask for r with n known. No SymPy solver handles binomial(16, r) = binomial(16, 2r - 2) or
    ff(8, r) = 6720 with r unknown, so the truth is a brute-force search over every whole number r that keeps each lower
    number between 0 and its top number.
"""
import re
import sys
from pathlib import Path

from sympy import Symbol, binomial, expand, expand_func, factorial, ff, simplify, solve

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer, parse_list  # noqa: E402

n = Symbol("n")


def labelled_parts(tex, labels):
    """{label: published TeX} for answers written `(a) $...$ (b) $...$`; each label must appear exactly once."""
    found = {}
    for label in labels:
        matches = re.findall(r"\(" + label + r"\)\s*\$([^$]+)\$", tex)
        if len(matches) != 1:
            raise ValueError(f"part ({label}) must appear exactly once in {tex!r}")
        found[label] = matches[0]
    if len(re.findall(r"\([a-z]\)", tex)) != len(labels):
        raise ValueError(f"unexpected parts in {tex!r}")
    return found


def same_value(tex, truth, label=""):
    published = parse_answer(tex.replace("\\,", ""))
    if simplify(expand(published - truth)) != 0:
        raise AssertionError(f"part {label}: published {published} is not {truth}")


def same_parts(tex, truths):
    parts = labelled_parts(tex, list(truths))
    for label, truth in truths.items():
        same_value(parts[label], truth, label)


# ---------------------------------------------------------------------------------------------------- truths

def ex_factorial_cancel():
    """(a) 12!/9!; (b) (n + 2)!/n!, simplified (combsimp-free: ff(n + 2, 2) is (n + 2)(n + 1))."""
    return {"a": factorial(12) / factorial(9), "b": expand_func(ff(n + 2, 2))}


def ex_hand_values():
    """(a) 9P4 = 9!/5!; (b) 12C3; (c) 5P5 = 5!/0!."""
    return {"a": factorial(9) / factorial(5), "b": binomial(12, 3), "c": factorial(5) / factorial(0)}


def show_hence_lhs():
    """(n+3)P2 - nP2 as a polynomial in n."""
    return expand(expand_func(ff(n + 3, 2) - ff(n, 2)))


def ex_show_hence_n():
    """(b): the n >= 2 with (n+3)P2 - nP2 = 90."""
    roots = [r for r in solve(show_hence_lhs() - 90, n) if r.is_integer and r >= 2]
    if len(roots) != 1:
        raise RuntimeError(f"expected one valid n, got {roots}")
    return roots[0]


def ex_two_r():
    """Every whole r with 0 <= r <= 16 and 0 <= 2r - 2 <= 16 for which 16Cr = 16C(2r-2)."""
    return [r for r in range(0, 17) if 0 <= 2 * r - 2 <= 16 and binomial(16, r) == binomial(16, 2 * r - 2)]


def check_find_r():
    """Every whole r with 0 <= r <= 8 and 8Pr = 6720."""
    found = [r for r in range(0, 9) if ff(8, r) == 6720]
    if len(found) != 1:
        raise RuntimeError(f"expected one r, got {found}")
    return found[0]


# ---------------------------------------------------------------------------------------------------- readers

LHS_TARGET = r"{}^{n+3}\mathrm{P}_2 - {}^n\mathrm{P}_2"


def check_show_hence(tex):
    parts = labelled_parts(tex, ["a", "b"])
    lhs, sep, rhs = parts["a"].rpartition("=")
    if not sep:
        raise AssertionError(f"part (a) {parts['a']!r} is not an equation")
    if re.sub(r"[\s{}]+", "", lhs) != re.sub(r"[\s{}]+", "", LHS_TARGET):
        raise AssertionError(f"part (a) left-hand side {lhs!r} is not the one the question asks about")
    same_value(rhs, show_hence_lhs(), "a")
    same_value(parts["b"], ex_show_hence_n(), "b")


def check_r_list(tex, truths):
    published = parse_list(tex)
    if sorted(published) != sorted(truths) or len(published) != len(truths):
        raise AssertionError(f"published {published} is not {truths}")
    if list(published) != sorted(published):
        raise AssertionError(f"list the values of r in increasing order: {published}")


CHECKS = {
    "ex-factorial-cancel": lambda tex: same_parts(tex, ex_factorial_cancel()),
    "ex-hand-values": lambda tex: same_parts(tex, ex_hand_values()),
    "ex-show-hence": check_show_hence,
    "ex-two-r": lambda tex: check_r_list(tex, ex_two_r()),
    "check-find-r": lambda tex: same_value(tex, check_find_r()),
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    print(ex_factorial_cancel(), ex_hand_values(), show_hence_lhs(), ex_show_hence_n(), ex_two_r(), check_find_r())
    good = {
        "ex-factorial-cancel": "(a) $1320$ (b) $(n + 2)(n + 1)$",
        "ex-hand-values": "(a) $3024$ (b) $220$ (c) $120$",
        "ex-show-hence": "(a) ${}^{n+3}\\mathrm{P}_2 - {}^n\\mathrm{P}_2 = 6n + 6$ (b) $n = 14$",
        "ex-two-r": "$r = 2 \\text{ or } r = 6$",
        "check-find-r": "$r = 5$",
    }
    bad = {
        "ex-factorial-cancel": ["(a) $(n + 2)(n + 1)$ (b) $1320$", "(a) $1320$ (b) $n + 2$"],
        "ex-hand-values": ["(a) $220$ (b) $3024$ (c) $120$", "(a) $3024$ (b) $220$ (c) $0$", "(a) $3024$ (b) $220$"],
        "ex-show-hence": ["(a) ${}^{n+3}\\mathrm{P}_2 - {}^n\\mathrm{P}_2 = 6n + 5$ (b) $n = 14$",
                          "(a) ${}^{n+3}\\mathrm{C}_2 - {}^n\\mathrm{C}_2 = 6n + 6$ (b) $n = 14$",
                          "(a) ${}^{n+3}\\mathrm{P}_2 - {}^n\\mathrm{P}_2 = 6n + 6$ (b) $n = 15$"],
        "ex-two-r": ["$r = 2$", "$r = 6$", "$r = 6 \\text{ or } r = 2$", "$r = 2 \\text{ or } r = 6 \\text{ or } r = 10$"],
        "check-find-r": ["$r = 3$", "$r = 4$"],
    }
    for key, tex in good.items():
        verify(key, tex)
    for key, wrongs in bad.items():
        for wrong in wrongs:
            try:
                verify(key, wrong)
            except (AssertionError, ValueError):
                continue
            raise SystemExit(f"{key} accepted {wrong}")
    print("ok")
