import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { BankRow } from './bank-source';
import { answersAgree, type SolverAnswer } from './compare';
import { originality } from './originality';
import { questionStamp, slotStamp } from './stamps';
import type { AnswerSpec, Board, PredictedQuestion } from './types';

export type Disagreement = { label: string; expected: string; got: string };
export type QuestionReport = {
  number: number;
  passed: boolean;
  agreed: boolean;
  disagreements: Disagreement[];
  /** Parts settled by a reviewer's recorded verdict (solve/qNN.manual.json) because the answer is worded, not computed. */
  manual: string[];
  solveRounds: number;
  audit: 'pass' | 'fix' | 'missing';
  auditRounds: number;
  originality: { score: number; closestId: string; reasons: string[] };
  problems: string[];
};
export type GateReport = { pass: boolean; questions: QuestionReport[] };

/** solve/qNN.answers.json: the solver copies packetId from its packet, tying the answers to the question it saw. */
type SolvedFile = { packetId: string; answers: SolverAnswer[] };
/** solve/qNN.manual.json: a reviewer's verdict on a worded answer, valid only for the packet it was made on. */
type ManualVerdict = { label: string; verdict: 'agree' | 'disagree'; note: string; packetId: string };
const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const expectedText = (a: AnswerSpec) => (a.kind === 'number' ? String(a.value) : a.kind === 'set' ? a.values.join(', ') : 'value' in a ? a.value : a.kind);
/** Earlier rounds are kept as qNN.<kind>.r1.json, r2…; the round count is those plus the current file. */
const rounds = (dir: string, nn: string, kind: string) => (existsSync(dir) ? readdirSync(dir).filter(f => new RegExp(`^${nn}\\.${kind}\\.r\\d+\\.json$`).test(f)).length : 0) + 1;

/** Checks every slot of a run: the blind solve agrees with the scheme, the audit passed, the question is original and its marks fit the slot. */
export function runGate(runDir: string, rows: BankRow[], sympyEqual: (expected: string, got: string) => boolean): GateReport {
  const { slots, meta } = readJson<{ slots: { position: number; marks: number }[]; meta: { board: Board } }>(path.join(runDir, 'blueprint.json'));
  const questions = slots.map((slot): QuestionReport => {
    const nn = `q${String(slot.position).padStart(2, '0')}`;
    const problems: string[] = [];
    const report: QuestionReport = { number: slot.position, passed: false, agreed: false, disagreements: [], manual: [], solveRounds: 0, audit: 'missing', auditRounds: 0, originality: { score: 0, closestId: '', reasons: [] }, problems };
    const qFile = path.join(runDir, 'slots', `${nn}.json`);
    if (!existsSync(qFile)) { problems.push(`missing slots/${nn}.json`); return report; }
    const slotText = readFileSync(qFile, 'utf8');
    const q = JSON.parse(slotText) as PredictedQuestion;
    if (q.marks !== slot.marks) problems.push(`marks ${q.marks} != slot ${slot.marks}`);
    if (q.parts.reduce((s, p) => s + p.marks, 0) !== q.marks) problems.push('part marks do not add up');
    const png = path.join(runDir, 'diagrams', `${nn}.png`);
    const packetId = questionStamp(q, existsSync(png) ? readFileSync(png) : null);

    const aFile = path.join(runDir, 'solve', `${nn}.answers.json`);
    if (!existsSync(aFile)) problems.push(`missing solve/${nn}.answers.json`);
    else {
      report.solveRounds = rounds(path.join(runDir, 'solve'), nn, 'answers');
      const solved = readJson<SolvedFile | SolverAnswer[]>(aFile);
      if (Array.isArray(solved) || solved.packetId !== packetId) problems.push('stale solve: the question or diagram changed after this solve (or it has no packetId)');
      const answers = Array.isArray(solved) ? solved : solved.answers;
      const mFile = path.join(runDir, 'solve', `${nn}.manual.json`);
      const manual = existsSync(mFile) ? readJson<ManualVerdict[]>(mFile).filter(m => m.packetId === packetId) : [];
      for (const part of q.parts) {
        if (manual.some(m => m.label === part.label && m.verdict === 'agree')) { report.manual.push(part.label); continue; }
        const got = answers.find(a => a.label === part.label)?.answer;
        const verdict = got === undefined ? 'disagree' : answersAgree(part.answer, got, meta.board);
        const ok = verdict === 'agree' || verdict === 'not-checkable' || (verdict === 'needs-sympy' && part.answer.kind === 'expression' && sympyEqual(part.answer.value, got!));
        if (!ok) report.disagreements.push({ label: part.label, expected: expectedText(part.answer), got: got ?? '(no answer)' });
      }
      report.agreed = report.disagreements.length === 0;
    }

    const auditFile = path.join(runDir, 'audit', `${nn}.json`);
    if (!existsSync(auditFile)) problems.push(`missing audit/${nn}.json`);
    else {
      const audited = readJson<{ verdict: 'pass' | 'fix'; slotId?: string }>(auditFile);
      report.audit = audited.verdict;
      report.auditRounds = rounds(path.join(runDir, 'audit'), nn, 'audit');
      if (audited.slotId !== slotStamp(slotText)) problems.push('stale audit: the slot changed after this audit (or it has no slotId)');
    }

    report.originality = originality(q, rows);
    if (report.originality.reasons.length) problems.push(`originality: ${report.originality.reasons.join(', ')} (closest ${report.originality.closestId}, ${report.originality.score})`);
    report.passed = problems.length === 0 && report.agreed && report.audit === 'pass';
    return report;
  });
  return { pass: questions.every(q => q.passed), questions };
}
