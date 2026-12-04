import { describe, expect, it } from 'vitest';
import data from '../content/sims/tickets.json';
import { buildShift, DIFFICULTY, formatClock, keyPriority, responseDeadline, scoreTriage, shiftResult, slaRate, type ShiftTicket, type TicketDef } from './tickets';

const key = { category: ['lighting'], priority: ['P2'], owner: ['lighting_vendor'], action: ['scheduled_dispatch', 'emergency_dispatch'] };

describe('ticket scoring', () => {
  it('gives full marks for a perfect triage, accepting alternates', () => {
    expect(scoreTriage(key, { category: 'lighting', priority: 'P2', owner: 'lighting_vendor', action: 'emergency_dispatch', dueHours: 24 }).points).toBe(100);
  });
  it('gives half priority credit one step off and checks due against the key', () => {
    const s = scoreTriage(key, { category: 'lighting', priority: 'P1', owner: 'host', action: 'contact_host', dueHours: 4 });
    expect(s.fields.priority.points).toBe(12);
    expect(s.fields.due.ok).toBe(false); // key expects P2 → 24h
    expect(s.points).toBe(25 + 12);
  });
  it('gives zero priority credit two steps off', () => {
    expect(scoreTriage(key, { category: 'x', priority: 'P4', owner: 'x', action: 'x', dueHours: 168 }).points).toBe(0);
  });
});

const mk = (arrival: number, pri: string, triagedAt?: number): ShiftTicket => ({
  def: { id: `${arrival}-${pri}`, site: 'A', text: '', es: '', why: '', key: { category: [], priority: [pri], owner: [], action: [] } },
  arrival,
  isEvent: false,
  triagedAt,
  triage: triagedAt === undefined ? undefined : { category: '', priority: pri, owner: '', action: '', dueHours: 0 },
});

describe('SLA math', () => {
  it('uses the most urgent accepted priority for the response clock', () => {
    expect(keyPriority({ ...key, priority: ['P3', 'P1'] })).toBe('P1');
    expect(responseDeadline(mk(10, 'P1'))).toBe(40);
  });
  it('counts met, late and overdue-untriaged tickets', () => {
    const ts = [mk(0, 'P1', 20), mk(0, 'P1', 45), mk(0, 'P2'), mk(100, 'P1'), mk(500, 'P1')];
    // at t=150: #1 met, #2 late, #3 untriaged & deadline 120 passed, #4 pending not past 130? deadline 130 < 150 → missed
    expect(slaRate(ts, 150)).toBeCloseTo(1 / 4);
    expect(slaRate(ts, 50)).toBeCloseTo(1 / 2);
    expect(slaRate([], 0)).toBeNull();
  });
  it('combines quality and SLA into the shift score', () => {
    const t1 = mk(0, 'P2', 10);
    t1.def.key = key;
    t1.triage = { category: 'lighting', priority: 'P2', owner: 'lighting_vendor', action: 'scheduled_dispatch', dueHours: 24 };
    const t2 = mk(0, 'P2'); // never triaged
    const r = shiftResult([t1, t2], 480);
    expect(r.quality).toBe(50);
    expect(r.sla).toBe(50);
    expect(r.score).toBe(50);
  });
});

describe('shift builder + bank', () => {
  it('is deterministic per seed and sized by difficulty', () => {
    const a = buildShift(42, 'medium', data.tickets as TicketDef[], data.events as TicketDef[]);
    const b = buildShift(42, 'medium', data.tickets as TicketDef[], data.events as TicketDef[]);
    expect(a.map((x) => x.def.id)).toEqual(b.map((x) => x.def.id));
    expect(a).toHaveLength(DIFFICULTY.medium.tickets + DIFFICULTY.medium.events);
    expect(a[0].arrival).toBe(0);
    expect(a.every((x, i) => i === 0 || x.arrival >= a[i - 1].arrival)).toBe(true);
    expect(Math.max(...a.map((x) => x.arrival))).toBeLessThan(DIFFICULTY.medium.shiftMin);
  });
  it('has answer keys that only use defined option ids', () => {
    const ids = (arr: { id: string }[]) => new Set(arr.map((x) => x.id));
    const cats = ids(data.categories), pris = ids(data.priorities), owners = ids(data.owners), acts = ids(data.actions);
    for (const t of [...data.tickets, ...data.events]) {
      t.key.category.forEach((c) => expect(cats.has(c), `${t.id} ${c}`).toBe(true));
      t.key.priority.forEach((c) => expect(pris.has(c), `${t.id} ${c}`).toBe(true));
      t.key.owner.forEach((c) => expect(owners.has(c), `${t.id} ${c}`).toBe(true));
      t.key.action.forEach((c) => expect(acts.has(c), `${t.id} ${c}`).toBe(true));
      expect(Object.keys(data.sites)).toContain(t.site);
    }
  });
  it('formats the shift clock', () => {
    expect(formatClock(0)).toBe('8:00 am');
    expect(formatClock(275)).toBe('12:35 pm');
  });
});
