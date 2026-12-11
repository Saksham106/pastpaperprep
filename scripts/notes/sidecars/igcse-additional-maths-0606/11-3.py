"""SymPy assertions for 0606 lesson 11.3 (arrangement and selection problems). Not shipped to the browser.

check-math.py passes verify(id, value) the lesson's own published text: an example's `answer`, a check's correct
option (must pass) and each distractor (must raise AssertionError). A numeric check gets verify(id, value, tolerance=...)
and must declare its required precision in NUMERIC.

Why a sidecar:
  - ex-raffle-digits, ex-playlist and ex-choir have labelled parts, (a) and (b). The `list` kind would accept the values
    swapped between parts, so each part is read by its label and checked on its own. Their truths are brute-force
    enumerations of every arrangement or selection (itertools), independent of the lesson's counting method.
  - ex-chess-pairs is a "show that" plus a "hence": part (a) must be the given equation, and that equation must follow
    from the counts (mixed pairs = same-gender pairs); part (b) is the root the context allows (more boys than girls).
Every other block uses a declarative verify kind.
"""
import re
import sys
from itertools import combinations, permutations
from pathlib import Path

from sympy import Integer, Symbol, binomial, expand, expand_func, simplify, solve

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from mathparse import parse_answer  # noqa: E402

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

def ex_raffle_digits():
    """4-digit numbers from 0, 2, 3, 5, 8, 9, no digit twice, no leading 0: (a) below 6000, (b) below 6000 and even."""
    numbers = [int("".join(map(str, p))) for p in permutations([0, 2, 3, 5, 8, 9], 4) if p[0] != 0]
    below = [x for x in numbers if x < 6000]
    return {"a": Integer(len(below)), "b": Integer(len([x for x in below if x % 2 == 0]))}


def ex_playlist():
    """8 different songs, 3 of them jazz: (a) the jazz songs played consecutively, (b) no two jazz songs adjacent."""
    together = apart = 0
    for order in permutations(range(8)):
        places = sorted(i for i, song in enumerate(order) if song >= 5)
        if places[2] - places[0] == 2:
            together += 1
        if places[1] - places[0] > 1 and places[2] - places[1] > 1:
            apart += 1
    return {"a": Integer(together), "b": Integer(apart)}


def ex_choir():
    """5 of 12 singers; Sam = 0, Tia = 1: (a) Sam in and Tia out, (b) not both of them."""
    groups = list(combinations(range(12), 5))
    return {
        "a": Integer(len([g for g in groups if 0 in g and 1 not in g])),
        "b": Integer(len([g for g in groups if not (0 in g and 1 in g)])),
    }


def chess_equation():
    """n boys, 6 girls: mixed pairs n * 6 equal same-gender pairs nC2 + 6C2; doubled and rearranged to 0."""
    return expand(2 * (expand_func(binomial(n, 2)) + binomial(6, 2)) - 2 * n * 6)


def chess_n():
    """The root of the equation with more boys than girls (n > 6)."""
    roots = [r for r in solve(chess_equation(), n) if r.is_integer and r > 6]
    if len(roots) != 1:
        raise RuntimeError(f"expected one valid n, got {roots}")
    return roots[0]


# ---------------------------------------------------------------------------------------------------- readers

TARGET = n**2 - 13 * n + 30


def check_chess(tex):
    parts = labelled_parts(tex, ["a", "b"])
    lhs, sep, rhs = parts["a"].partition("=")
    if not sep or "=" in rhs:
        raise AssertionError(f"part (a) {parts['a']!r} is not one equation")
    published = expand(parse_answer(lhs) - parse_answer(rhs))
    if expand(published - TARGET) != 0:
        raise AssertionError(f"part (a) {published} = 0 is not the equation the question asks for")
    if expand(chess_equation() - TARGET) != 0:
        raise RuntimeError("the counts do not give the target equation")
    same_value(parts["b"], chess_n(), "b")


CHECKS = {
    "ex-raffle-digits": lambda tex: same_parts(tex, ex_raffle_digits()),
    "ex-playlist": lambda tex: same_parts(tex, ex_playlist()),
    "ex-choir": lambda tex: same_parts(tex, ex_choir()),
    "ex-chess-pairs": check_chess,
}

NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value) if tolerance is None else CHECKS[id](value, tolerance)


if __name__ == "__main__":
    print(ex_raffle_digits(), ex_playlist(), ex_choir(), chess_equation(), chess_n())
    good = {
        "ex-raffle-digits": "(a) $180$ (b) $96$",
        "ex-playlist": "(a) $4320$ (b) $14\\,400$",
        "ex-choir": "(a) $210$ (b) $672$",
        "ex-chess-pairs": "(a) $n^2 - 13n + 30 = 0$ (b) $n = 10$",
    }
    bad = {
        "ex-raffle-digits": ["(a) $96$ (b) $180$", "(a) $180$ (b) $108$", "(a) $180$"],
        "ex-playlist": ["(a) $14\\,400$ (b) $4320$", "(a) $720$ (b) $14\\,400$", "(a) $4320$ (b) $36\\,000$"],
        "ex-choir": ["(a) $672$ (b) $210$", "(a) $330$ (b) $672$", "(a) $210$ (b) $120$"],
        "ex-chess-pairs": ["(a) $n^2 - 13n + 30 = 0$ (b) $n = 3$", "(a) $n^2 - 11n + 30 = 0$ (b) $n = 10$",
                           "(a) $n^2 - 13n + 30 = 0$ (b) $n = 3 \\text{ or } n = 10$"],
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
