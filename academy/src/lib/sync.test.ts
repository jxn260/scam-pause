import { describe, expect, it } from 'vitest';
import { clearSession, emptyProgress, mergeProgress, reconcile, type Progress } from './progress';

const stamped = (p: Progress, at: string): Progress => ({ ...p, updatedAt: at });

describe('sync between devices', () => {
  const remote = stamped(
    { ...emptyProgress(new Date('2026-12-01')), xp: 300, lessons: { 'm1-l1': { completedAt: '2026-12-01', checkScore: 90 } }, job: { 'd1-t1': { answer: [], score: 80, gradedBy: 'auto', at: '2026-12-01' } } },
    '2026-12-04T10:00:00Z',
  );

  it('a blank device never erases synced progress', () => {
    const blank = emptyProgress(new Date('2026-12-05'));
    expect(reconcile(blank, true, remote)).toBe(remote);
  });

  it('work done on a blank device before sync arrives is kept on top of synced progress', () => {
    const local = stamped({ ...emptyProgress(new Date('2026-12-05')), xp: 20, job: { 'd1-t2': { answer: 58.3, score: 100, gradedBy: 'auto', at: '2026-12-05' } } }, '2026-12-05T08:00:00Z');
    const r = reconcile(local, true, remote);
    expect(Object.keys(r.job!).sort()).toEqual(['d1-t1', 'd1-t2']);
    expect(r.lessons['m1-l1'].checkScore).toBe(90);
    expect(r.xp).toBe(300);
  });

  it('between two real copies the newer wins whole, so a redo sticks', () => {
    const redone = stamped({ ...remote, job: {} }, '2026-12-05T09:00:00Z');
    expect(reconcile(redone, false, remote).job).toEqual({});
    const stale = stamped({ ...remote, xp: 1 }, '2026-12-03T00:00:00Z');
    expect(reconcile(stale, false, remote)).toBe(remote);
    expect(reconcile(stale, false, null)).toBe(stale);
  });

  it('merges sims by best score and keeps in-progress state', () => {
    const a = { ...emptyProgress(), sims: { rfp: { best: 70, runs: [{ at: '1', score: 70 }] } }, session: { 'job:d1-t3:pick': [1] } };
    const b = { ...emptyProgress(), sims: { rfp: { best: 60, runs: [{ at: '2', score: 60 }] } }, session: { 'sim:rfp:step': 2 } };
    const m = mergeProgress(a, b);
    expect(m.sims.rfp.best).toBe(70);
    expect(m.sims.rfp.runs).toHaveLength(2);
    expect(Object.keys(m.session!)).toHaveLength(2);
    expect(Object.keys(clearSession(m, 'job:').session!)).toEqual(['sim:rfp:step']);
  });
});
