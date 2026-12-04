import { describe, expect, it } from 'vitest';
import bdata from '../content/sims/budget.json';
import pdata from '../content/sims/portfolio.json';
import { auditInvoice, budgetGameScore, budgetLanding, correctPayable, poDecision, scoreAudit, type Invoice, type Po, type PoRequest } from './budget';

const POS = bdata.pos as unknown as Po[];
import { actionBlocked, applyAction, endMonth, initGame, portfolioMetrics, portfolioScore, rating, renewalProbability, revenueAtRisk, type Config, type GameState, type SiteDef } from './portfolio';

describe('budget: PO approvals', () => {
  const base: PoRequest = { id: 'x', category: 'lighting', amount: 1000, hasQuote: true, approvedVendor: true, inScope: true, urgent: false };
  it('follows the control rules in order', () => {
    expect(poDecision({ ...base, inScope: false }, 9999, 2500).decision).toBe('reject');
    expect(poDecision({ ...base, amount: 3000, hasQuote: false }, 9999, 2500).decision).toBe('reject');
    expect(poDecision({ ...base, amount: 2000, hasQuote: false }, 9999, 2500).decision).toBe('approve');
    expect(poDecision({ ...base, approvedVendor: false }, 9999, 2500).decision).toBe('reject');
    expect(poDecision(base, 1000, 2500).decision).toBe('approve');
    expect(poDecision(base, 999, 2500).decision).toBe('reject');
    expect(poDecision({ ...base, urgent: true }, 999, 2500).decision).toBe('exception');
  });
  it('gives the expected keys for the built-in requests when played correctly', () => {
    const remaining: Record<string, number> = Object.fromEntries(bdata.categories.map((c) => [c.id, c.budget - c.committed]));
    const keys: string[] = [];
    for (const it of bdata.items.filter((i) => i.kind === 'po') as unknown as PoRequest[]) {
      const k = poDecision(it, remaining[it.category], bdata.quoteThreshold).decision;
      if (k !== 'reject') remaining[it.category] -= it.amount;
      keys.push(`${it.id}:${k}`);
    }
    expect(keys).toEqual(['R1:approve', 'R2:reject', 'R3:exception', 'R4:reject', 'R5:approve', 'R6:reject', 'R7:approve']);
  });
});

describe('budget: three-way match', () => {
  const invs = bdata.items.filter((i) => i.kind === 'invoice') as unknown as Invoice[];
  const audit = (id: string) => auditInvoice(invs.find((i) => i.id === id)!, POS, bdata.paidInvoiceNumbers);
  it('finds exactly the planted errors', () => {
    expect(audit('INV-A')).toEqual([]);
    expect(audit('INV-B')).toEqual(['duplicate']);
    expect(audit('INV-C')).toEqual(['wrong_rate']);
    expect(audit('INV-D')).toEqual(['work_not_done']);
    expect(audit('INV-E')).toEqual(['missing_po']);
    expect(audit('INV-F')).toEqual(['math_error']);
    expect(audit('INV-G')).toEqual([]);
    expect(audit('INV-H')).toEqual(['wrong_rate', 'work_not_done']);
  });
  it('computes the correct payable amount', () => {
    const pay = (id: string) => correctPayable(invs.find((i) => i.id === id)!, POS, bdata.paidInvoiceNumbers);
    expect(pay('INV-A')).toBe(1760);
    expect(pay('INV-B')).toBe(0);
    expect(pay('INV-C')).toBe(12 * 85);
    expect(pay('INV-D')).toBe(440);
    expect(pay('INV-F')).toBe(1440);
    expect(pay('INV-H')).toBe(3 * 110);
  });
  it('scores audits with partial credit', () => {
    expect(scoreAudit([], [])).toBe(1);
    expect(scoreAudit([], ['duplicate'])).toBe(0);
    expect(scoreAudit(['wrong_rate', 'work_not_done'], ['wrong_rate'])).toBe(0.5);
    expect(scoreAudit(['math_error'], ['math_error', 'duplicate'])).toBe(0.5);
  });
  it('scores budget landing and the total', () => {
    const cats = [{ id: 'a', budget: 100, committed: 90 }, { id: 'b', budget: 100, committed: 0 }];
    expect(budgetLanding(cats, [{ category: 'a', amount: 20, exception: true }])).toBe(100);
    expect(budgetLanding(cats, [{ category: 'a', amount: 20, exception: false }])).toBe(75);
    expect(budgetGameScore(100, 100, 100)).toBe(100);
    expect(budgetGameScore(50, 0, 100)).toBe(35);
  });
});

const cfg = pdata as unknown as Config;
const sites = pdata.sites as SiteDef[];

