"""Cambridge IGCSE Computer Science 0478 pseudocode, run for verify kind `output` (cs_run.py) and for trace tables.

The language is the one the 0478 syllabus (2026-2028, section 4 "Pseudocode") says exam papers use, and nothing more:
  DECLARE <id> : INTEGER | REAL | CHAR | STRING | BOOLEAN        DECLARE <id> : ARRAY[<l>:<u>(, <l2>:<u2>)] OF <type>
  CONSTANT <id> <- <literal>        <target> <- <expression>       (the arrow may be written as the character or as <-)
  INPUT <target>                    OUTPUT <value>, <value>, ...    (the values are printed one after another, then a new line)
  IF <condition> (THEN on the same line or the next) ... ELSE ... ENDIF
  CASE OF <identifier> / <literal> : <statement> / <literal> TO <literal> : ... / OTHERWISE (:) <statement> / ENDCASE
      (a case's statements may also follow on the next lines, until the next case or ENDCASE)
  FOR <id> <- <a> TO <b> (STEP <s>) ... NEXT (<id>)    WHILE <condition> (DO) ... ENDWHILE    REPEAT ... UNTIL <condition>
  PROCEDURE <name>(<p> : <type>, ...) ... ENDPROCEDURE              CALL <name>(<arguments>)
  FUNCTION <name>(<p> : <type>, ...) RETURNS <type> ... RETURN <value> ... ENDFUNCTION
  OPENFILE <file> FOR READ | WRITE      READFILE <file>, <variable>      WRITEFILE <file>, <value>      CLOSEFILE <file>
  operators + - * / ^  MOD DIV (infix or MOD(a, b), DIV(a, b))  = <> < <= > >=  AND OR NOT; & joins strings (accepted, but not in the 0478 list)
  library routines LENGTH LCASE UCASE SUBSTRING(<s>, <start>, <length>) (start 1 = first character) ROUND(<x>, <places>) RANDOM()
  comments // to the end of the line; strings in double quotes, characters in single quotes; TRUE / FALSE.

Keywords are upper case. Identifiers are case-insensitive (Total and TOTAL are one variable), as the syllabus says.
Indentation is not significant here (the exam's layout is for readers). Procedures and functions must be defined before
the main program calls them. A variable read before it is given a value, an array index out of bounds, a missing
INPUT value and an unknown routine all stop the run with an error naming the pseudocode line, so the gate fails.

Values: INPUT converts to the variable's declared type (an undeclared one reads as an INTEGER, then a REAL, else a
STRING). OUTPUT prints TRUE/FALSE for Booleans and a REAL as Python prints a float (7.5, 8.0). `/` always gives a REAL;
DIV and MOD work on whole numbers (DIV(7, 2) = 3, MOD(7, 2) = 1); DIV discards the fractional part, so it rounds
towards zero (DIV(-7, 3) = -2, MOD(-7, 3) = -1), unlike Python's // and %. ROUND rounds halves up (ROUND(2.5, 0) = 3) and
gives a whole number when places is 0. RANDOM() is seeded, so a run is repeatable; never ask what it prints.

Usage
  python3 -I pseudocode.py <file.txt> [--input "5\\n3\\n-1"]          run a pseudocode file, print its output
  python3 -I pseudocode.py <file.txt> --trace [--input ...]           print the run as a trace table (variables, OUTPUT)
  python3 -I pseudocode.py <file.txt> --katex [--input ...]           the same table as the KaTeX array a lesson shows
  python3 -I pseudocode.py --lesson <lesson.json> <code id> [--trace] [--input ...] [--setup "..."] [--extra "..."]
  python3 -I pseudocode.py --python <file.txt>                         show the Python the file is translated to
  python3 -I pseudocode.py --selftest

API: run(code, setup="", extra="", stdin="") -> printed text (raises ValueError on any error);
     trace(code, setup="", extra="", stdin="") -> list of rows, each a dict {column: value} (OUTPUT column "OUTPUT").
"""
import ast
import json
import os
import re
import subprocess
import sys
import tempfile

TIMEOUT = 10
TYPES = {"INTEGER", "REAL", "CHAR", "STRING", "BOOLEAN"}
BUILTINS = {"LENGTH", "LCASE", "UCASE", "SUBSTRING", "ROUND", "RANDOM", "MOD", "DIV"}
KEYWORDS = {"DECLARE", "CONSTANT", "INPUT", "OUTPUT", "IF", "THEN", "ELSE", "ENDIF", "CASE", "OF", "OTHERWISE", "ENDCASE",
            "FOR", "TO", "STEP", "NEXT", "WHILE", "DO", "ENDWHILE", "REPEAT", "UNTIL", "PROCEDURE", "ENDPROCEDURE", "CALL",
            "FUNCTION", "RETURNS", "RETURN", "ENDFUNCTION", "OPENFILE", "READFILE", "WRITEFILE", "CLOSEFILE", "READ", "WRITE",
            "AND", "OR", "NOT", "TRUE", "FALSE", "ARRAY"} | TYPES
IDENT = r"[A-Za-z][A-Za-z0-9]*"


class PseudoError(ValueError):
    pass


# ------------------------------------------------------------------------------------------------ runtime (in the program)

