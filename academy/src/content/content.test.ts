// Validates every content file, so you can edit JSON under src/content/ and catch mistakes with `npm test`.
import { describe, expect, it } from 'vitest';
import competencies from './competencies.json';
import baseCards from './flashcards.json';
import baseQuestions from './questions.json';
import stories from './stories.json';
import plan from './plan.json';
import spanish from './spanish.json';
import type { Flashcard, InterviewQuestion, JobSim, Module } from '../types';
import { roleplayScore } from '../lib/quiz';

const extraCards = Object.values(import.meta.glob<Flashcard[]>('./extra/flashcards-*.json', { eager: true, import: 'default' })).flat();
const extraQs = Object.values(import.meta.glob<InterviewQuestion[]>('./extra/questions-*.json', { eager: true, import: 'default' })).flat();
const flashcards = [...(baseCards as Flashcard[]), ...extraCards];
const questions = [...(baseQuestions as InterviewQuestion[]), ...extraQs];
const jobFiles = Object.values(import.meta.glob<JobSim>('./jobsim.json', { eager: true, import: 'default' }));
const modules: Module[] = Object.values(import.meta.glob<Module>('./modules/*.json', { eager: true, import: 'default' }));
const compIds = new Set(competencies.map((c) => c.id));
const lessonIds = new Set(modules.flatMap((m) => m.lessons.map((l) => l.id)));

describe('modules and lessons', () => {
  it('has numbered modules starting at 1 with no gaps', () => {
    const nums = modules.map((m) => m.number).sort((a, b) => a - b);
    expect(nums.slice(0, 5)).toEqual([1, 2, 3, 4, 5]);
    nums.forEach((n, i) => expect(n).toBe(i + 1));
    for (const m of modules) {
      expect(m.title && m.description, m.id).toBeTruthy();
      expect(m.lessons.length, m.id).toBeGreaterThan(0);
    }
  });
  it('every lesson is complete and every check is answerable', () => {
    for (const l of modules.flatMap((m) => m.lessons)) {
      expect(l.sections.length, l.id).toBeGreaterThan(0);
      expect(l.minutes, l.id).toBeGreaterThanOrEqual(5);
      expect(l.minutes, l.id).toBeLessThanOrEqual(10);
      expect(l.interviewNote, l.id).toBeTruthy();
      expect(l.check.length, l.id).toBeGreaterThanOrEqual(2);
      l.competencies.forEach((c) => expect(compIds.has(c), `${l.id} ${c}`).toBe(true));
      for (const q of l.check) {
        if (q.type === 'order') expect(q.items.length, l.id).toBeGreaterThanOrEqual(3);
        else expect(q.answer >= 0 && q.answer < q.options.length, `${l.id}: ${q.prompt}`).toBe(true);
      }
    }
  });
  it('every Module 2 lesson has an experience map', () => {
    for (const l of modules.find((m) => m.id === 'm2')!.lessons) expect(l.experienceMap, l.id).toBeTruthy();
  });
  it('lesson ids are unique', () => {
    const ids = modules.flatMap((m) => m.lessons.map((l) => l.id));
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('interview, cards, plan, spanish', () => {
  it('has 40+ questions of every type with valid competencies', () => {
    expect(questions.length).toBeGreaterThanOrEqual(40);
    for (const t of ['behavioral', 'situational', 'technical', 'property']) expect(questions.some((q) => q.type === t)).toBe(true);
    questions.forEach((q) => q.competencies.forEach((c) => expect(compIds.has(c), q.id).toBe(true)));
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length);
  });
  it('stories and flashcards reference valid competencies', () => {
    stories.forEach((s) => s.competencies.forEach((c) => expect(compIds.has(c), s.id).toBe(true)));
    flashcards.forEach((f) => expect(compIds.has(f.competency), f.id).toBe(true));
    expect(new Set(flashcards.map((f) => f.id)).size).toBe(flashcards.length);
  });
  it('the study plan has 14 days of 20 to 30 minutes, with valid refs', () => {
    expect(plan).toHaveLength(14);
    const simIds = new Set(['tickets', 'sitevisit', 'rfp', 'budget', 'portfolio', 'case']);
    for (const d of plan) {
      const mins = d.tasks.reduce((s, t) => s + t.minutes, 0);
      expect(mins, `day ${d.day}`).toBeGreaterThanOrEqual(20);
      expect(mins, `day ${d.day}`).toBeLessThanOrEqual(35);
      for (const t of d.tasks) {
        if (t.kind === 'lesson') expect(lessonIds.has(t.ref), t.ref).toBe(true);
        if (t.kind === 'sim') expect(simIds.has(t.ref), t.ref).toBe(true);
      }
    }
    expect(plan.filter((d) => d.tasks.some((t) => t.kind === 'case')).map((d) => d.day)).toEqual([5, 10, 14]);
  });
  it('role-plays have exactly one correct option per choice turn', () => {
    for (const r of spanish.roleplays) {
      for (const t of r.turns) if (t.speaker === 'you') expect(t.options!.filter((o) => o.correct).length, r.id).toBe(1);
    }
    expect(spanish.glossary.length).toBeGreaterThanOrEqual(50);
    expect(roleplayScore([{ firstTry: true }, { firstTry: false }])).toBe(50);
    expect(roleplayScore([])).toBe(0);
  });
});

describe('job simulation', () => {
  it('every task is gradable and well-formed', () => {
    for (const sim of jobFiles) {
      const ids = sim.tasks.map((t) => t.id);
      expect(new Set(ids).size).toBe(ids.length);
      const days = new Set(sim.days.map((d) => d.day));
      expect(sim.tasks.length).toBeGreaterThanOrEqual(20);
      for (const t of sim.tasks) {
        expect(days.has(t.day), t.id).toBe(true);
        expect(t.brief && t.title, t.id).toBeTruthy();
        t.competencies.forEach((c) => expect(compIds.has(c), `${t.id} ${c}`).toBe(true));
        if (t.kind === 'decision') expect(Math.max(...t.options.map((o) => o.points)), t.id).toBeGreaterThan(0);
        if (t.kind === 'multi') expect(t.options.some((o) => o.correct), t.id).toBe(true);
        if (t.kind === 'rank') expect(new Set(t.items).size, t.id).toBe(t.items.length);
        if (t.kind === 'calc') expect(Number.isFinite(t.answer) && t.tolerance >= 0, t.id).toBe(true);
        if (t.kind === 'write') {
          expect(t.rubric.length, t.id).toBeGreaterThan(0);
          expect(t.localChecks.length, t.id).toBeGreaterThan(0);
          expect(t.minWords < t.maxWords, t.id).toBe(true);
          expect(t.modelAnswer.length, t.id).toBeGreaterThan(50);
        }
      }
    }
  });
});

import coverage from './coverage.json';
describe('coverage map', () => {
  it('references real lessons, sims and competencies', () => {
    const simIds = new Set(['tickets', 'sitevisit', 'rfp', 'budget', 'portfolio', 'case']);
    for (const i of coverage.items) {
      i.lessons.forEach((l) => expect(lessonIds.has(l), l).toBe(true));
      i.sims.forEach((s) => expect(simIds.has(s), s).toBe(true));
      i.competencies.forEach((c) => expect(compIds.has(c), c).toBe(true));
    }
  });
});
