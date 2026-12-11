"""Run a lesson's code blocks for verify kind `output` (IB Computer Science, IGCSE Computer Science 0478) and return what
they print.

A code block holds `python` and `java` (the exam's two versions of one program), `sql`, or Cambridge `pseudocode` alone or
with a `python` version (IGCSE 0478; pseudocode.py runs it). A verify block
{ kind: "output", truth: "<code block id>", python?: "...", java?: "...", setup?: "..." } adds the question's own lines:
  python / java  statements run after the block's code (calls such as print(search(names, "Ola")));
  uses           ids of earlier code blocks in this lesson run first, in order (a class or helper shown once, so
                 later blocks needn't repeat it). In Java each block keeps its own form: class declarations go beside
                 Main, static methods inside it, statements in main() before the verify's java lines.
  setup          SQL that builds the tables the question shows (CREATE TABLE ... ; INSERT ...); for a pseudocode block,
                 pseudocode run before the block (data the question gives, such as an array's contents).
  pseudocode     (pseudocode blocks) pseudocode lines run after the block, like python / java.
  pythonSetup    (pseudocode blocks with a python version) Python run before the block, the same data as `setup`.
  input          (pseudocode blocks) the values INPUT reads (and Python's input()), one per line.
A pseudocode block with a python version must print the same in both (line by line).

Python runs in a fresh `python3 -I` process in an empty temporary folder (10 s limit).
Java (when a working JDK is on PATH or JAVA_HOME) is compiled and run the same way, wrapped as the exam prints it:
  - code with `static void main` is a whole program and runs as written;
  - code whose top-level lines declare classes or static methods goes inside / beside a Main class whose main() runs
    the verify's java lines;
  - anything else is a run of statements placed in main(), before the verify's java lines.
  java.util.* and java.io.* are imported. Without a JDK the Java side is reported as not run (JAVA_MISSING).
SQL runs in an in-memory SQLite database: setup, then the code; the rows of the last statement that returns rows are
printed one per line, columns separated by spaces. SQLite spells AVERAGE as AVG; write AVG in lesson code.

output(lesson, verify) -> {"python": text, "java": text | None} or {"sql": text}. Errors (a crash, a timeout, a
compile error) raise ValueError with the program's message, so the gate fails on code that does not run.
"""
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
from functools import lru_cache

JAVA_MISSING = "java not run: no working JDK (install one, e.g. brew install openjdk, or set JAVA_HOME)"
TIMEOUT = 10


def code_blocks(lesson):
    return {block["id"]: block for section in lesson.get("sections", []) for block in section.get("blocks", []) if block.get("type") == "code"}