RUNTIME = r'''
import sys, random
from decimal import Decimal, ROUND_HALF_UP
random.seed(478)
_LINE = [0]
_TRACE = []
_TRACING = __TRACING__


class _Array:
    def __init__(self, bounds, kind):
        self.bounds, self.kind, self.cells = bounds, kind, {}

    def _key(self, key):
        key = key if isinstance(key, tuple) else (key,)
        if len(key) != len(self.bounds):
            raise _Err(f"this array has {len(self.bounds)} dimension(s), not {len(key)}")
        for value, (low, high) in zip(key, self.bounds):
            if not isinstance(value, int) or isinstance(value, bool):
                raise _Err(f"an array index must be an INTEGER, got {_show(value)}")
            if not low <= value <= high:
                raise _Err(f"index {value} is outside the array bounds {low}:{high}")
        return key

    def __getitem__(self, key):
        key = self._key(key)
        if key not in self.cells:
            raise _Err("an array element is used before it is given a value")
        return self.cells[key]

    def __setitem__(self, key, value):
        self.cells[self._key(key)] = value


class _Err(Exception):
    pass


def _show(value):
    if value is None:
        raise _Err("a variable is used before it is given a value")
    if isinstance(value, _Array):
        raise _Err("OUTPUT needs single values, not a whole array")
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    return str(value)


def _need(value):
    if value is None:
        raise _Err("a variable is used before it is given a value")
    return value


def _output(*values):
    text = "".join(_show(value) for value in values)
    print(text)
    if _TRACING:
        _TRACE.append(("OUTPUT", text, _LINE[0]))


def _convert(text, kind):
    text = text.rstrip("\r\n")
    try:
        if kind == "INTEGER":
            return int(text)
        if kind == "REAL":
            return float(text)
        if kind == "BOOLEAN":
            if text.upper() not in ("TRUE", "FALSE"):
                raise ValueError
            return text.upper() == "TRUE"
        if kind == "CHAR":
            if len(text) != 1:
                raise ValueError
            return text
        if kind == "STRING":
            return text
    except ValueError:
        raise _Err(f"the input {text!r} is not a valid {kind}")
    for cast in (int, float):
        try:
            return cast(text)
        except ValueError:
            pass
    return text


def _input(kind):
    line = sys.stdin.readline()
    if line == "":
        raise _Err("INPUT ran out of data: give more values in the question's input")
    return _convert(line, kind)


def _note(name, value):
    if _TRACING:
        _TRACE.append((name, value, _LINE[0]))
    return value


def _label(name, *index):
    """A trace column for one array element, with the index's value: Marks[3], Grid[2, 1]."""
    return f"{name}[{', '.join(str(i) for i in index)}]"


def _pass(loop_variable=None, value=None):
    """Trace mode: a loop pass starts (a new trace-table row); a FOR pass also records its loop variable."""
    if _TRACING:
        _TRACE.append(("@PASS", loop_variable, _LINE[0]))
        if loop_variable is not None:
            _TRACE.append((loop_variable, value, _LINE[0]))


def _range(first, last, step=1):
    for value in (first, last, step):
        if not isinstance(value, int) or isinstance(value, bool):
            raise _Err("FOR loop values must be INTEGERs")
    if step == 0:
        raise _Err("STEP 0 never ends")
    value = first
    while (value <= last) if step > 0 else (value >= last):
        yield value
        value += step


def _LENGTH(text):
    if not isinstance(_need(text), str):
        raise _Err("LENGTH needs a STRING")
    return len(text)


def _UCASE(text):
    return _need(text).upper()


def _LCASE(text):
    return _need(text).lower()


def _SUBSTRING(text, start, length):
    _need(text)
    if not isinstance(start, int) or not isinstance(length, int) or start < 1 or length < 0:
        raise _Err("SUBSTRING needs a start of 1 or more and a length of 0 or more (whole numbers)")
    if start - 1 + length > len(text):
        raise _Err(f"SUBSTRING runs past the end of {text!r}")
    return text[start - 1:start - 1 + length]


def _ROUND(value, places):
    result = Decimal(str(_need(value))).quantize(Decimal(1).scaleb(-places), rounding=ROUND_HALF_UP)
    return int(result) if places == 0 else float(result)


def _RANDOM():
    return random.random()


def _DIV(a, b):
    """The quotient with the fractional part discarded (towards zero): DIV(-7, 3) = -2, not Python's -3."""
    a, b = _need(a), _need(b)
    quotient = abs(a) // abs(b)
    return quotient if (a < 0) == (b < 0) else -quotient


def _MOD(a, b):
    """The remainder that goes with DIV: a = b * DIV(a, b) + MOD(a, b), so MOD(-7, 3) = -1."""
    a, b = _need(a), _need(b)
    return a - b * _DIV(a, b)


_FILES = {}


def _openfile(name, mode):
    if name in _FILES:
        raise _Err(f"{name} is already open")
    if mode == "READ":
        try:
            _FILES[name] = ("READ", open(name, encoding="utf8"))
        except FileNotFoundError:
            raise _Err(f"the file {name} does not exist")
    else:
        _FILES[name] = ("WRITE", open(name, "w", encoding="utf8"))


def _readfile(name, kind):
    mode, handle = _FILES.get(name, (None, None))
    if mode != "READ":
        raise _Err(f"{name} is not open for READ")
    line = handle.readline()
    if line == "":
        raise _Err(f"READFILE read past the end of {name}")
    return _convert(line, kind)


def _writefile(name, value):
    mode, handle = _FILES.get(name, (None, None))
    if mode != "WRITE":
        raise _Err(f"{name} is not open for WRITE")
    handle.write(_show(value) + "\n")


def _closefile(name):
    if name not in _FILES:
        raise _Err(f"{name} is not open")
    _FILES.pop(name)[1].close()


try:
__BODY__
except _Err as error:
    sys.stderr.write(f"pseudocode line {_LINE[0]}: {error}\n")
    sys.exit(3)
except RecursionError:
    sys.stderr.write(f"pseudocode line {_LINE[0]}: too much recursion\n")
    sys.exit(3)
except (TypeError, ValueError, ZeroDivisionError, UnboundLocalError, NameError) as error:
    sys.stderr.write(f"pseudocode line {_LINE[0]}: {type(error).__name__}: {error}\n")
    sys.exit(3)
finally:
    if _TRACING:
        import json as _json
        sys.stderr.write("\n@@TRACE@@" + _json.dumps([[n, v if not isinstance(v, bool) else ("TRUE" if v else "FALSE"), l] for n, v, l in _TRACE]) + "\n")
'''


# ------------------------------------------------------------------------------------------------ translation

def _normalise(text):
    swaps = {"←": " <- ", "“": '"', "”": '"', "ꞌ": "'", "‘": "'", "’": "'", "–": "-", "−": "-",
             "≤": "<=", "≥": ">=", "≠": "<>"}
    for old, new in swaps.items():
        text = text.replace(old, new)
    return text


TOKEN = re.compile(r'\s*(?:(?P<str>"[^"]*")|(?P<chr>\'[^\']*\')|(?P<num>\d+(?:\.\d+)?)|(?P<id>[A-Za-z][A-Za-z0-9_]*)|(?P<op><-|<=|>=|<>|[-+*/^&=<>(),\[\]:]))')


