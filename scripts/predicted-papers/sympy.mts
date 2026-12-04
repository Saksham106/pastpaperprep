/** SymPy equality for expression answers (scripts/predicted-papers/sympy_equal.py). PP_PYTHON points at a venv with sympy. */
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const PYTHON = process.env.PP_PYTHON ?? '/tmp/venv-pp/bin/python';
const script = path.join(import.meta.dirname, 'sympy_equal.py');
export const sympyEqual = (a: string, b: string) => spawnSync(PYTHON, ['-I', script, a, b], { encoding: 'utf8' }).stdout.trim() === 'true';
