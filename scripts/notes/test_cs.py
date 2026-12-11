"""Unit tests for the Computer Science gate: boolparse.py, cs_run.py and the verify kinds `base`, `boolean` and
`output`. Run by scripts/notes/mathparse.test.ts (or directly with the SymPy venv). Each test_* raises on failure.
Java runs only where a working JDK is installed; without one the Java tests skip themselves.
"""
import sys
import traceback
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import boolparse as bp  # noqa: E402
import cs_run  # noqa: E402
import verify_kinds as vk  # noqa: E402


class Skip(Exception):
    pass


def fails(fn, *errors):
    errors = errors or (AssertionError, ValueError)
    try:
        fn()
    except errors:
        return
    raise AssertionError("expected a rejection, but it was accepted")


def passes(kind, truth, text, **opts):
    vk.check({"kind": kind, "truth": truth, **opts}, text)


def wrong(kind, truth, text, **opts):
    fails(lambda: vk.check({"kind": kind, "truth": truth, **opts}, text), AssertionError)


# ------------------------------------------------------------------------------------------------ base

def test_base_reads_marked_numerals():
    passes("base", "128 + 32 + 16 + 4 + 2", r"So $182 = 1011\,0110_2$", base=2)
    passes("base", "2*91", "0b10110110", base=2)
    passes("base", "2*91", "1011 0110₂", base=2)
    passes("base", "11*16 + 6", r"$B6_{16}$", base=16)
    passes("base", "2*91", "0xB6", base=16)
    passes("base", "2*91", "182", base=10)
    passes("base", "2*91", "1011 0110", base=2)  # a multiple-choice option that is the numeral alone


def test_base_rejects_wrong_values_and_lengths():
    wrong("base", "2*91", r"$1011\,0111_2$", base=2)
    wrong("base", "2*91", r"$B7_{16}$", base=16)
    passes("base", "4 + 1", r"$0000\,0101_2$", base=2, bits=8)
    wrong("base", "4 + 1", r"$101_2$", base=2, bits=8)


def test_base_checks_the_sign():
    wrong("base", "128 + 64 + 16 + 2 + 1", r"$-211$", base=10)
    wrong("base", "128 + 64 + 16 + 2 + 1", "So 1101 0011₂ = −211", base=10)
    wrong("base", "11*16 + 6", r"$-B6_{16}$", base=16)
    wrong("base", "128 + 64 + 16 + 2 + 1", "−211", base=10)  # an option that is the numeral alone
    passes("base", "128 + 64 + 16 + 2 + 1", "So 1101 0011₂ = 211", base=10)
    passes("base", "2**8 - 1", "The range is 0-255", base=10)  # a range's dash is not a sign
    wrong("base", "128 + 64 + 16 + 2 + 2", "211", base=10)


def test_base_reads_a_sign_spaced_off_by_tex():
    wrong("base", "128 + 64 + 16 + 2 + 1", r"$-\,211$", base=10)
    wrong("base", "128 + 64 + 16 + 2 + 1", r"So $1101\,0011_2 = -\,211$", base=10)
    wrong("base", "128 + 64 + 16 + 2 + 1", r"$= {-}211$", base=10)
    wrong("base", "128 + 64 + 16 + 2 + 1", "The value is − 211", base=10)
    wrong("base", "11*16 + 6", r"$-\;B6_{16}$", base=16)
    passes("base", "256 - 45", r"$256 - 45 = 211$", base=10)  # a subtraction, then the answer
    passes("base", "256 - 45", r"$256 -\, 45 = 211$", base=10)


def test_base_needs_a_marked_answer_in_prose():
    fails(lambda: passes("base", "2*91", "The answer is 10110110 in binary", base=2), ValueError)


def test_base_options_are_checked():
    fails(lambda: vk.check_spec({"kind": "base", "truth": "2+3", "base": 3}), ValueError)
    fails(lambda: vk.check_spec({"kind": "base", "truth": "2+3", "base": 16, "bits": 8}), ValueError)