def tokenize(text, line):
    tokens, i = [], 0
    text = text.rstrip()
    while i < len(text):
        match = TOKEN.match(text, i)
        if not match or match.end() == i:
            raise PseudoError(f"line {line}: can't read {text[i:].strip()[:20]!r}")
        kind = match.lastgroup
        tokens.append((kind, match.group(kind)))
        i = match.end()
        while i < len(text) and text[i].isspace():
            i += 1
    return tokens


def _strip_comment(text):
    out, quote = [], None
    i = 0
    while i < len(text):
        ch = text[i]
        if quote:
            out.append(ch)
            if ch == quote:
                quote = None
        elif ch in "\"'":
            quote = ch
            out.append(ch)
        elif text.startswith("//", i):
            break
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def _name(identifier):
    if "_" in identifier:
        raise PseudoError(f"identifier {identifier!r}: Cambridge identifiers use letters and digits only (no underscores)")
    return "v_" + identifier.lower()


def expression(tokens, line):
    """Python for a pseudocode expression (a list of tokens)."""
    out = []
    prev = None  # "value" after an operand, else None
    for index, (kind, text) in enumerate(tokens):
        nxt = tokens[index + 1] if index + 1 < len(tokens) else (None, None)
        if kind == "str":
            out.append(repr(text[1:-1]))
            prev = "value"
        elif kind == "chr":
            if len(text) != 3:
                raise PseudoError(f"line {line}: a CHAR literal holds one character; use double quotes for a STRING ({text})")
            out.append(repr(text[1:-1]))
            prev = "value"
        elif kind == "num":
            out.append(text)
            prev = "value"
        elif kind == "id":
            if text in ("AND", "OR", "NOT"):
                out.append(f" {text.lower()} ")
                prev = None
            elif text in ("MOD", "DIV") and prev == "value":
                out.append(" % " if text == "MOD" else " // ")
                prev = None
            elif text in ("TRUE", "FALSE"):
                out.append("True" if text == "TRUE" else "False")
                prev = "value"
            elif text in BUILTINS and nxt[1] == "(":
                out.append("_" + text)
                prev = None
            elif text in KEYWORDS:
                raise PseudoError(f"line {line}: unexpected keyword {text} in an expression")
            elif text.upper() in BUILTINS and nxt[1] == "(":
                raise PseudoError(f"line {line}: library routines are written in capitals ({text.upper()})")
            else:
                out.append(_name(text))
                prev = "value"
        else:
            mapped = {"=": " == ", "<>": " != ", "^": " ** ", "&": " + ", "<-": None, ":": None}.get(text, text)
            if mapped is None:
                raise PseudoError(f"line {line}: unexpected {text!r} in an expression")
            out.append(mapped if mapped != text else (f" {text} " if text in "+-*/<>" or text in ("<=", ">=") else text))
            prev = "value" if text in (")", "]") else None
    python = "".join(out).strip()
    if not python:
        raise PseudoError(f"line {line}: missing expression")
    try:
        tree = ast.parse(python, mode="eval")
    except SyntaxError:
        raise PseudoError(f"line {line}: can't read the expression {' '.join(t for _, t in tokens)!r}")
    if " // " in python or " % " in python:
        # Infix DIV and MOD keep Python's precedence for * and /, but run Cambridge's truncating routines.
        python = ast.unparse(_InfixDivMod().visit(tree))
    return python


class _InfixDivMod(ast.NodeTransformer):
    def visit_BinOp(self, node):
        self.generic_visit(node)
        routine = {ast.FloorDiv: "_DIV", ast.Mod: "_MOD"}.get(type(node.op))
        if routine is None:
            return node
        return ast.Call(func=ast.Name(id=routine, ctx=ast.Load()), args=[node.left, node.right], keywords=[])


def _split_top(tokens, separator):
    parts, depth, current = [], 0, []
    for token in tokens:
        if token[1] in ("(", "["):
            depth += 1
        elif token[1] in (")", "]"):
            depth -= 1
        if depth == 0 and token[0] == "op" and token[1] == separator:
            parts.append(current)
            current = []
        else:
            current.append(token)
    parts.append(current)
    return parts


def _find(tokens, word):
    depth = 0
    for i, (kind, text) in enumerate(tokens):
        if text in ("(", "["):
            depth += 1
        elif text in (")", "]"):
            depth -= 1
        elif depth == 0 and kind == "id" and text == word:
            return i
    return -1


def _literal(part):
    """A literal: a number (optionally negative), a string, a character, TRUE or FALSE."""
    return (len(part) == 1 and (part[0][0] in ("num", "str", "chr") or part[0][1] in ("TRUE", "FALSE"))) or (len(part) == 2 and part[0][1] == "-" and part[1][0] == "num")


STRUCTURAL = {"THEN", "ELSE", "ENDIF", "ENDCASE", "NEXT", "ENDWHILE", "ENDPROCEDURE", "ENDFUNCTION", "PROCEDURE", "FUNCTION", "REPEAT"}


