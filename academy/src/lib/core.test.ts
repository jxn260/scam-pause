import { describe, expect, it } from 'vitest';
import { addXp, emptyProgress, exportProgress, importProgress, recordLesson, recordSim, touchStreak, displayStreak, loadProgress } from './progress';
import { reviewCard, dueCards, mastery, addDays } from './flashcards';
import { computeReadiness, type Activity } from './readiness';
import { scoreOrder, checkScore } from './quiz';
import { currentPlanDay } from './plan';
import { buildActivities, storyCoverage } from './activities';
import type { Competency } from '../types';

describe('progress', () => {
  it('builds streaks on consecutive days and resets after a gap', () => {
    let p = emptyProgress();
    p = touchStreak(p, '2026-01-01');
    p = touchStreak(p, '2026-01-02');
    p = touchStreak(p, '2026-01-02');
    expect(p.streak.current).toBe(2);
    p = touchStreak(p, '2026-01-05');
    expect(p.streak.current).toBe(1);
    expect(p.streak.best).toBe(2);
    expect(displayStreak(p, '2026-01-06')).toBe(1);
    expect(displayStreak(p, '2026-01-08')).toBe(0);
  });

  it('awards XP and keeps the best lesson and sim scores', () => {
    let p = emptyProgress();
    p = recordLesson(p, 'm1-l1', 60, '2026-01-01');
    p = recordLesson(p, 'm1-l1', 40, '2026-01-01');
    expect(p.lessons['m1-l1'].checkScore).toBe(60);
    p = recordSim(p, 'tickets', 70, '2026-01-01');
    p = recordSim(p, 'tickets', 55, '2026-01-01');
    expect(p.sims.tickets.best).toBe(70);
    expect(p.sims.tickets.runs).toHaveLength(2);
    expect(p.xp).toBeGreaterThan(0);
    expect(addXp(p, -5, '2026-01-01').xp).toBe(p.xp);
  });

  it('round-trips export and import, and rejects junk', () => {
    const p = recordLesson(emptyProgress(), 'm2-l1', 100, '2026-01-01');
    const back = importProgress(exportProgress(p));
    expect(back.lessons['m2-l1'].checkScore).toBe(100);
    expect(() => importProgress('not json')).toThrow();
    expect(() => importProgress('{"foo":1}')).toThrow();
  });

  it('migrates partial saves and survives a bad localStorage value', () => {
    const back = importProgress(JSON.stringify({ version: 1, xp: 5 }));
    expect(back.lessons).toEqual({});
    expect(back.settings.lang).toBe('en');
    expect(loadProgress({ getItem: () => '{broken' }).xp).toBe(0);
  });
});

describe('flashcards (Leitner)', () => {
  it('moves cards up on success and back to box 1 on a miss', () => {
    let s = reviewCard(undefined, true, '2026-01-01');
    expect(s.box).toBe(2);
    expect(s.due).toBe('2026-01-03');
    s = reviewCard(s, true, '2026-01-03');
    expect(s.box).toBe(3);
    s = reviewCard(s, false, '2026-01-07');
    expect(s).toEqual({ box: 1, due: '2026-01-08' });
  });
  it('lists due cards before new ones and computes mastery', () => {
    const cards = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const states = { a: { box: 3, due: '2026-02-01' }, b: { box: 5, due: '2026-01-01' } };
    expect(dueCards(cards, states, '2026-01-10').map((c) => c.id)).toEqual(['b', 'c']);
    expect(mastery(['a', 'b', 'c'], states)).toBeCloseTo((0.5 + 1 + 0) / 3);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('readiness', () => {
  const comps: Competency[] = [
    { id: 'propertyMgmt', name: 'Property', description: '', weight: 2, source: '' },
    { id: 'financials', name: 'Money', description: '', weight: 1, source: '' },
  ];
  const act = (id: string, c: Activity['competencies'], score: number | null, weight = 1): Activity => ({ id, kind: 'lesson', label: id, route: '/', competencies: c, weight, score });

  it('weights activities within a competency and competencies overall', () => {
    const r = computeReadiness(comps, [act('a', ['propertyMgmt'], 100, 1), act('b', ['propertyMgmt'], null, 1), act('c', ['financials'], 90, 1)]);
    expect(r.competencies[0].score).toBe(50);
    expect(r.competencies[1].score).toBe(90);
    expect(r.overall).toBe(Math.round((2 * 50 + 90) / 3));
  });

  it('suggests the untouched activity in the biggest weighted gap', () => {
    const r = computeReadiness(comps, [act('a', ['propertyMgmt'], 100), act('b', ['propertyMgmt'], null, 2), act('c', ['financials'], 20)]);
    expect(r.next?.activity.id).toBe('b');
  });

  it('suggests the weakest done activity when everything is started', () => {
    const r = computeReadiness(comps, [act('a', ['propertyMgmt'], 95), act('c', ['financials'], 30)]);
    expect(r.next?.activity.id).toBe('c');
  });

  it('builds activities and flags competencies without stories', () => {
    const p = recordLesson(emptyProgress(), 'l1', 80, '2026-01-01');
    const acts = buildActivities(p, [{ id: 'l1', title: 'L', competencies: ['propertyMgmt'] }], [], [], [], [], ['propertyMgmt', 'interview']);
    expect(acts.find((a) => a.id === 'lesson:l1')?.score).toBe(80);
    const cov = storyCoverage([{ id: 's', title: '', situation: '', task: '', action: 'did it', result: '', competencies: ['vendorMgmt'], source: '' }], ['vendorMgmt', 'hostRelations']);
    expect(cov.missing).toEqual(['hostRelations']);
  });
});

describe('quiz + plan', () => {
  it('scores ordering by correct position', () => {
    expect(scoreOrder(['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd'])).toBe(1);
    expect(scoreOrder(['a', 'b', 'c', 'd'], ['a', 'c', 'b', 'd'])).toBe(0.5);
    expect(checkScore([1, 0, 0.5])).toBe(50);
    expect(checkScore([])).toBe(0);
  });
  it('computes the plan day and clamps to the plan length', () => {
    expect(currentPlanDay(null, '2026-01-01', 14)).toBeNull();
    expect(currentPlanDay('2026-01-01', '2026-01-01', 14)).toBe(1);
    expect(currentPlanDay('2026-01-01', '2026-01-10', 14)).toBe(10);
    expect(currentPlanDay('2026-01-01', '2026-03-01', 14)).toBe(14);
  });
});
