#!/usr/bin/env python3
"""Run check-math.py over every lesson of every course (CI's notes-math job).

Usage: check-all-math.py [--jobs N] [--shard I/N] [course ...]      (default: every course, one process per CPU)
--shard 1/2 checks every other lesson and 2/2 the rest, so runners can share the work.

SymPy and its LaTeX parser take longer to load than most lessons take to check, so they are loaded once here and every
lesson then runs in its own forked child. A child starts from this process's clean state and exits after one lesson,
so nothing (SymPy's caches, a sidecar's globals) carries from one lesson to the next, exactly as with one
`python check-math.py` per lesson. Logs are printed in course and file order; the exit status is 1 if any lesson fails,
crashes, or a course has no lessons.
"""
import argparse
import contextlib
import importlib.util
import io
import multiprocessing
import os
import sys
import traceback
from multiprocessing.connection import wait
from pathlib import Path

HERE = Path(__file__).resolve().parent
NOTES = HERE.parents[1] / "src" / "content" / "notes"

spec = importlib.util.spec_from_file_location("check_math", HERE / "check-math.py")
check_math = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check_math)

# Started before the rest: this lesson alone takes ~2 minutes (the next slowest ~20 s), so started late it is all that a
# runner still waits for. Only the order of work changes; logs keep course and file order.
SLOWEST = {("ib-math-ai", "1.13")}


def warm_parser():
    """Load the LaTeX grammar and fill the parser's lookahead tables, which only record how the fixed grammar reads."""
    from sympy.parsing.latex import parse_latex

    for tex in (r"\frac{1}{2} x^{2} + \sqrt{x} - 3", r"\int_{0}^{3} x \sin(2x) dx", r"\log_{10}(x) \times \ln(y)", r"x \leq -1.5", r"e^{-2x} \cdot \cos(\pi)"):
        parse_latex(tex)


def child(course, item, sender):
    out = io.StringIO()
    code = 1
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        try:
            sys.argv = ["check-math.py", "--course", course, item]
            code = check_math.main()
        except SystemExit as error:
            code = error.code if isinstance(error.code, int) else 1
            print(error)
        except BaseException:  # noqa: BLE001 - a crash is a failed lesson, with its traceback in the log
            traceback.print_exc()
    sender.send((out.getvalue(), code))
    sender.close()


def start(lesson):
    receiver, sender = FORK.Pipe(duplex=False)
    process = FORK.Process(target=child, args=(*lesson, sender))
    process.start()
    sender.close()  # the child holds the only writing end, so its death reads as end-of-file
    return receiver, process


def finish(receiver, process):
    try:
        text, code = receiver.recv()
    except EOFError:
        text, code = "", 1
    receiver.close()
    process.join()
    if process.exitcode != 0:
        text, code = f"{text}FAIL the checker died (exit {process.exitcode})\n", 1
    return text, code


def run(lessons, jobs):
    """{lesson: (log, exit code)}. This process stays single-threaded, so forking it is safe."""
    results, running = {}, {}
    queue = sorted(reversed(lessons), key=SLOWEST.__contains__)  # taken from the end
    while queue or running:
        while queue and len(running) < jobs:
            lesson = queue.pop()
            receiver, process = start(lesson)
            running[receiver] = (lesson, process)
        for receiver in wait(list(running)):
            lesson, process = running.pop(receiver)
            results[lesson] = finish(receiver, process)
    return results


def shard(text):
    index, _, count = text.partition("/")
    if not (index.isdigit() and count.isdigit() and 1 <= int(index) <= int(count)):
        raise argparse.ArgumentTypeError("use I/N, such as 1/2")
    return int(index), int(count)


def main():
    parser = argparse.ArgumentParser(description="Check the maths of every lesson of every course.")
    parser.add_argument("courses", nargs="*")
    parser.add_argument("--jobs", type=int, default=os.cpu_count() or 1)
    parser.add_argument("--shard", type=shard, default=(1, 1), metavar="I/N")
    args = parser.parse_args()
    courses = args.courses or sorted(path.parent.name for path in NOTES.glob("*/course.json"))
    if not courses:
        print("No courses found")
        return 1
    lessons, empty = [], []
    for course in courses:
        check_math.use_course(course)  # sets check_math.LESSONS, honouring AA_NOTES_LESSONS_DIR like the checker does
        items = sorted(path.stem.replace("-", ".") for path in check_math.LESSONS.glob("*.json"))
        lessons += [(course, item) for item in items]
        if not items:
            empty.append(course)
    index, count = args.shard
    lessons = lessons[index - 1 :: count]
    warm_parser()
    results = run(lessons, max(1, args.jobs))
    failed = []
    for lesson in lessons:
        text, code = results[lesson]
        print(f"== {lesson[0]} {lesson[1]}\n{text}exit {code}")
        if code != 0 or any(line.startswith("FAIL") for line in text.splitlines()):
            failed.append(" ".join(lesson))
    for course in empty:
        print(f"No lessons for {course}")
    if failed:
        print("Lessons with a failure:", *failed, sep="\n")
    print(f"{len(lessons)} lessons in {len(courses)} courses checked{f' (shard {index}/{count})' if count > 1 else ''}, {len(failed)} failed")
    return 1 if failed or empty else 0


if __name__ == "__main__":
    FORK = multiprocessing.get_context("fork")
    sys.exit(main())