class Translator:
    def __init__(self, tracing=False):
        self.out = []          # (indent, python, source line)
        self.stack = []        # open blocks: dicts with "kind"
        self.types = [{}]      # declared types: global scope, then the current routine's
        self.globals_seen = set()
        self.routines = []     # (index of the def line in out, assigned names, local names)
        self.tracing = tracing
        self.case_count = 0

    # -- helpers
    def emit(self, python, line, indent=None):
        self.out.append((len(self.stack) if indent is None else indent, python, line))

    def in_routine(self):
        return any(block["kind"] in ("PROCEDURE", "FUNCTION") for block in self.stack)

    def kind_of(self, name):
        key = name.lower()
        for scope in reversed(self.types):
            if key in scope:
                return scope[key]
        return None

    def note_assign(self, name):
        if self.in_routine():
            self.routines[-1][1].add(name.lower())
        else:
            self.globals_seen.add(name.lower())

    def target(self, tokens, line):
        """(python target, element type or None, trace label) for an assignable target: Name or Name[i(, j)]."""
        if not tokens or tokens[0][0] != "id" or tokens[0][1] in KEYWORDS:
            raise PseudoError(f"line {line}: expected a variable name")
        name = tokens[0][1]
        declared = self.kind_of(name)
        if len(tokens) == 1:
            if isinstance(declared, tuple):
                raise PseudoError(f"line {line}: assign to one element of the array {name}, not the whole array")
            self.note_assign(name)
            return _name(name), declared, repr(name)
        if tokens[1][1] != "[" or tokens[-1][1] != "]":
            raise PseudoError(f"line {line}: can't assign to {' '.join(t for _, t in tokens)!r}")
        index = expression(tokens[2:-1], line)
        element = declared[1] if isinstance(declared, tuple) else None
        return f"{_name(name)}[{index}]", element, (_name(name), name, index)

    def assign(self, target_python, value_python, label, line):
        if self.tracing and isinstance(label, tuple):
            # An array element: work out the value, then the index once (as the plain run does), so an index with a
            # side effect (a function call) runs once and the trace labels the element that was really assigned.
            python_name, name, index = label
            self.emit(f"_value = {value_python}", line)
            self.emit(f"_index = ({index})", line)
            self.emit(f"{python_name}[_index] = _note(_label({name!r}, *(_index if isinstance(_index, tuple) else (_index,))), _value)", line)
        elif self.tracing:
            self.emit(f"{target_python} = _note({label}, {value_python})", line)
        else:
            self.emit(f"{target_python} = {value_python}", line)

    def close(self, kind, line):
        if not self.stack or self.stack[-1]["kind"] != kind:
            opened = self.stack[-1]["kind"] if self.stack else "nothing"
            raise PseudoError(f"line {line}: END of {kind} found while {opened} is open")
        block = self.stack.pop()
        if block.get("empty_at") == len(self.out):
            self.emit("pass", line, indent=len(self.stack) + 1)
        return block

    def open(self, kind, python, line, **extra):
        self.emit(python, line)
        self.stack.append({"kind": kind, "empty_at": len(self.out), **extra})

    # -- statements
    def statement(self, tokens, line):
        kind, word = tokens[0]
        rest = tokens[1:]
        top = self.stack[-1] if self.stack else None
        if top and top["kind"] == "CASE" and word not in ("ENDCASE",):
            if self.case_label(tokens, line):
                return
            if not top.get("branch"):
                raise PseudoError(f"line {line}: a CASE needs a case value (value : statement) before any statement")
        if word not in STRUCTURAL:
            self.emit(f"_LINE[0] = {line}", line)
        if word == "DECLARE":
            colon = next((i for i, t in enumerate(rest) if t[1] == ":"), -1)
            if colon < 1:
                raise PseudoError(f"line {line}: DECLARE <identifier> : <data type>")
            names = [part[0][1] for part in _split_top(rest[:colon], ",") if len(part) == 1]
            spec = rest[colon + 1:]
            if spec and spec[0][1] == "ARRAY":
                if len(spec) < 5 or spec[1][1] != "[" or "OF" not in [t for _, t in spec] or spec[-1][1] not in TYPES:
                    raise PseudoError(f"line {line}: DECLARE <identifier> : ARRAY[<l>:<u>] OF <data type>")
                close = max(i for i, t in enumerate(spec) if t[1] == "]")
                bounds = []
                for dim in _split_top(spec[2:close], ","):
                    lo_hi = _split_top(dim, ":")
                    if len(lo_hi) != 2:
                        raise PseudoError(f"line {line}: array bounds are written <lower>:<upper>")
                    bounds.append(f"({expression(lo_hi[0], line)}, {expression(lo_hi[1], line)})")
                for name in names:
                    self.types[-1][name.lower()] = ("ARRAY", spec[-1][1])
                    if self.in_routine():
                        self.routines[-1][2].add(name.lower())
                    else:
                        self.globals_seen.add(name.lower())
                    self.emit(f"{_name(name)} = _Array([{', '.join(bounds)}], {spec[-1][1]!r})", line)
                return
            if len(spec) != 1 or spec[0][1] not in TYPES:
                raise PseudoError(f"line {line}: unknown data type {' '.join(t for _, t in spec)!r} (INTEGER, REAL, CHAR, STRING, BOOLEAN)")
            for name in names:
                self.types[-1][name.lower()] = spec[0][1]
                if self.in_routine():
                    self.routines[-1][2].add(name.lower())
                else:
                    self.globals_seen.add(name.lower())
                self.emit(f"{_name(name)} = None", line)
            return
        if word == "CONSTANT":
            arrow = next((i for i, t in enumerate(rest) if t[1] in ("<-", "=")), -1)
            if arrow != 1 or len(rest) < 3:
                raise PseudoError(f"line {line}: CONSTANT <identifier> <- <value>")
            value = rest[2:]
            if not _literal(value):
                raise PseudoError(f"line {line}: a CONSTANT's value must be a literal")
            self.note_assign(rest[0][1])
            self.emit(f"{_name(rest[0][1])} = {expression(value, line)}", line)
            return
        if word == "INPUT":
            target, kind_, label = self.target(rest, line)
            self.assign(target, f"_input({kind_!r})", label, line)
            return
        if word == "OUTPUT":
            parts = _split_top(rest, ",")
            self.emit(f"_output({', '.join(expression(part, line) for part in parts)})", line)
            return
        if word == "IF":
            then = _find(rest, "THEN")
            condition = rest[:then] if then >= 0 else rest
            if then >= 0 and then != len(rest) - 1:
                raise PseudoError(f"line {line}: put the statements after THEN on the following lines")
            self.open("IF", f"if {expression(condition, line)}:", line, then=then >= 0)
            return
        if word == "THEN":
            if not top or top["kind"] != "IF" or top["then"] or len(tokens) != 1:
                raise PseudoError(f"line {line}: THEN must follow an IF condition")
            top["then"] = True
            return
        if word == "ELSE":
            if not top or top["kind"] != "IF" or top.get("else") or len(tokens) != 1:
                raise PseudoError(f"line {line}: ELSE without its IF (or a second ELSE)")
            if top["empty_at"] == len(self.out):
                self.emit("pass", line, indent=len(self.stack))
            top["else"] = True
            self.emit("else:", line, indent=len(self.stack) - 1)
            top["empty_at"] = len(self.out)
            return
        if word == "ENDIF":
            self.close("IF", line)
            return
        if word == "CASE":
            if not rest or rest[0][1] != "OF":
                raise PseudoError(f"line {line}: CASE OF <identifier>")
            self.case_count += 1
            var = f"_case{self.case_count}"
            self.emit(f"{var} = {expression(rest[1:], line)}", line)
            self.stack.append({"kind": "CASE", "var": var, "branch": False, "empty_at": None, "other": False})
            return
        if word == "ENDCASE":
            block = self.stack[-1] if self.stack else None
            if not block or block["kind"] != "CASE":
                raise PseudoError(f"line {line}: ENDCASE without CASE")
            if not block["branch"]:
                raise PseudoError(f"line {line}: a CASE needs at least one case")
            if block["empty_at"] == len(self.out):
                self.emit("pass", line, indent=len(self.stack) + 1)
            self.stack.pop()
            return
        if word == "FOR":
            arrow = next((i for i, t in enumerate(rest) if t[1] == "<-"), -1)
            to = _find(rest, "TO")
            step = _find(rest, "STEP")
            if arrow != 1 or to < 0:
                raise PseudoError(f"line {line}: FOR <identifier> <- <value1> TO <value2> (STEP <increment>)")
            name = rest[0][1]
            self.note_assign(name)
            args = [expression(rest[2:to], line), expression(rest[to + 1:step if step >= 0 else len(rest)], line)]
            if step >= 0:
                args.append(expression(rest[step + 1:], line))
            self.open("FOR", f"for {_name(name)} in _range({', '.join(args)}):", line, var=name.lower())
            if self.tracing:
                self.emit(f"_LINE[0] = {line}", line)
                self.emit(f"_pass({name!r}, {_name(name)})", line)
            return
        if word == "NEXT":
            block = self.close("FOR", line)
            if rest and (len(rest) != 1 or rest[0][1].lower() != block["var"]):
                raise PseudoError(f"line {line}: NEXT {rest[0][1]} does not match FOR {block['var']}")
            return
        if word == "WHILE":
            condition = rest[:-1] if rest and rest[-1][1] == "DO" else rest
            self.open("WHILE", f"while {expression(condition, line)}:", line)
            if self.tracing:
                self.emit(f"_LINE[0] = {line}", line)
                self.emit("_pass()", line)
            return
        if word == "ENDWHILE":
            self.close("WHILE", line)
            return
        if word == "REPEAT":
            if rest:
                raise PseudoError(f"line {line}: REPEAT stands alone on its line")
            self.open("REPEAT", "while True:", line)
            if self.tracing:
                self.emit(f"_LINE[0] = {line}", line)
                self.emit("_pass()", line)
            return
        if word == "UNTIL":
            if not top or top["kind"] != "REPEAT":
                raise PseudoError(f"line {line}: UNTIL without REPEAT")
            self.emit(f"if {expression(rest, line)}:", line)
            self.emit("break", line, indent=len(self.stack) + 1)
            self.stack.pop()
            return
        if word in ("PROCEDURE", "FUNCTION"):
            if self.stack:
                raise PseudoError(f"line {line}: define {word.lower()}s at the start of the program, not inside other statements")
            if not rest or rest[0][0] != "id" or rest[0][1] in KEYWORDS:
                raise PseudoError(f"line {line}: {word} <name>")
            name = rest[0][1]
            after = rest[1:]
            returns = _find(after, "RETURNS")
            params_tokens = after[:returns] if returns >= 0 else after
            if word == "FUNCTION" and (returns < 0 or len(after) != returns + 2 or after[-1][1] not in TYPES):
                raise PseudoError(f"line {line}: FUNCTION <name>(<parameters>) RETURNS <data type>")
            if word == "PROCEDURE" and returns >= 0:
                raise PseudoError(f"line {line}: a PROCEDURE returns no value (use a FUNCTION)")
            params, scope = [], {}
            if params_tokens:
                if params_tokens[0][1] != "(" or params_tokens[-1][1] != ")":
                    raise PseudoError(f"line {line}: parameters go in brackets")
                inner = params_tokens[1:-1]
                for part in (_split_top(inner, ",") if inner else []):
                    if len(part) != 3 or part[1][1] != ":" or part[2][1] not in TYPES:
                        raise PseudoError(f"line {line}: each parameter is written <name> : <data type>")
                    params.append(_name(part[0][1]))
                    scope[part[0][1].lower()] = part[2][1]
            if len(params) > 3:
                raise PseudoError(f"line {line}: 0478 procedures and functions take up to three parameters")
            self.types.append(scope)
            self.routines.append((len(self.out), set(), set(scope)))
            self.open(word, f"def {_name(name)}({', '.join(params)}):", line)
            return
        if word in ("ENDPROCEDURE", "ENDFUNCTION"):
            self.close(word[3:], line)
            self.types.pop()
            return
        if word == "RETURN":
            if not any(block["kind"] == "FUNCTION" for block in self.stack):
                raise PseudoError(f"line {line}: RETURN belongs inside a FUNCTION")
            self.emit(f"return {expression(rest, line)}", line)
            return
        if word == "CALL":
            if not rest or rest[0][0] != "id":
                raise PseudoError(f"line {line}: CALL <procedure name>")
            args = expression(rest[1:], line) if len(rest) > 1 else "()"
            if not (args.startswith("(") and args.endswith(")")):
                raise PseudoError(f"line {line}: CALL <name>(<arguments>)")
            self.emit(f"{_name(rest[0][1])}{args}", line)
            return
        if word == "OPENFILE":
            mode = _find(rest, "FOR")
            if mode < 0 or len(rest) != mode + 2 or rest[-1][1] not in ("READ", "WRITE"):
                raise PseudoError(f"line {line}: OPENFILE <file> FOR READ | WRITE")
            self.emit(f"_openfile({expression(rest[:mode], line)}, {rest[-1][1]!r})", line)
            return
        if word in ("READFILE", "WRITEFILE"):
            parts = _split_top(rest, ",")
            if len(parts) != 2:
                raise PseudoError(f"line {line}: {word} <file>, <variable>")
            if word == "READFILE":
                target, kind_, label = self.target(parts[1], line)
                self.assign(target, f"_readfile({expression(parts[0], line)}, {kind_!r})", label, line)
            else:
                self.emit(f"_writefile({expression(parts[0], line)}, {expression(parts[1], line)})", line)
            return
        if word == "CLOSEFILE":
            self.emit(f"_closefile({expression(rest, line)})", line)
            return
        arrow = next((i for i, t in enumerate(tokens) if t[1] == "<-"), -1)
        if arrow > 0:
            target, _, label = self.target(tokens[:arrow], line)
            self.assign(target, expression(tokens[arrow + 1:], line), label, line)
            return
        if kind == "id" and word not in KEYWORDS and arrow < 0 and any(t[1] == "=" for t in tokens[1:2]):
            raise PseudoError(f"line {line}: assignment uses the arrow (<-), not =")
        raise PseudoError(f"line {line}: can't read this statement: {' '.join(t for _, t in tokens)}")

    def case_label(self, tokens, line):
        """A case clause (value : statement, value TO value : ..., OTHERWISE ...). True if this line was one."""
        block = self.stack[-1]
        indent = len(self.stack) - 1
        if tokens[0][1] == "OTHERWISE":
            if block["other"]:
                raise PseudoError(f"line {line}: only one OTHERWISE")
            if block["branch"] and block["empty_at"] == len(self.out):
                self.emit("pass", line, indent=indent + 1)
            body = tokens[1:]
            if body and body[0][1] == ":":
                body = body[1:]
            self.emit("else:" if block["branch"] else "if True:", line, indent=indent)
            block.update(branch=True, other=True, empty_at=len(self.out))
            if body:
                self.statement(body, line)
            return True
        colon = next((i for i, t in enumerate(tokens) if t[1] == ":"), -1)
        if colon < 1:
            return False
        value = tokens[:colon]
        literal = _literal
        to = _find(value, "TO")
        if to >= 0 and literal(value[:to]) and literal(value[to + 1:]):
            test = f"{expression(value[:to], line)} <= {block['var']} <= {expression(value[to + 1:], line)}"
        elif literal(value):
            test = f"{block['var']} == {expression(value, line)}"
        else:
            return False
        if block["other"]:
            raise PseudoError(f"line {line}: OTHERWISE must be the last case")
        if block["branch"] and block["empty_at"] == len(self.out):
            self.emit("pass", line, indent=indent + 1)
        self.emit(("elif " if block["branch"] else "if ") + test + ":", line, indent=indent)
        block.update(branch=True, empty_at=len(self.out))
        body = tokens[colon + 1:]
        if body:
            self.statement(body, line)
        return True

    def translate(self, source, first_line=1):
        for offset, raw in enumerate(_normalise(source).split("\n")):
            line = first_line + offset
            text = _strip_comment(raw).strip()
            if not text:
                continue
            self.statement(tokenize(text, line), line)

    def finish(self):
        if self.stack:
            raise PseudoError(f"{self.stack[-1]['kind']} is never closed")
        lines = []
        globals_by_def = {}
        for start, assigned, local in self.routines:
            shared = sorted(name for name in assigned - local if name in self.globals_seen)
            if shared:
                globals_by_def[start] = shared
        for index, (indent, python, _) in enumerate(self.out):
            # CASE bodies sit one level deeper than their if/elif line
            lines.append("    " * (indent + 1) + python)
            if index in globals_by_def:
                lines.append("    " * (indent + 2) + "global " + ", ".join(f"v_{name}" for name in globals_by_def[index]))
        return "\n".join(lines) if lines else "    pass"