describe('host portfolio engine', () => {
  it('derives rating and renewal probability monotonically', () => {
    const g = initGame(1, sites, cfg);
    const s = g.sites[0];
    expect(rating({ ...s, health: 90 })).toBeGreaterThan(rating({ ...s, health: 40 }));
    expect(renewalProbability({ ...s, mood: 90 })).toBeGreaterThan(renewalProbability({ ...s, mood: 30 }));
    expect(renewalProbability({ ...s, costShare: true })).toBeGreaterThan(renewalProbability(s));
    expect(renewalProbability(s, true)).toBeLessThan(renewalProbability(s));
    expect(revenueAtRisk(s, 14)).toBeCloseTo(s.sessions * 12 * 14 * (1 - renewalProbability(s)));
  });
  it('enforces action points, budget and renewal timing', () => {
    let g = initGame(1, sites, cfg);
    expect(actionBlocked(g, { type: 'negotiate', site: 'p2' }, cfg)).toMatch(/Too early/);
    expect(actionBlocked(g, { type: 'upgrade', site: 'p2', upgrade: 'led' }, cfg)).toMatch(/already LED/);
    g = applyAction(g, { type: 'visit', site: 'p1' }, cfg);
    g = applyAction(g, { type: 'upgrade', site: 'p4', upgrade: 'canopy' }, cfg);
    g = applyAction(g, { type: 'upgrade', site: 'p3', upgrade: 'led' }, cfg);
    expect(g.actionsLeft).toBe(0);
    expect(g.spend).toBe(38000);
    expect(() => applyAction(g, { type: 'call', site: 'p2' }, cfg)).toThrow(/No actions/);
    g = { ...g, actionsLeft: 3, spend: 59000 };
    expect(actionBlocked(g, { type: 'repair', site: 'p1' }, cfg)).toMatch(/budget/);
  });
  it('reveals hidden issues on visits and fixes them on repair', () => {
    let g = initGame(1, sites, cfg);
    g = applyAction(g, { type: 'visit', site: 'p3' }, cfg);
    expect(g.sites.find((s) => s.id === 'p3')!.issueKnown).toBe(true);
    const before = g.sites.find((s) => s.id === 'p3')!.health;
    g = applyAction(g, { type: 'repair', site: 'p3' }, cfg);
    const after = g.sites.find((s) => s.id === 'p3')!;
    expect(after.issue).toBeNull();
    expect(after.health).toBe(Math.min(100, before + 22));
  });
  it('is deterministic per seed and plays 12 months to a score', () => {
    const play = (seed: number) => {
      let g: GameState = initGame(seed, sites, cfg);
      for (let m = 0; m < 12; m++) g = endMonth(g, cfg);
      return g;
    };
    const a = play(7);
    const b = play(7);
    expect(a.sites.map((s) => s.status)).toEqual(b.sites.map((s) => s.status));
    expect(a.month).toBe(13);
    expect(a.history).toHaveLength(13);
    // Sites that expire in-window are either renewed (last minute) or lost when ignored
    for (const s of a.sites.filter((x) => x.expires <= 12 || x.status !== 'active')) expect(['renewed', 'lost']).toContain(s.status);
    const sc = portfolioScore(a, cfg);
    expect(sc.score).toBeGreaterThanOrEqual(0);
    expect(sc.score).toBeLessThanOrEqual(100);
    expect(sc.budget).toBe(100);
  });
  it('an active manager retains more hosts than a passive one on average', () => {
    const run = (active: boolean, seed: number) => {
      let g: GameState = initGame(seed, sites, cfg);
      for (let m = 1; m <= 12; m++) {
        if (active) {
          // visit/call the most at-risk active site expiring soonest, negotiate when open
          for (let k = 0; k < 3; k++) {
            const cands = g.sites.filter((s) => s.status === 'active').sort((x, y) => x.expires - y.expires);
            const t = cands[0];
            if (!t) break;
            const tries: Parameters<typeof applyAction>[1][] = [
              { type: 'negotiate', site: t.id },
              { type: 'visit', site: t.id },
              { type: 'call', site: t.id },
              { type: 'visit', site: cands[1]?.id ?? t.id },
            ];
            const ok = tries.find((a) => !actionBlocked(g, a, cfg));
            if (ok) g = applyAction(g, ok, cfg);
          }
        }
        g = endMonth(g, cfg);
      }
      return portfolioMetrics(g).retention;
    };
    let act = 0;
    let pas = 0;
    for (let s = 1; s <= 30; s++) {
      act += run(true, s);
      pas += run(false, s);
    }
    expect(act).toBeGreaterThan(pas);
  });
});
