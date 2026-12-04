"""Print `true` if two algebraic answers are equal, else `false`.

Usage: /tmp/venv-pp/bin/python scripts/predicted-papers/sympy_equal.py "<expected>" "<got>"
Accepts SymPy syntax and student-style input (27x^12y^6, 2(x+3), \\frac{a}{b}). An equation "y = ..." compares right-hand sides.
"""
import re
import sys

from sympy import simplify
from sympy.parsing.sympy_parser import (convert_xor, implicit_multiplication_application, parse_expr,
                                        standard_transformations)

TRANSFORMS = standard_transformations + (implicit_multiplication_application, convert_xor)


def clean(text: str) -> str:
    s = text.strip().replace('$', '').replace('−', '-').replace('×', '*').replace('\\times', '*').replace('\\cdot', '*')
    s = re.sub(r'\\(?:mathbf|boldsymbol|bm|vec|overrightarrow|underline)\{([^{}]*)\}', r'\1', s)
    for _ in range(3):
        s = re.sub(r'\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}', r'((\1)/(\2))', s)
        s = re.sub(r'\\sqrt\{([^{}]*)\}', r'sqrt(\1)', s)
    s = s.replace('{', '(').replace('}', ')').replace('\\pi', 'pi').replace('π', 'pi')
    if '=' in s:
        s = s.split('=')[-1]
    return s


def main() -> None:
    a, b = (parse_expr(clean(arg), transformations=TRANSFORMS) for arg in sys.argv[1:3])
    print('true' if simplify(a - b) == 0 else 'false')


if __name__ == '__main__':
    main()