def to_python(code, setup="", extra="", tracing=False):
    translator = Translator(tracing)
    # global names from all parts first, so procedures in `code` see variables first assigned in `extra`
    for part, start in ((setup, -1000), (code, 1), (extra, 1001)):
        if part:
            try:
                translator.translate(part, start)
            except PseudoError as error:  # name setup / question lines as such, not by their internal numbers
                raise PseudoError(re.sub(r"line (-?\d+)", lambda m: _describe_line(int(m.group(1))), str(error), count=1)) from None
    body = translator.finish()
    return RUNTIME.replace("__TRACING__", "True" if tracing else "False").replace("__BODY__", body)


def _execute(python, stdin):
    with tempfile.TemporaryDirectory(prefix="notes-pseudo-") as folder:
        path = os.path.join(folder, "main.py")
        with open(path, "w") as handle:
            handle.write(python)
        try:
            done = subprocess.run([sys.executable, "-I", path], cwd=folder, input=stdin or "", capture_output=True, text=True, timeout=TIMEOUT)
        except subprocess.TimeoutExpired as error:
            raise PseudoError(f"pseudocode timed out after {TIMEOUT} s (a loop that never ends?)") from error
    return done


def _describe_line(line):
    if line < 0:
        return f"setup line {line + 1001}"
    if line > 1000:
        return f"question line {line - 1000}"
    return f"line {line}"


