"""Boolean expressions as IB Computer Science writes them, for verify kind `boolean`.

Accepted notation (mixable): words AND, OR, NOT, XOR, NAND, NOR, XNOR (any case); symbols · . * ∧ & \\cdot \\land
\\wedge (AND), + ∨ | \\lor \\vee (OR), ⊕ \\oplus (XOR), ¬ ~ ! \\neg \\lnot (NOT, before), ' (NOT, after), \\overline{...}
and \\bar{...} (NOT of the group), \\text{AND} and \\mathrm{...} as their contents, 0 / 1 / TRUE / FALSE, brackets.
Two operands side by side are ANDed (\\overline{A}B + C). Variables are a capital letter with optional digits (A, B1).
Precedence, highest first: NOT, AND / NAND, XOR / XNOR, OR / NOR.

parse(text) -> a tree of tuples: ("var", "A"), ("const", 0|1), ("not", x), (op, x, y) with op in and/or/xor/nand/nor/xnor.
"""
import itertools
import re

WORDS = {"AND": "and", "OR": "or", "NOT": "not", "XOR": "xor", "NAND": "nand", "NOR": "nor", "XNOR": "xnor", "TRUE": "1", "FALSE": "0"}
SYMBOLS = [("\\cdot", "and"), ("\\land", "and"), ("\\wedge", "and"), ("\\times", "and"), ("\\lor", "or"), ("\\vee", "or"),
           ("\\oplus", "xor"), ("\\neg", "not"), ("\\lnot", "not"), ("·", "and"), ("∧", "and"), ("&", "and"), ("*", "and"),
           (".", "and"), ("+", "or"), ("∨", "or"), ("|", "or"), ("⊕", "xor"), ("¬", "not"), ("~", "not"), ("!", "not")]
LEVELS = [("or", "nor"), ("xor", "xnor"), ("and", "nand")]


def _tokens(text):
    text = str(text).replace("$", " ")
    text = re.sub(r"\\(?:text|mathrm|textrm|mathit)\s*\{([^{}]*)\}", r" \1 ", text)
    text = text.replace("\\left", "").replace("\\right", "").replace("\\,", " ").replace("\\ ", " ").replace("\\;", " ")
    out, i = [], 0
    while i < len(text):
        ch = text[i]
        if ch.isspace():
            i += 1
            continue
        if text.startswith("\\overline", i) or text.startswith("\\bar", i):
            i += len("\\overline") if text.startswith("\\overline", i) else len("\\bar")
            while i < len(text) and text[i].isspace():
                i += 1
            if i >= len(text) or text[i] != "{":
                raise ValueError("\\overline needs a {group}")
            depth, start = 0, i
            for j in range(i, len(text)):
                depth += {"{": 1, "}": -1}.get(text[j], 0)
                if depth == 0:
                    break
            else:
                raise ValueError("unclosed \\overline{")
            out.append(("group-not", text[start + 1:j]))
            i = j + 1
            continue
        symbol = next(((s, op) for s, op in SYMBOLS if text.startswith(s, i)), None)
        if symbol and not (symbol[0] == "." and i + 1 < len(text) and text[i + 1].isdigit()):
            out.append(("op", symbol[1]))
            i += len(symbol[0])
            continue
        if ch in "({[":
            out.append(("open", ch))
            i += 1
            continue
        if ch in ")}]":
            out.append(("close", ch))
            i += 1
            continue
        if ch == "'":
            out.append(("post-not", ch))
            i += 1
            continue
        word = re.match(r"[A-Za-z][A-Za-z]*[0-9]*", text[i:])
        if word:
            value = word.group(0)
            upper = value.upper()
            if upper in WORDS and (len(value) > 1):
                mapped = WORDS[upper]
                out.append(("const", int(mapped)) if mapped in "01" else ("op", mapped))
            elif re.fullmatch(r"[A-Z][0-9]*", value):
                out.append(("var", value))
            elif re.fullmatch(r"[A-Z]+", value):
                out.extend(("var", letter) for letter in value)  # AB written together = A AND B
            else:
                raise ValueError(f"cannot read {value!r} in a Boolean expression")
            i += len(value)
            continue
        if ch in "01":
            out.append(("const", int(ch)))
            i += 1
            continue
        raise ValueError(f"cannot read {ch!r} in a Boolean expression")
    return out