# ------------------------------------------------------------------------------------------------ boolean

def test_boolparse_reads_ib_notation():
    a = bp.parse(r"\overline{A}B + C")
    b = bp.parse("(NOT A AND B) OR C")
    c = bp.parse("¬A ∧ B ∨ C")
    d = bp.parse("A'B + C")
    names = ["A", "B", "C"]
    assert bp.column(a, names) == bp.column(b, names) == bp.column(c, names) == bp.column(d, names)
    assert bp.column(bp.parse("A NAND B"), ["A", "B"]) == [1, 1, 1, 0]
    assert bp.column(bp.parse("A XOR B"), ["A", "B"]) == [0, 1, 1, 0]
    assert bp.column(bp.parse(r"A \oplus B"), ["A", "B"]) == [0, 1, 1, 0]
    assert bp.column(bp.parse("A OR B AND C"), names) == bp.column(bp.parse("A + (B . C)"), names)


def test_boolparse_refuses_what_it_cannot_read():
    for text in ("A AND", "(A OR B", "a or b", ""):
        fails(lambda text=text: bp.parse(text), ValueError)


def test_boolean_equivalence_and_minimal():
    passes("boolean", "NOT (A AND B)", r"$\overline{A} + \overline{B}$")
    wrong("boolean", "NOT (A AND B)", r"$\overline{A} \cdot \overline{B}$")
    passes("boolean", "A.B + A.NOT B", "Q = A", minimal=True)
    wrong("boolean", "A.B + A.NOT B", "Q = A.B + A.B'", minimal=True)
    passes("boolean", "A.B + A.NOT B", "Q = A.B + A.B'")  # equivalent is enough without minimal
    wrong("boolean", "A AND B", "A AND B AND C")


def test_boolean_column():
    passes("boolean", "A AND NOT B", "Output column: 0 0 1 0", column=True)
    wrong("boolean", "A AND NOT B", "0 1 0 0", column=True)
    wrong("boolean", "A AND NOT B", "0 0 1", column=True)
    passes("boolean", "B AND NOT A", "0 0 1 0", column=True, vars="B A")
    wrong("boolean", "B AND NOT A", "0 1 0 0", column=True, vars="B A")
    fails(lambda: vk.check_spec({"kind": "boolean", "truth": "A", "column": True, "minimal": True}), ValueError)


# ------------------------------------------------------------------------------------------------ output

LESSON = {"sections": [{"blocks": [
    {"type": "code", "id": "code-sum", "python": "def total(items):\n    t = 0\n    for n in items:\n        t = t + n\n    return t",
     "java": "static int total(int[] items) {\n    int t = 0;\n    for (int n : items) {\n        t = t + n;\n    }\n    return t;\n}"},
    {"type": "code", "id": "code-avg", "python": "print(7 / 2)", "java": "System.out.println(7 / 2.0);"},
    {"type": "code", "id": "code-bad", "python": "print(1 / 0)", "java": "System.out.println(1 / 0);"},
    {"type": "code", "id": "code-node", "python": "class Node:\n    def __init__(self, value):\n        self.value = value\n        self.next = None",
     "java": "class Node {\n    int value;\n    Node next;\n\n    Node(int value) {\n        this.value = value;\n    }\n}"},
    {"type": "code", "id": "code-chain", "python": "def chain(values):\n    head = None\n    for v in values:\n        n = Node(v)\n        n.next = head\n        head = n\n    return head",
     "java": "static Node chain(int[] values) {\n    Node head = null;\n    for (int v : values) {\n        Node n = new Node(v);\n        n.next = head;\n        head = n;\n    }\n    return head;\n}"},
    {"type": "code", "id": "code-walk", "python": "node = chain([1, 2, 3])\nwhile node is not None:\n    print(node.value)\n    node = node.next",
     "java": "Node node = chain(new int[]{1, 2, 3});\nwhile (node != null) {\n    System.out.println(node.value);\n    node = node.next;\n}"},
    {"type": "code", "id": "code-sql", "sql": "SELECT name FROM Student WHERE age > 16 ORDER BY name;"},
]}]}
SETUP = "CREATE TABLE Student (name TEXT, age INTEGER); INSERT INTO Student VALUES ('Ola', 17), ('Ben', 15), ('Amy', 18);"