def _clean_error(stderr):
    message = stderr.split("\n@@TRACE@@")[0].strip()
    match = re.match(r"pseudocode line (-?\d+): (.*)", message, re.S)
    if match:
        return f"pseudocode {_describe_line(int(match.group(1)))}: {match.group(2).strip()}"
    return message[-600:]


def run(code, setup="", extra="", stdin=""):
    """What the pseudocode prints. Raises ValueError (PseudoError) if it can't be read or stops with an error."""
    done = _execute(to_python(code, setup, extra), stdin)
    if done.returncode != 0:
        raise PseudoError(_clean_error(done.stderr))
    return done.stdout


def trace(code, setup="", extra="", stdin=""):
    """The run as trace-table rows, laid out as 0478 mark schemes do: a new row at the start of every loop pass (a pass
    of an inner loop that starts before anything else happens in the outer pass shares its row), and a new row when a
    column that already has a value in the row changes again. Columns: variables (array elements one column each, such
    as Marks[2]) in the order they are first given values, then OUTPUT."""
    done = _execute(to_python(code, setup, extra, tracing=True), stdin)
    events = []
    if "@@TRACE@@" in done.stderr:
        events = json.loads(done.stderr.split("@@TRACE@@")[1].strip())
    if done.returncode != 0:
        raise PseudoError(_clean_error(done.stderr))
    columns, rows = [], [{}]
    fresh = False  # the current row was started by a loop pass and holds only loop variables so far
    loop_variables = set()
    for name, value, _line in events:
        if name == "@PASS":
            if rows[-1] and not fresh:
                rows.append({})
            fresh = True
            if value is not None:
                loop_variables.add(value)
            continue
        if name not in columns and name != "OUTPUT":
            columns.append(name)
        if name in rows[-1]:
            rows.append({})
            fresh = False
        # A trace table writes a whole REAL as 120, not 120.0 (OUTPUT is left as printed).
        if isinstance(value, float) and value.is_integer() or isinstance(value, str) and re.fullmatch(r"-?\d+\.0", value):
            value = str(int(float(value))) if isinstance(value, str) else int(value)
        rows[-1][name] = value
        if name not in loop_variables:
            fresh = False
    if any(name == "OUTPUT" for name, _, _ in events):
        columns.append("OUTPUT")
    return columns, [row for row in rows if row]


