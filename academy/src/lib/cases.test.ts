import { describe, expect, it } from 'vitest';
import austinJson from '../content/cases/austin.json';
import houstonJson from '../content/cases/houston.json';
import { analyzeIssues, analyzeRenewals, generateCase, gradeAnswer, mathScore, modelAnswer, rootCauseScore, slideTitleIssues, churnRisk, type IssuesCase, type RenewalsCase } from './cases';

const austin = austinJson as IssuesCase;
const houston = houstonJson as RenewalsCase;

describe('Austin case math', () => {
  const a = analyzeIssues(austin);
  it('reconciles to the brief: 127 tickets, 59% SLA, $40,260 spend', () => {
    expect(a.total).toBe(127);
    expect(a.met).toBe(75);
    expect(a.sla).toBeCloseTo(0.5906, 4);
    expect(a.spend).toBe(40260);
    expect(a.variance).toBe(260);
    expect(a.neededMet).toBe(115);
  });
  it('computes the Pareto and site concentration', () => {
    expect(a.pareto.map((x) => x.cat).slice(0, 3)).toEqual(['lighting', 'access', 'app_info']);
    expect(a.pareto[0].count).toBe(33);
    expect(a.top3Share).toBeCloseTo(78 / 127, 6);
    expect(a.siteTotals[0]).toMatchObject({ id: 'S1', count: 30 });
    expect(a.topSitesShare).toBeCloseTo(94 / 127, 6);
    expect(a.costPerTicket).toBeCloseTo(317.0, 1);
  });
  it('computes LED payback at $6,000 per site with an 80% reduction', () => {
    expect(a.led.calls).toBe(29);
    expect(a.led.avoidedPerQuarter).toBeCloseTo(23.2, 6);
    expect(a.led.savingsPerQuarter).toBeCloseTo(12064, 6);
    expect(a.led.cost).toBe(12000);
    expect(a.led.paybackMonths).toBeCloseTo(2.984, 3);
    expect(a.projectedSla).toBeCloseTo(94.176 / 103.8, 4);
    expect(a.projectedSla).toBeGreaterThan(0.9);
  });
  it('builds a model answer with 8 point-stating slides', () => {
    const m = modelAnswer(austin);
    expect(m.values).toMatchObject({ sla: 59.1, topCat: 'lighting', top3: 61.4, cpt: 317, variance: 260, payback: 3 });
    expect(m.slides).toHaveLength(8);
    m.slides.forEach((s) => expect(slideTitleIssues(s)).toBeNull());
    expect(mathScore(m, { sla: '59%', topCat: 'lighting', top3: '61', cpt: '$317', variance: '260', payback: '3' })).toBe(100);
  });
});

describe('Houston case math', () => {
  const a = analyzeRenewals(houston);
  it('computes revenue, risk and priority per site', () => {
    const s = (id: string) => a.sites.find((x) => x.id === id)!;
    expect(s('sugarland').annualRevenue).toBe(2486400);
    expect(s('galleria').annualRevenue).toBe(1512000);
    expect(churnRisk(houston, houston.sites[0])).toBeCloseTo(0.36, 6);
    expect(s('pearland').risk).toBeCloseTo(0.59, 6);
    expect(s('katy').risk).toBeCloseTo(0.05, 6);
    expect(a.totalAtRisk).toBeCloseTo(2181816, 0);
  });
  it('ranks visits by revenue at risk per month to expiry', () => {
    expect(a.ranked.map((x) => x.id)).toEqual(['pearland', 'galleria', 'sugarland', 'baytown', 'katy', 'woodlands']);
    expect(a.visits).toEqual(['pearland', 'galleria', 'sugarland', 'baytown']);
  });
  it('allocates the budget greedily by value per dollar and keeps a reserve', () => {
    expect(a.allocation).toEqual(['o1', 'o2', 'o4', 'o6', 'o7', 'o5', 'o3']);
    expect(a.spend).toBe(42000);
    expect(a.reserve).toBe(8000);
    expect(a.spend).toBeLessThanOrEqual(houston.budget);
  });
  it('grades numbers with tolerance, selects exactly, multi by overlap', () => {
    const m = modelAnswer(houston);
    const spec = (id: string) => m.specs.find((s) => s.id === id)!;
    expect(gradeAnswer(spec('biggestRevenue'), m.values.biggestRevenue, '2,486,400')).toBe(1);
    expect(gradeAnswer(spec('biggestRevenue'), m.values.biggestRevenue, '2,520,000')).toBe(0.5);
    expect(gradeAnswer(spec('topSite'), m.values.topSite, 'pearland')).toBe(1);
    expect(gradeAnswer(spec('visits'), m.values.visits, ['pearland', 'galleria', 'sugarland', 'katy'])).toBeCloseTo(3 / 5);
    expect(gradeAnswer(spec('visits'), m.values.visits, undefined)).toBe(0);
  });
});

describe('rubric helpers', () => {
  it('scores root causes with decoy penalties', () => {
    expect(rootCauseScore(austin.rootCauses, ['rc1', 'rc2', 'rc3', 'rc4'])).toBe(4);
    expect(rootCauseScore(austin.rootCauses, ['rc1', 'rc2', 'rc5'])).toBe(1);
    expect(rootCauseScore(austin.rootCauses, ['rc5', 'rc6'])).toBe(0);
  });
  it('flags slide titles that are labels, not points', () => {
    expect(slideTitleIssues('Agenda')).toMatch(/label/);
    expect(slideTitleIssues('Lighting issues')).toMatch(/short/);
    expect(slideTitleIssues('Lighting drives 26% of tickets at two sites')).toBeNull();
  });
});

describe('case generator', () => {
  it('is deterministic and internally consistent (issues)', () => {
    for (const seed of [1, 2, 3, 99, 12345]) {
      const c = generateCase(seed, 'issues') as IssuesCase;
      expect(generateCase(seed, 'issues')).toEqual(c);
      const a = analyzeIssues(c);
      expect(a.met).toBeLessThanOrEqual(a.total);
      expect(a.sla).toBeGreaterThan(0.3);
      expect(a.sla).toBeLessThan(0.95);
      expect(a.led.paybackMonths).toBeGreaterThan(0);
      expect(c.rootCauses.filter((r) => r.planted).length).toBeGreaterThanOrEqual(3);
      const m = modelAnswer(c);
      expect(m.slides).toHaveLength(8);
      expect(c.prompt).toContain(String(a.total));
    }
  });
  it('is deterministic and internally consistent (renewals)', () => {
    for (const seed of [1, 2, 3, 99, 12345]) {
      const c = generateCase(seed, 'renewals') as RenewalsCase;
      expect(generateCase(seed, 'renewals')).toEqual(c);
      const a = analyzeRenewals(c);
      expect(a.spend).toBeLessThanOrEqual(c.budget);
      expect(a.visits).toHaveLength(c.visits);
      expect(new Set(c.options.map((o) => o.id)).size).toBe(c.options.length);
      expect(modelAnswer(c).specs.length).toBe(5);
    }
  });
});
