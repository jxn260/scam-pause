// Claude-powered grading inside the claude.ai viewer, with the offline rubric grader as a fallback.
import { capability, type SampleFn } from '../platform';
import { buildGradePrompt, gradeWriteLocal, parseClaudeGrade, type CriterionResult, type GradeRequest } from './jobsim';
import type { LocalCheck, WriteRubricItem } from '../types';

export interface GradeResult {
  score: number;
  criteria: CriterionResult[];
  feedback: string;
  gradedBy: 'claude' | 'rubric';
  note?: string;
}

let disabled = false; // set after a permanent refusal (not_granted etc.) so we stop asking this visit
const PERMANENT = new Set(['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed']);

export async function aiAvailable(): Promise<boolean> {
  if (disabled) return false;
  return (await capability<SampleFn>('sample')) !== null;
}

function errorNote(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  if (PERMANENT.has(code)) disabled = true;
  if (code === 'not_granted') return 'Claude grading was not allowed, so the built-in rubric graded this.';
  if (code === 'rate_limited') return 'Claude is busy or you hit a usage limit. The built-in rubric graded this; try Claude again later.';
  if (code === 'cancelled') return 'Stopped.';
  return 'Claude could not grade this right now, so the built-in rubric did.';
}

/** Grade with Claude if possible, else with keyword checks. Never throws. */
export async function gradeWritten(req: GradeRequest, localChecks: LocalCheck[], signal?: AbortSignal): Promise<GradeResult> {
  const local = (): GradeResult => ({ ...gradeWriteLocal(req.answer, localChecks, req.minWords, req.maxWords), gradedBy: 'rubric' });
  const sample = disabled ? null : await capability<SampleFn>('sample');
  if (!sample?.json) return local();
  try {
    const raw = await sample.json(buildGradePrompt(req), { signal, modelTier: 'default' });
    const g = parseClaudeGrade(raw, req.rubric);
    if (!g) return { ...local(), note: 'Claude replied in an unexpected format, so the built-in rubric graded this.' };
    return { ...g, gradedBy: 'claude' };
  } catch (e) {
    return { ...local(), note: errorNote(e) };
  }
}

/** The rubric used to grade spoken or typed interview answers. */
export const INTERVIEW_RUBRIC: WriteRubricItem[] = [
  { criterion: 'Answers the question asked', points: 20, lookFor: 'Directly addresses this question in the first sentence or two; no drifting.' },
  { criterion: 'Structure', points: 20, lookFor: 'Clear STAR (situation, task, action, result) for behavioral questions, or a clear framework for situational or technical ones.' },
  { criterion: 'Specific evidence and numbers', points: 20, lookFor: 'Concrete examples with real figures (accounts, dollars, days, percentages) rather than generalities.' },
  { criterion: 'Hits what the interviewer listens for', points: 25, lookFor: 'Covers the listed signals for this question.' },
  { criterion: 'Concise and confident', points: 15, lookFor: 'About 150 to 300 words spoken; owns decisions with "I"; ends on the result or the lesson.' },
];

export function interviewRequest(q: { question: string; strongAnswer: string; lookFor: string[] }, answer: string): GradeRequest {
  return {
    role: 'Market Asset Manager, EV Charging (property, host, vendor and site operations for a regional charging network)',
    title: 'Interview question',
    situation: `A hiring-panel interview. The interviewer listens for:\n- ${q.lookFor.join('\n- ')}`,
    prompt: q.question,
    deliverable: 'spoken interview answer (transcribed)',
    minWords: 80,
    maxWords: 350,
    rubric: INTERVIEW_RUBRIC.map((r) => (r.criterion === 'Hits what the interviewer listens for' ? { ...r, lookFor: q.lookFor.join('; ') } : r)),
    modelAnswer: q.strongAnswer,
    answer,
  };
}