def _run(argv, cwd, timeout=TIMEOUT, stdin=None):
    try:
        done = subprocess.run(argv, cwd=cwd, input=stdin if stdin is not None else "", capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired as error:
        raise ValueError(f"{argv[0]} timed out after {timeout} s (an infinite loop?)") from error
    if done.returncode != 0:
        raise ValueError(f"{os.path.basename(argv[0])} failed: {(done.stderr or done.stdout).strip()[-600:]}")
    return done.stdout


def run_python(code, extra="", setup="", stdin=None):
    with tempfile.TemporaryDirectory(prefix="notes-py-") as folder:
        path = os.path.join(folder, "main.py")
        with open(path, "w") as handle:
            handle.write((setup.rstrip() + "\n" if setup else "") + code.rstrip() + "\n" + (extra.rstrip() + "\n" if extra else ""))
        return _run([sys.executable, "-I", path], folder, stdin=stdin)


@lru_cache(maxsize=1)
def java_tools():
    """(javac, java) that actually run here, or None."""
    home = os.environ.get("JAVA_HOME")
    candidates = [(os.path.join(home, "bin", "javac"), os.path.join(home, "bin", "java"))] if home else []
    candidates.append((shutil.which("javac"), shutil.which("java")))
    for brew in ("/opt/homebrew/opt/openjdk/bin", "/usr/local/opt/openjdk/bin"):
        candidates.append((os.path.join(brew, "javac"), os.path.join(brew, "java")))
    for javac, java in candidates:
        if not javac or not java or not os.path.exists(javac):
            continue
        try:
            if subprocess.run([javac, "-version"], capture_output=True, timeout=20).returncode == 0:
                return javac, java
        except (OSError, subprocess.TimeoutExpired):
            continue
    return None


TOP_DECLARATION = re.compile(r"^(?:(?:public|private|protected|abstract|final|static)\s+)*(?:class|interface|enum|record)\s+\w+", re.M)
STATIC_MEMBER = re.compile(r"^(?:(?:public|private|protected|final)\s+)*static\s+", re.M)


def java_source(code, extra=""):
    """The Java file the gate compiles (see the module docstring); the class to run is Main unless the code has main()."""
    header = "import java.util.*;\nimport java.io.*;\n\n"
    body = extra.strip()
    if re.search(r"static\s+void\s+main\s*\(", code):
        main = re.search(r"(?:public\s+)?(?:final\s+)?class\s+(\w+)[^{]*\{[^}]*?static\s+void\s+main", code, re.S)
        return header + code.replace("public class", "class"), (main.group(1) if main else "Main")
    if TOP_DECLARATION.search(code):
        return header + re.sub(r"^public\s+(?=(?:abstract\s+|final\s+)*(?:class|interface|enum|record)\b)", "", code, flags=re.M) + f"\n\nclass Main {{\n    public static void main(String[] args) throws Exception {{\n{_indent(body, 8)}\n    }}\n}}\n", "Main"
    if STATIC_MEMBER.search(code):
        return header + f"class Main {{\n{_indent(code, 4)}\n\n    public static void main(String[] args) throws Exception {{\n{_indent(body, 8)}\n    }}\n}}\n", "Main"
    return header + f"class Main {{\n    public static void main(String[] args) throws Exception {{\n{_indent(code, 8)}\n{_indent(body, 8)}\n    }}\n}}\n", "Main"


def java_combined(codes, extra=""):
    """java_source for several blocks run together (verify `uses`): classes beside Main, static methods in it,
    statements in main(). A single block, or any block with its own main(), goes through java_source as written."""
    if len(codes) == 1 or any(re.search(r"static\s+void\s+main\s*\(", code) for code in codes):
        return java_source("\n\n".join(codes), extra)
    header = "import java.util.*;\nimport java.io.*;\n\n"
    classes = [re.sub(r"^public\s+(?=(?:abstract\s+|final\s+)*(?:class|interface|enum|record)\b)", "", code, flags=re.M) for code in codes if TOP_DECLARATION.search(code)]
    statics = [code for code in codes if not TOP_DECLARATION.search(code) and STATIC_MEMBER.search(code)]
    statements = [code for code in codes if not TOP_DECLARATION.search(code) and not STATIC_MEMBER.search(code)] + ([extra.strip()] if extra.strip() else [])
    body = "\n\n".join(_indent(code, 4) for code in statics)
    main = "\n".join(_indent(code, 8) for code in statements)
    return header + "\n\n".join(classes) + ("\n\n" if classes else "") + f"class Main {{\n{body}\n\n    public static void main(String[] args) throws Exception {{\n{main}\n    }}\n}}\n", "Main"


def _indent(text, n):
    return "\n".join((" " * n + line) if line.strip() else "" for line in text.splitlines())


def run_java(code, extra=""):
    """`code` is one block's Java, or a list of blocks run together (verify `uses`)."""
    tools = java_tools()
    if tools is None:
        return None
    javac, java = tools
    source, main = java_combined(code, extra) if isinstance(code, list) else java_source(code, extra)
    with tempfile.TemporaryDirectory(prefix="notes-java-") as folder:
        with open(os.path.join(folder, "Main.java"), "w") as handle:
            handle.write(source)
        _run([javac, "-nowarn", "-d", folder, "Main.java"], folder, timeout=60)
        return _run([java, "-cp", folder, main], folder)


def run_sql(code, setup=""):
    db = sqlite3.connect(":memory:")
    try:
        if setup:
            db.executescript(setup)
        rows = None
        for statement in [part for part in code.split(";") if part.strip()]:
            cursor = db.execute(statement)
            if cursor.description is not None:
                rows = cursor.fetchall()
        db.commit()
    except sqlite3.Error as error:
        raise ValueError(f"SQL failed: {error}") from error
    finally:
        db.close()
    if rows is None:
        raise ValueError("the SQL returns no rows (an output check needs a SELECT)")
    return "\n".join(" ".join("NULL" if value is None else str(value) for value in row) for row in rows) + ("\n" if rows else "")


def output(lesson, verify):
    block = code_blocks(lesson).get(verify["truth"])
    if block is None:
        raise ValueError(f"no code block {verify['truth']!r} in this lesson")
    blocks = code_blocks(lesson)
    used = []
    for ref in verify.get("uses", []):
        if ref not in blocks:
            raise ValueError(f"uses: no code block {ref!r} in this lesson")
        used.append(blocks[ref])
    if block.get("pseudocode") is not None:
        import pseudocode
        stdin = verify.get("input", "")
        if stdin and not stdin.endswith("\n"):
            stdin += "\n"
        out = {"pseudocode": pseudocode.run("\n".join([b["pseudocode"].rstrip() for b in used] + [block["pseudocode"]]), verify.get("setup", ""), verify.get("pseudocode", ""), stdin)}
        if block.get("python") is not None:
            python = "\n\n".join([b["python"].rstrip() for b in used] + [block["python"]])
            out["python"] = run_python(python, verify.get("python", ""), verify.get("pythonSetup", ""), stdin)
        return out
    if block.get("sql") is not None:
        if used:
            raise ValueError("uses is for Python/Java blocks; SQL takes setup")
        return {"sql": run_sql(block["sql"], verify.get("setup", ""))}
    python = "\n\n".join([b["python"].rstrip() for b in used] + [block["python"]])
    java = [b["java"] for b in used] + [block["java"]] if used else block["java"]
    return {"python": run_python(python, verify.get("python", "")), "java": run_java(java, verify.get("java", ""))}


# ------------------------------------------------------------------------------------------------ comparing output

def tokens(text):
    """Output or answer text as comparable tokens: maths dollars, backticks and TeX spacing dropped; split on white space
    and commas; sentence punctuation at a token's end dropped; True/False compared case-blind (Python vs Java)."""
    text = str(text).replace("$", " ").replace("`", " ").replace("\\,", " ").replace("\\;", " ").replace("\\ ", " ")
    text = re.sub(r"\\text\{([^{}]*)\}", r"\1", text)
    out = []
    for raw in re.split(r"[\s,]+", text):
        token = raw.strip().rstrip(".;:").strip("“”\"'")
        if not token:
            continue
        out.append(token.lower() if token.lower() in ("true", "false") else token)
    return out


def lines(text):
    """Printed output as its lines, for comparing the Python and Java runs: Windows line ends read as \\n and one final
    newline dropped; every other line break and space kept (two lines never equal one, a padded line never equals a
    trimmed one). Only true/false as whole words compare case-blind, since Python, Java and pseudocode spell them differently."""
    text = str(text).replace("\r\n", "\n")
    if text.endswith("\n"):
        text = text[:-1]
    return [re.sub(r"\b(?:true|false)\b", lambda m: m.group(0).lower(), line, flags=re.I) for line in text.split("\n")]


def contains_run(haystack, needle):
    if not needle:
        return False
    return any(haystack[i:i + len(needle)] == needle for i in range(len(haystack) - len(needle) + 1))