def katex_trace(columns, rows):
    """The trace as the KaTeX array a lesson shows: names and strings in \\text{} (strings in straight quotes),
    numbers bare, blank cells empty. Paste it between $ signs in a text block or check prompt."""
    def cell(value, column=False):
        if value is None or value == "":
            return ""
        if column or isinstance(value, str) and not re.fullmatch(r"-?\d+(\.\d+)?|TRUE|FALSE", value):
            text = str(value).replace("\\", "\\textbackslash ").replace("{", "\\{").replace("}", "\\}").replace("$", "\\$").replace("_", "\\_")
            return f"\\text{{{text}}}" if column else f'\\text{{"{text}"}}'
        return str(value)
    head = " & ".join(cell(c, column=True) for c in columns)
    body = " \\\\ ".join(" & ".join(cell(row.get(c)) for c in columns) for row in rows)
    return f"\\begin{{array}}{{{'|'.join('c' for _ in columns)}}} {head} \\\\ \\hline {body} \\end{{array}}"


def format_trace(columns, rows):
    widths = [max(len(c), *(len(str(r.get(c, ""))) for r in rows)) for c in columns]
    head = "  ".join(c.ljust(w) for c, w in zip(columns, widths))
    body = ["  ".join(str(r.get(c, "")).ljust(w) for c, w in zip(columns, widths)).rstrip() for r in rows]
    return "\n".join([head, *body])


# ------------------------------------------------------------------------------------------------ command line