def out(truth, **extra):
    return cs_run.output(LESSON, {"kind": "output", "truth": truth, **extra})


def test_python_runs_with_the_question_lines():
    outputs = out("code-sum", python="print(total([3, 4, 5]))", java="System.out.println(total(new int[]{3, 4, 5}));")
    assert outputs["python"].strip() == "12"
    vk.check({"kind": "output", "truth": "code-sum"}, "It prints $12$.", outputs=outputs, mode="example")
    fails(lambda: vk.check({"kind": "output", "truth": "code-sum"}, "It prints 13.", outputs=outputs, mode="example"), AssertionError)
    fails(lambda: vk.check({"kind": "output", "truth": "code-sum"}, "After 3 additions it prints 12.", outputs=outputs, mode="example"), AssertionError)
    fails(lambda: vk.check({"kind": "output", "truth": "code-sum"}, "It prints 13, not 12.", outputs=outputs, mode="example"), AssertionError)
    vk.check({"kind": "output", "truth": "code-sum"}, "12", outputs=outputs, mode="choice")
    fails(lambda: vk.check({"kind": "output", "truth": "code-sum"}, "12 13", outputs=outputs, mode="choice"), AssertionError)
    vk.check({"kind": "output", "truth": "code-sum"}, 12, outputs=outputs, mode="numeric")


def test_numeric_output_and_dp():
    outputs = out("code-avg")
    vk.check({"kind": "output", "truth": "code-avg"}, 3.5, outputs=outputs, mode="numeric")
    fails(lambda: vk.check({"kind": "output", "truth": "code-avg"}, 3, outputs=outputs, mode="numeric"), AssertionError)


def test_code_that_crashes_fails_the_gate():
    fails(lambda: out("code-bad"), ValueError)
    fails(lambda: cs_run.output(LESSON, {"kind": "output", "truth": "code-missing"}), ValueError)


def test_python_and_java_must_agree():
    fails(lambda: vk.check({"kind": "output", "truth": "x"}, "1", outputs={"python": "1\n", "java": "2\n"}, mode="choice"), ValueError)
    vk.check({"kind": "output", "truth": "x"}, "True", outputs={"python": "True\n", "java": "true\n"}, mode="choice")


def test_python_and_java_must_agree_line_by_line_with_spaces():
    agree = lambda py, java: vk.check({"kind": "output", "truth": "x"}, "1 Mill Road", outputs={"python": py, "java": java}, mode="example")
    fails(lambda: agree("1 Mill Road\n", "1  Mill Road \n"), ValueError)  # a padded line is not the trimmed one
    fails(lambda: agree("1 Mill Road\n", "1\nMill Road\n"), ValueError)  # two lines are not one
    fails(lambda: agree("1 Mill Road\n", "1 Mill Road\n\n"), ValueError)  # an extra blank line counts
    agree("1 Mill Road\n", "1 Mill Road\r\n")  # only the final newline (and Windows line ends) are dropped
    agree("1 Mill Road", "1 Mill Road\n")
    assert cs_run.lines("a \n\nb\n") == ["a ", "", "b"]


def test_sql_runs_in_sqlite():
    outputs = out("code-sql", setup=SETUP)
    assert outputs == {"sql": "Amy\nOla\n"}
    vk.check({"kind": "output", "truth": "code-sql"}, "Amy, Ola", outputs=outputs, mode="choice")
    fails(lambda: vk.check({"kind": "output", "truth": "code-sql"}, "Ola, Amy", outputs=outputs, mode="choice"), AssertionError)