class _Parser:
    def __init__(self, tokens):
        self.tokens, self.i = tokens, 0

    def peek(self):
        return self.tokens[self.i] if self.i < len(self.tokens) else None

    def take(self):
        token = self.peek()
        self.i += 1
        return token

    def binary(self, level):
        if level == len(LEVELS):
            return self.implicit_and()
        left = self.binary(level + 1)
        while (token := self.peek()) and token[0] == "op" and token[1] in LEVELS[level]:
            self.take()
            left = (token[1], left, self.binary(level + 1))
        return left

    def implicit_and(self):
        left = self.unary()
        while (token := self.peek()) and (token[0] in ("var", "const", "open", "group-not") or token == ("op", "not")):
            left = ("and", left, self.unary())
        return left

    def unary(self):
        token = self.peek()
        if token == ("op", "not"):
            self.take()
            node = ("not", self.unary())
        else:
            node = self.primary()
        while self.peek() and self.peek()[0] == "post-not":
            self.take()
            node = ("not", node)
        return node

    def primary(self):
        token = self.take()
        if token is None:
            raise ValueError("expression ends too early")
        kind = token[0]
        if kind == "var":
            return token
        if kind == "const":
            return ("const", token[1])
        if kind == "group-not":
            return ("not", parse(token[1]))
        if kind == "open":
            node = self.binary(0)
            if not self.peek() or self.take()[0] != "close":
                raise ValueError("unbalanced brackets")
            return node
        raise ValueError(f"unexpected {token[1]!r}")


def parse(text):
    tokens = _tokens(text)
    if not tokens:
        raise ValueError("empty Boolean expression")
    parser = _Parser(tokens)
    node = parser.binary(0)
    if parser.peek() is not None:
        raise ValueError(f"cannot read the expression from {parser.peek()[1]!r}")
    return node


def variables(node):
    if node[0] == "var":
        return {node[1]}
    if node[0] == "const":
        return set()
    return set().union(*(variables(child) for child in node[1:]))


def literals(node):
    """How many variable occurrences the expression has (the size a simplification reduces)."""
    if node[0] == "var":
        return 1
    if node[0] == "const":
        return 0
    return sum(literals(child) for child in node[1:])


def evaluate(node, env):
    kind = node[0]
    if kind == "var":
        return env[node[1]]
    if kind == "const":
        return node[1]
    if kind == "not":
        return 1 - evaluate(node[1], env)
    a, b = evaluate(node[1], env), evaluate(node[2], env)
    return {"and": a & b, "or": a | b, "xor": a ^ b, "nand": 1 - (a & b), "nor": 1 - (a | b), "xnor": 1 - (a ^ b)}[kind]


def column(node, names):
    """The output for every input row, rows counting up in binary with names[0] the most significant input."""
    return [evaluate(node, dict(zip(names, bits))) for bits in itertools.product((0, 1), repeat=len(names))]


def minimal_literals(node):
    """Fewest variable occurrences of an equivalent sum of products or product of sums (SymPy's simplify_logic)."""
    from sympy import Symbol, false, true
    from sympy.logic.boolalg import And, Not, Or, Xor, simplify_logic

    def to_sympy(n):
        kind = n[0]
        if kind == "var":
            return Symbol(n[1])
        if kind == "const":
            return true if n[1] else false
        if kind == "not":
            return Not(to_sympy(n[1]))
        a, b = to_sympy(n[1]), to_sympy(n[2])
        return {"and": And(a, b), "or": Or(a, b), "xor": Xor(a, b), "nand": Not(And(a, b)), "nor": Not(Or(a, b)), "xnor": Not(Xor(a, b))}[kind]

    expr = to_sympy(node)
    counts = []
    for form in ("dnf", "cnf"):
        simple = simplify_logic(expr, form=form, force=True)
        counts.append(sum(1 for atom in simple.atoms(Symbol)) if simple in (true, false) else _count_literals(simple))
    return min(counts)


def _count_literals(expr):
    from sympy import Symbol
    if isinstance(expr, Symbol):
        return 1
    return sum(_count_literals(arg) for arg in expr.args)
