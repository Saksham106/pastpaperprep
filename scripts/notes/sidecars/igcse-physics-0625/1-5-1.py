"""Answer checks for IGCSE Physics 0625 lesson 1.5.1 (effects of forces). Not shipped to the browser.

Only ex-spring-results-table needs a sidecar. Its answer states two values, the load at the limit of proportionality and
the spring constant, and no verify kind reads two values with prose between them. The truth is computed here from the
results table printed in the question itself (read from the lesson JSON, so a changed table changes the truth):
  - the limit of proportionality is the largest load whose extension per newton still equals the first row's;
  - k = that load / its extension in metres.
Everything else in the lesson uses its declarative `verify` block.
"""
import json
import os
import re
import sys
from pathlib import Path

from sympy import nsimplify

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import verify_kinds  # noqa: E402

LESSON = Path(os.environ.get("AA_NOTES_LESSONS_DIR") or Path(__file__).resolve().parents[4] / "src/content/notes/igcse-physics-0625/lessons") / "1-5-1.json"
ID = "ex-spring-results-table"


def _question():
    lesson = json.loads(LESSON.read_text())
    for section in lesson["sections"]:
        for block in section["blocks"]:
            if block.get("id") == ID:
                return block["question"]
    raise KeyError(ID)


def _table(question):
    """(loads in N, extensions in cm) from the question's \\begin{array} table: the load row first, then the extension row."""
    body = re.search(r"\\begin\{array\}\{[^}]*\}(.*?)\\end\{array\}", question, re.S).group(1)
    rows = [row.replace(r"\hline", "") for row in body.split(r"\\")]
    cells = [[cell.strip() for cell in row.split("&")] for row in rows]
    loads, extensions = ([nsimplify(value, rational=True) for value in row[1:]] for row in cells)
    assert "load" in cells[0][0] and "extension" in cells[1][0] and "cm" in cells[1][0], cells
    return loads, extensions


def _truths():
    loads, extensions = _table(_question())
    first = extensions[1] / loads[1]
    proportional = [i for i in range(1, len(loads)) if extensions[i] / loads[i] == first]
    # the straight part must run from the origin without a gap
    assert proportional == list(range(1, len(proportional) + 1)), proportional
    limit = proportional[-1]
    return loads[limit], loads[limit] / (extensions[limit] / 100)


def _check(id_, text):
    spans = re.findall(r"\$[^$]+\$", str(text))
    if len(spans) != 2:
        raise AssertionError(f"{text!r} has {len(spans)} maths span(s), 2 expected (the load and k)")
    load, k = _truths()
    verify_kinds.k_exact(spans[0], load, {"unit": "N"})
    verify_kinds.k_exact(spans[1], k, {"unit": "N/m"})
    prose = re.sub(r"\s+", " ", str(text)).lower()
    if "limit of proportionality" not in prose:
        raise AssertionError(f"{text!r} does not say which value is the limit of proportionality")


CHECKS = {ID: _check}


def verify(id_, text, tolerance=None):
    if id_ not in CHECKS:
        raise KeyError(f"no assertion for {id_}")
    CHECKS[id_](id_, text)
