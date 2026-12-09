"""SymPy assertions for 0580 lesson 7.1 (transformations). Not shipped to the browser.

Only the "Describe fully the single transformation" answers need a sidecar: no verify kind reads a description such as
"Enlargement, scale factor 1/2, centre (3, 1)". `describe` reads the published description, insists on every detail
the mark scheme needs (the name; a vector; a mirror line; an angle, a direction unless it is a half turn, and a centre; a
scale factor and a centre), applies the described transformation to the object's corners from the question, and checks
that it lands on the image's corners. So the truth is the question's own data, not a copied answer. A missing detail,
a second transformation or a wrong centre, angle, direction, line, vector or scale factor raises AssertionError.
Everything else in the lesson uses its declarative `verify` block.
"""
import re

from sympy import Rational, S

NAMES = ("translation", "reflection", "rotation", "enlargement")
NUMBER = r"-?\d+(?:\.\d+)?(?:/\d+)?"


def _clean(text):
    text = text.replace("$", " ").replace("−", "-").replace("–", "-")
    text = re.sub(r"\^\s*\{?\s*\\circ\s*\}?|°", " deg ", text)
    text = re.sub(r"\\[td]?frac\s*\{\s*(-?\d+)\s*\}\s*\{\s*(\d+)\s*\}", r"\1/\2", text)
    text = re.sub(r"-\s*(\d+/\d+)", r"-\1", text)
    text = re.sub(r"\\text\s*\{([^{}]*)\}", r"\1", text)
    text = re.sub(r"\\[,;!]|\\quad", " ", text)
    return re.sub(r"\s+", " ", text).strip().lower()


def _num(text):
    return S(Rational(text)) if "/" in text else S(text)


def _point(text, after):
    match = re.search(after + r"\s*(?:=\s*)?\(\s*(" + NUMBER + r")\s*,\s*(" + NUMBER + r")\s*\)", text)
    if match:
        return _num(match.group(1)), _num(match.group(2))
    if re.search(after + r"\s*(?:=\s*)?(?:the\s+)?origin", text):
        return S(0), S(0)
    return None


def _mapping(description):
    """(name, function point -> point) for a published description; AssertionError if a detail is missing."""
    text = _clean(description)
    named = [name for name in NAMES if re.search(rf"\b{name}\b", text)]
    if len(named) != 1:
        raise AssertionError(f"{description!r} names {len(named)} transformations; one is needed")
    name = named[0]
    if name == "translation":
        match = re.search(r"\\begin\{pmatrix\}\s*(" + NUMBER + r")\s*\\\\\s*(" + NUMBER + r")\s*\\end\{pmatrix\}", text)
        if not match:
            raise AssertionError(f"{description!r} gives no column vector")
        a, b = _num(match.group(1)), _num(match.group(2))
        return name, lambda p: (p[0] + a, p[1] + b)
    if name == "reflection":
        if re.search(r"\by\s*=\s*x\b", text):
            return name, lambda p: (p[1], p[0])
        if re.search(r"\by\s*=\s*-\s*x\b", text):
            return name, lambda p: (-p[1], -p[0])
        match = re.search(r"\b([xy])\s*=\s*(" + NUMBER + r")(?![\d/.]|\s*x)", text)
        if match:
            axis, k = match.group(1), _num(match.group(2))
        elif re.search(r"\bx-axis\b", text):
            axis, k = "y", S(0)
        elif re.search(r"\by-axis\b", text):
            axis, k = "x", S(0)
        else:
            raise AssertionError(f"{description!r} gives no mirror line")
        return name, (lambda p: (2 * k - p[0], p[1])) if axis == "x" else (lambda p: (p[0], 2 * k - p[1]))
    centre = _point(text, r"centre")
    if centre is None:
        raise AssertionError(f"{description!r} gives no centre")
    cx, cy = centre
    if name == "enlargement":
        match = re.search(r"scale factor\s*(?:=\s*)?(" + NUMBER + r")", text)
        if not match:
            raise AssertionError(f"{description!r} gives no scale factor")
        k = _num(match.group(1))
        return name, lambda p: (cx + k * (p[0] - cx), cy + k * (p[1] - cy))
    match = re.search(r"(\d+)\s*deg", text)
    if not match:
        raise AssertionError(f"{description!r} gives no angle")
    angle = int(match.group(1)) % 360
    clockwise = re.search(r"\bclockwise\b", text) and not re.search(r"anticlockwise", text)
    anticlockwise = re.search(r"anticlockwise", text)
    if angle in (90, 270):
        if not (clockwise or anticlockwise):
            raise AssertionError(f"{description!r} gives no direction for a quarter turn")
        if clockwise:
            angle = 360 - angle  # measure anticlockwise
    elif angle != 180:
        raise ValueError(f"cannot read the angle in {description!r}")
    turn = {90: lambda a, b: (-b, a), 180: lambda a, b: (-a, -b), 270: lambda a, b: (b, -a)}[angle]
    return name, lambda p: tuple(c + d for c, d in zip((cx, cy), turn(p[0] - cx, p[1] - cy)))


def describe(description, name, obj, image, ordered=True):
    """The published description must be `name` and map the object's corners onto the image's (in order if `ordered`)."""
    got, move = _mapping(description)
    if got != name:
        raise AssertionError(f"{description!r} is a {got}, not a {name}")
    moved = [tuple(S(c) for c in move(tuple(S(c) for c in p))) for p in obj]
    want = [tuple(S(c) for c in p) for p in image]
    if (moved != want) if ordered else (sorted(moved, key=str) != sorted(want, key=str)):
        raise AssertionError(f"{description!r} maps {obj} onto {moved}, not {want}")


def _reflect_y_axis(p):
    return (-p[0], p[1])


def _reflect_x_axis(p):
    return (p[0], -p[1])


_T = [(2, 1), (5, 1), (2, 3)]
CHECKS = {
    "ex-describe-translation": lambda tex: describe(tex, "translation", [(2, -3)], [(-4, 1)]),
    "ex-find-mirror": lambda tex: describe(tex, "reflection", [(-4, 5), (-1, 5), (-1, 7)], [(-4, -1), (-1, -1), (-1, -3)]),
    "ex-describe-quarter-turn": lambda tex: describe(tex, "rotation", [(3, 2), (3, 5), (5, 2)], [(3, 2), (6, 2), (3, 0)]),
    "check-describe-vertex-turn": lambda tex: describe(tex, "rotation", [(-1, 2), (2, 2), (2, 4)], [(-3, 5), (-1, 5), (-1, 2)], ordered=False),
    "ex-describe-enlargement": lambda tex: describe(
        tex, "enlargement", [(-5, 7), (3, 7), (3, 3), (-5, 3)], [(-1, 4), (3, 4), (3, 2), (-1, 2)]),
    "ex-recognise-half-turn": lambda tex: describe(tex, "rotation", [(1, 2), (4, 2), (4, 4)], [(7, 4), (4, 4), (4, 2)]),
    "ex-combined": lambda tex: describe(tex, "rotation", _T, [_reflect_x_axis(_reflect_y_axis(p)) for p in _T]),
}
NUMERIC = {}


def verify(id, value, tolerance=None):
    if id not in CHECKS:
        raise KeyError(f"no assertion for {id}")
    CHECKS[id](value)