def _selftest():
    cases = [
        ("OUTPUT \"Hi\"", "", "Hi\n"),
        ("DECLARE Total : INTEGER\nTotal <- 0\nFOR Count <- 1 TO 4\n    Total <- Total + Count\nNEXT Count\nOUTPUT \"Total: \", Total", "", "Total: 10\n"),
        ("FOR I ← 10 TO 1 STEP -3\n    OUTPUT I\nNEXT I", "", "10\n7\n4\n1\n"),
        ("DECLARE Mark : INTEGER\nREPEAT\n    INPUT Mark\nUNTIL Mark >= 0 AND Mark <= 100\nOUTPUT Mark", "-5\n140\n62\n", "62\n"),
        ("DECLARE N : INTEGER\nINPUT N\nWHILE N > 9 DO\n    N <- N - 9\nENDWHILE\nOUTPUT N", "40\n", "4\n"),
        ("DECLARE Move : CHAR\nDECLARE P : INTEGER\nP <- 50\nINPUT Move\nCASE OF Move\n  'W' : P <- P - 10\n  'E' : P <- P + 10\n  OTHERWISE OUTPUT \"Beep\"\nENDCASE\nOUTPUT P", "E\n", "60\n"),
        ("DECLARE Move : CHAR\nINPUT Move\nCASE OF Move\n  'W' : OUTPUT 1\n  OTHERWISE : OUTPUT \"Beep\"\nENDCASE", "Q\n", "Beep\n"),
        ("DECLARE S : INTEGER\nINPUT S\nCASE OF S\n  0 TO 39 :\n    OUTPUT \"Fail\"\n    OUTPUT \"Retake\"\n  40 TO 100 : OUTPUT \"Pass\"\nENDCASE", "12\n", "Fail\nRetake\n"),
        ("IF 3 > 2\n  THEN\n    OUTPUT \"yes\"\n  ELSE\n    OUTPUT \"no\"\nENDIF\nIF 1 = 2 THEN\n  OUTPUT 1\nENDIF", "", "yes\n"),
        ("FUNCTION SumSquare(Number1:INTEGER, Number2:INTEGER) RETURNS INTEGER\n    RETURN Number1 * Number1 + Number2 * Number2\nENDFUNCTION\nOUTPUT \"Sum of squares = \", SumSquare(10, 20)", "", "Sum of squares = 500\n"),
        ("PROCEDURE Line(Size : INTEGER)\n    DECLARE Length : INTEGER\n    FOR Length <- 1 TO Size\n        OUTPUT '-'\n    NEXT Length\nENDPROCEDURE\nCALL LINE(2)", "", "-\n-\n"),
        ("DECLARE Count : INTEGER\nPROCEDURE AddOne\n    Count <- Count + 1\nENDPROCEDURE\nCount <- 5\nCALL AddOne\nCALL AddOne\nOUTPUT Count", "", "7\n"),
        ("OUTPUT LENGTH(\"Happy Days\"), \" \", UCASE(\"Happy\"), \" \", LCASE('W'), \" \", SUBSTRING(\"Happy Days\", 1, 5)", "", "10 HAPPY w Happy\n"),
        ("OUTPUT DIV(10, 3), \" \", MOD(10, 3), \" \", 17 DIV 5, \" \", 17 MOD 5, \" \", 2 ^ 3, \" \", 7 / 2", "", "3 1 3 2 8 3.5\n"),
        # DIV discards the fractional part (towards zero) and MOD matches it, for every sign, as a routine or infix.
        ("OUTPUT DIV(-7, 3), \" \", MOD(-7, 3), \" \", DIV(7, -3), \" \", MOD(7, -3), \" \", DIV(-7, -3), \" \", MOD(-7, -3)", "", "-2 -1 -2 1 2 -1\n"),
        ("DECLARE N : INTEGER\nN <- -7\nOUTPUT N DIV 3, \" \", N MOD 3, \" \", 2 + N DIV 2 * 3, \" \", 20 DIV 6", "", "-2 -1 -7 3\n"),
        ("OUTPUT ROUND(2.5, 0), \" \", ROUND(3.14159, 2), \" \", ROUND(7.25, 1)", "", "3 3.14 7.3\n"),
        ("DECLARE Ok : BOOLEAN\nOk <- NOT (3 < 2)\nOUTPUT Ok, \" \", 5 <> 5", "", "TRUE FALSE\n"),
        ("DECLARE A : ARRAY[1:3] OF INTEGER\nFOR I <- 1 TO 3\n    A[I] <- I * I\nNEXT I\nOUTPUT A[1] + A[2] + A[3]", "", "14\n"),
        ("DECLARE G : ARRAY[1:2, 1:3] OF INTEGER\nFOR R <- 1 TO 2\n  FOR C <- 1 TO 3\n    G[R, C] <- R * 10 + C\n  NEXT C\nNEXT R\nOUTPUT G[2, 3]", "", "23\n"),
        ("DECLARE L : STRING\nOPENFILE \"a.txt\" FOR WRITE\nWRITEFILE \"a.txt\", \"one line\"\nCLOSEFILE \"a.txt\"\nOPENFILE \"a.txt\" FOR READ\nREADFILE \"a.txt\", L\nCLOSEFILE \"a.txt\"\nOUTPUT L", "", "one line\n"),
        ("CONSTANT Rate <- 6.5\nOUTPUT Rate * 2 // comment", "", "13.0\n"),
        ("DECLARE Name : STRING\nINPUT Name\nOUTPUT \"Hello \" & Name", "Ola\n", "Hello Ola\n"),
    ]
    failures = 0
    for code, stdin, want in cases:
        try:
            got = run(code, stdin=stdin)
        except ValueError as error:
            got = f"ERROR {error}"
        if got != want:
            failures += 1
            print(f"FAIL {code.splitlines()[0]!r}: got {got!r}, want {want!r}")
    errors = [
        ("DECLARE X : INTEGER\nOUTPUT X", "used before"),
        ("DECLARE A : ARRAY[1:3] OF INTEGER\nA[4] <- 1", "outside the array bounds"),
        ("DECLARE X : INTEGER\nINPUT X", "ran out"),
        ("X = 5", "arrow"),
        ("FOR I <- 1 TO 3\n  OUTPUT I", "never closed"),
        ("OUTPUT INT(3.5)", ""),
        ("OUTPUT Length(\"a\")", "capitals"),
        ("WHILE TRUE DO\n  X <- 1\nENDWHILE", "timed out"),
        ("OUTPUT 1 / 0", "ZeroDivisionError"),
    ]
    for code, fragment in errors:
        try:
            run(code)
            failures += 1
            print(f"FAIL (no error) {code!r}")
        except ValueError as error:
            if fragment not in str(error):
                failures += 1
                print(f"FAIL {code!r}: error {error!r} lacks {fragment!r}")
    columns, rows = trace("DECLARE Total : INTEGER\nTotal <- 0\nFOR Count <- 1 TO 3\n    Total <- Total + Count\nNEXT Count\nOUTPUT Total")
    if columns != ["Total", "Count", "OUTPUT"] or rows != [{"Total": 0}, {"Count": 1, "Total": 1}, {"Count": 2, "Total": 3}, {"Count": 3, "Total": 6, "OUTPUT": "6"}]:
        failures += 1
        print("FAIL trace", columns, rows)
    columns, rows = trace("DECLARE N : INTEGER\nDECLARE A : ARRAY[1:2] OF INTEGER\nFOR R <- 1 TO 2\n    FOR C <- 1 TO 2\n        N <- R * C\n    NEXT C\n    A[R] <- N\nNEXT R")
    if columns != ["R", "C", "N", "A[1]", "A[2]"] or rows != [{"R": 1, "C": 1, "N": 1}, {"C": 2, "N": 2, "A[1]": 2}, {"R": 2, "C": 1, "N": 2}, {"C": 2, "N": 4, "A[2]": 4}]:
        failures += 1
        print("FAIL nested trace", columns, rows)
    columns, rows = trace("DECLARE X : INTEGER\nX <- 0\nREPEAT\n    OUTPUT \"Number?\"\n    INPUT X\nUNTIL X > 0\nOUTPUT X", stdin="-1\n4\n")
    if rows != [{"X": 0}, {"OUTPUT": "Number?", "X": -1}, {"OUTPUT": "Number?", "X": 4}, {"OUTPUT": "4"}]:
        failures += 1
        print("FAIL repeat trace", columns, rows)
    # An index with a side effect is evaluated once in a trace, as in the plain run.
    code = ("DECLARE Count : INTEGER\nDECLARE A : ARRAY[1:3] OF INTEGER\nFUNCTION Next() RETURNS INTEGER\n    Count <- Count + 1\n"
            "    RETURN Count\nENDFUNCTION\nCount <- 0\nA[Next()] <- 5\nOUTPUT Count")
    plain = run(code)
    columns, rows = trace(code)
    if plain != "1\n" or rows[-1].get("OUTPUT") != "1" or "A[1]" not in columns or "A[2]" in columns:
        failures += 1
        print("FAIL index evaluated once", plain, columns, rows)
    print("pseudocode selftest:", "PASS" if not failures else f"{failures} FAIL")
    return failures


def main(argv):
    if not argv or argv[0] in ("-h", "--help"):
        print(__doc__)
        return 0
    if argv[:1] == ["--selftest"]:
        return 1 if _selftest() else 0
    opts = {"input": "", "setup": "", "extra": ""}
    flags = set()
    args = []
    i = 0
    while i < len(argv):
        if argv[i] in ("--input", "--setup", "--extra"):
            opts[argv[i][2:]] = argv[i + 1].replace("\\n", "\n")  # the shell passes "\n" as two characters
            i += 2
        elif argv[i] in ("--trace", "--katex", "--python", "--lesson"):
            flags.add(argv[i])
            i += 1
        else:
            args.append(argv[i])
            i += 1
    if "--lesson" in flags:
        lesson = json.load(open(args[0]))
        blocks = {b["id"]: b for s in lesson["sections"] for b in s["blocks"] if b.get("type") == "code"}
        code = blocks[args[1]]["pseudocode"]
    else:
        code = open(args[0]).read()
    if "--python" in flags:
        print(to_python(code, opts["setup"], opts["extra"]))
        return 0
    if opts["input"] and not opts["input"].endswith("\n"):
        opts["input"] += "\n"
    try:
        if "--katex" in flags:
            print(katex_trace(*trace(code, opts["setup"], opts["extra"], opts["input"])))
        elif "--trace" in flags:
            print(format_trace(*trace(code, opts["setup"], opts["extra"], opts["input"])))
        else:
            sys.stdout.write(run(code, opts["setup"], opts["extra"], opts["input"]))
    except ValueError as error:
        print(f"ERROR {error}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