def test_tokens():
    assert cs_run.tokens("`[1, 2]` True.") == ["[1", "2]", "true"]
    assert cs_run.contains_run(cs_run.tokens("The output is 3 5 8."), ["3", "5", "8"])
    assert not cs_run.contains_run(cs_run.tokens("The output is 3 8 5."), ["3", "5", "8"])


def test_java_wrapping():
    source, main = cs_run.java_source("int x = 3;\nSystem.out.println(x);")
    assert main == "Main" and "public static void main" in source and "int x = 3;" in source
    source, main = cs_run.java_source("static int f() { return 1; }", "System.out.println(f());")
    assert source.count("class Main") == 1 and "System.out.println(f());" in source
    source, main = cs_run.java_source("public class Dog {\n    String name;\n}", "Dog d = new Dog();")
    assert "public class Dog" not in source and "class Dog" in source and "class Main" in source
    source, main = cs_run.java_source("public class Demo {\n    public static void main(String[] args) {\n        System.out.println(1);\n    }\n}")
    assert main == "Demo"


def test_uses_runs_earlier_blocks_first():
    vk.check_spec({"kind": "output", "truth": "code-walk", "uses": ["code-node", "code-chain"]})
    outputs = out("code-walk", uses=["code-node", "code-chain"])
    assert cs_run.tokens(outputs["python"]) == ["3", "2", "1"]
    fails(lambda: out("code-walk"), ValueError)
    fails(lambda: out("code-walk", uses=["code-missing"]), ValueError)
    fails(lambda: out("code-sql", setup=SETUP, uses=["code-node"]), ValueError)
    source, main = cs_run.java_combined([LESSON["sections"][0]["blocks"][i]["java"] for i in (3, 4, 5)])
    assert main == "Main" and source.index("class Node") < source.index("class Main") < source.index("static Node chain") < source.index("public static void main") < source.index("Node node = chain")


def test_java_runs_when_a_jdk_is_installed():
    if cs_run.java_tools() is None:
        raise Skip("no JDK")
    outputs = out("code-sum", python="print(total([3, 4, 5]))", java="System.out.println(total(new int[]{3, 4, 5}));")
    assert outputs["java"].strip() == "12"
    assert cs_run.tokens(out("code-walk", uses=["code-node", "code-chain"])["java"]) == ["3", "2", "1"]


# ------------------------------------------------------------------------------------------------ Cambridge pseudocode (0478)

PSEUDO = {"sections": [{"blocks": [
    {"type": "code", "id": "p-max", "pseudocode": "FUNCTION Bigger(A : INTEGER, B : INTEGER) RETURNS INTEGER\n    IF A > B\n      THEN\n        RETURN A\n    ENDIF\n    RETURN B\nENDFUNCTION",
     "python": "def bigger(a, b):\n    if a > b:\n        return a\n    return b"},
    {"type": "code", "id": "p-loop", "pseudocode": "DECLARE Total, Mark : INTEGER\nTotal <- 0\nINPUT Mark\nWHILE Mark <> -1 DO\n    Total <- Total + Mark\n    INPUT Mark\nENDWHILE\nOUTPUT \"Total: \", Total",
     "python": "total = 0\nmark = int(input())\nwhile mark != -1:\n    total = total + mark\n    mark = int(input())\nprint(\"Total: \" + str(total))"},
    {"type": "code", "id": "p-arr", "pseudocode": "Sum <- 0\nFOR I <- 1 TO 4\n    Sum <- Sum + Scores[I]\nNEXT I\nOUTPUT Sum"},
    {"type": "code", "id": "p-flag", "pseudocode": "OUTPUT 3 > 2", "python": "print(3 > 2)"},
    {"type": "code", "id": "p-differ", "pseudocode": "OUTPUT 7 / 2", "python": "print(7 // 2)"},
    {"type": "code", "id": "p-negdiv", "pseudocode": "OUTPUT DIV(-7, 2), \" \", MOD(-7, 2)", "python": "print(-7 // 2, -7 % 2)"},
]}]}


