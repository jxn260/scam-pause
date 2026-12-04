import { describe, expect, it } from 'vitest';
import { buildGradePrompt, gradeCalc, gradeDecision, gradeMulti, gradeRank, gradeWriteLocal, parseClaudeGrade, scorecard, timeFactor, wordCount } from './jobsim';
import type { JobTask } from '../types';

const base = { day: 1, title: 'T', channel: 'email' as const, brief: 'b', competencies: ['siteIssues' as const] };

describe('job sim grading', () => {
  it('decision scales by best option', () => {
    const t = { ...base, id: 'a', kind: 'decision' as const, question: 'q', options: [{ text: 'a', points: 10, feedback: '' }, { text: 'b', points: 4, feedback: '' }, { text: 'c', points: 0, feedback: '' }] };
    expect(gradeDecision(t, 0)).toBe(100);
    expect(gradeDecision(t, 1)).toBe(40);
    expect(gradeDecision(t, 2)).toBe(0);
  });

  it('multi uses Jaccard', () => {
    const t = { ...base, id: 'b', kind: 'multi' as const, question: 'q', options: [true, true, false, false].map((c) => ({ text: '', correct: c, feedback: '' })) };
    expect(gradeMulti(t, [0, 1])).toBe(100);
    expect(gradeMulti(t, [0])).toBe(50);
    expect(gradeMulti(t, [0, 1, 2])).toBe(67);
    expect(gradeMulti(t, [2, 3])).toBe(0);
  });

  it('rank falls with distance', () => {
    const t = { ...base, id: 'c', kind: 'rank' as const, question: 'q', items: ['a', 'b', 'c', 'd'], explanation: '' };
    expect(gradeRank(t, ['a', 'b', 'c', 'd'])).toBe(100);
    expect(gradeRank(t, ['d', 'c', 'b', 'a'])).toBe(0);
    expect(gradeRank(t, ['b', 'a', 'c', 'd'])).toBe(75);
  });

  it('calc tolerance and half credit', () => {
    const t = { ...base, id: 'd', kind: 'calc' as const, question: 'q', answer: 90.7, unit: '%', tolerance: 0.5, workings: '' };
    expect(gradeCalc(t, 91)).toBe(100);
    expect(gradeCalc(t, 91.6)).toBe(50);
    expect(gradeCalc(t, 95)).toBe(0);
    expect(gradeCalc(t, NaN)).toBe(0);
  });

  it('local write grader checks content and length', () => {
    const checks = [
      { label: 'Names the site', anyOf: ['westlake'], points: 5 },
      { label: 'Gives an ETA', anyOf: ['/\\b(eta|by \\d|within \\d+)/'], points: 5 },
    ];
    const good = 'Hi Dana, the two stalls at Westlake are down. Our technician will be on site within 4 hours. ' + 'word '.repeat(40);
    const r = gradeWriteLocal(good, checks, 40, 150);
    expect(r.score).toBe(100);
    const bad = gradeWriteLocal('Westlake is broken. ' + 'word '.repeat(40), checks, 40, 150);
    expect(bad.score).toBe(50);
    expect(bad.feedback).toContain('Gives an ETA');
    expect(gradeWriteLocal('Westlake eta', checks, 40, 150).score).toBe(0);
    expect(wordCount('  a b  c ')).toBe(3);
  });

  it('parses and clamps Claude grades', () => {
    const rubric = [{ criterion: 'Clarity', points: 10, lookFor: '' }, { criterion: 'Accuracy', points: 10, lookFor: '' }];
    const g = parseClaudeGrade({ criteria: [{ criterion: 'clarity', points: 15, note: 'x' }, { criterion: 'Accuracy', points: 5 }], fix: 'Be specific' }, rubric)!;
    expect(g.criteria[0].points).toBe(10);
    expect(g.score).toBe(75);
    expect(g.feedback).toContain('Be specific');
    expect(parseClaudeGrade('nope', rubric)).toBeNull();
    expect(buildGradePrompt({ role: 'r', title: 't', situation: 's', prompt: 'p', deliverable: 'host_email', minWords: 1, maxWords: 2, rubric, answer: 'a' })).toContain('Clarity (10 pts)');
  });

  it('time factor', () => {
    expect(timeFactor(300, 5)).toBe(1);
    expect(timeFactor(500, 5)).toBe(0.9);
    expect(timeFactor(1000, 5)).toBe(0.8);
    expect(timeFactor(undefined, 5)).toBe(1);
  });

  it('scorecard verdicts', () => {
    const tasks: JobTask[] = [
      { ...base, id: 't1', kind: 'calc', question: '', answer: 1, unit: '', tolerance: 0, workings: '' },
      { ...base, id: 't2', day: 2, competencies: ['spanish'], kind: 'calc', question: '', answer: 1, unit: '', tolerance: 0, workings: '' },
    ];
    const a = (score: number) => ({ answer: 1, score, gradedBy: 'auto' as const, at: '' });
    expect(scorecard(tasks, { t1: a(100) }).verdict).toBe('incomplete');
    expect(scorecard(tasks, { t1: a(100) }).overall).toBe(50);
    expect(scorecard(tasks, { t1: a(90), t2: a(72) }).verdict).toBe('ready');
    const almost = scorecard(tasks, { t1: a(90), t2: a(60) });
    expect(almost.verdict).toBe('almost');
    expect(almost.gaps).toEqual(['spanish']);
    expect(scorecard(tasks, { t1: a(30), t2: a(20) }).verdict).toBe('not_yet');
  });
});