def pout(truth, **extra):
    return cs_run.output(PSEUDO, {"kind": "output", "truth": truth, **extra})


def test_pseudocode_runs_with_input_and_python_agrees():
    outputs = pout("p-loop", input="12\n30\n-1")
    assert outputs["pseudocode"] == "Total: 42\n" and outputs["python"] == "Total: 42\n"
    vk.check({"kind": "output", "truth": "p-loop"}, "It prints Total: 42", outputs=outputs, mode="example")


def test_pseudocode_extra_lines_setup_and_uses():
    assert pout("p-max", pseudocode="OUTPUT Bigger(3, 9)", python="print(bigger(3, 9))")["pseudocode"].strip() == "9"
    setup = "DECLARE Scores : ARRAY[1:4] OF INTEGER\nScores[1] <- 5\nScores[2] <- 8\nScores[3] <- 1\nScores[4] <- 6"
    assert pout("p-arr", setup=setup)["pseudocode"].strip() == "20"
    fails(lambda: pout("p-arr"), ValueError)  # Scores never declared


def test_pseudocode_and_python_must_agree():
    vk.check({"kind": "output", "truth": "p-flag"}, "TRUE", outputs=pout("p-flag"), mode="choice")
    fails(lambda: vk.check({"kind": "output", "truth": "p-differ"}, "3.5", outputs=pout("p-differ"), mode="choice"), ValueError)


def test_negative_div_mod_truncate_and_python_floor_is_caught():
    # Cambridge DIV discards the fractional part (towards zero); Python's // floors, so a tab using it on a negative fails.
    assert pout("p-negdiv")["pseudocode"] == "-3 -1\n"
    fails(lambda: vk.check({"kind": "output", "truth": "p-negdiv"}, "-3 -1", outputs=pout("p-negdiv"), mode="choice"), ValueError)


def test_0478_rounding_tabs_agree_on_exact_halves():
    # ROUND rounds a half up; Python's round() rounds it to even, so the lessons' Python tabs must not use round().
    import json
    lessons = Path(__file__).resolve().parents[2] / "src/content/notes/igcse-computer-science-0478/lessons"
    if not lessons.is_dir():
        raise Skip("0478 lessons not in this checkout")
    unit = json.loads((lessons / "8-1-4.json").read_text())
    for price, grams, want in [("1.25", 1000, "0.13"), ("2.39", 180, "1.33"), ("0.57", 200, None)]:
        got = cs_run.output(unit, {"kind": "output", "truth": "code-unit-price",
                                   "setup": f"DECLARE Price : REAL\nDECLARE Grams : INTEGER\nPrice <- {price}\nGrams <- {grams}",
                                   "pythonSetup": f"price = {price}\ngrams = {grams}"})
        assert got["pseudocode"] == got["python"], (price, got)
        assert want is None or got["pseudocode"].strip() == want, (price, got)
    serves = json.loads((lessons / "7-5.json").read_text())
    got = cs_run.output(serves, {"kind": "output", "truth": "code-serves", "input": "50\n51\n52\n52\n-1"})  # mean 51.25
    assert got["pseudocode"] == got["python"] and "51.3" in got["pseudocode"], got


def test_pseudocode_selftest():
    import pseudocode
    assert pseudocode._selftest() == 0


if __name__ == "__main__":
    failed = 0
    tests = [(name, fn) for name, fn in sorted(globals().items()) if name.startswith("test_") and callable(fn)]
    for name, fn in tests:
        try:
            fn()
            print(f"PASS {name}")
        except Skip as reason:
            print(f"SKIP {name} ({reason})")
        except Exception:  # noqa: BLE001
            failed += 1
            print(f"FAIL {name}\n{traceback.format_exc()}")
    print(f"{len(tests) - failed}/{len(tests)} passed")
    sys.exit(1 if failed else 0)
