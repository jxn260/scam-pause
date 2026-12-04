import { describe, expect, it } from 'vitest';
import sv from '../content/sims/sitevisits.json';
import tdata from '../content/sims/tickets.json';
import rfp from '../content/sims/rfp.json';
import { noteQuality, scoreDocumentation, scorePlanItem, scoreVisit, type Hotspot } from './sitevisit';
import { criterionScores, rankBids, renewalDecision, rfpTotal, scoreDefense, scoreSelection, scoreSow, weightsValid, type Bid, type SowClause, type Weights } from './rfp';

const hs: Hotspot[] = [
  { id: 'a', label: 'Light', issue: true, category: ['lighting'], severity: 'high', owner: ['lighting_vendor'], timeframe: '24h', keywords: ['light', 'dark'] },
  { id: 'b', label: 'Sign', issue: true, category: ['signage'], severity: 'medium', owner: ['maintenance_vendor'], timeframe: 'week', keywords: ['sign'] },
  { id: 'c', label: 'Bench', issue: false },
];

describe('site visit scoring', () => {
  it('scores a perfect visit 100', () => {
    const s = scoreVisit(
      hs,
      [
        { hotspotId: 'a', isIssue: true, category: 'lighting', severity: 'high', note: 'Pole light out, stalls dark, photo 1' },
        { hotspotId: 'b', isIssue: true, category: 'signage', severity: 'medium', note: 'Entrance sign cracked, letters missing' },
        { hotspotId: 'c', isIssue: false },
      ],
      [
        { hotspotId: 'a', owner: 'lighting_vendor', timeframe: '24h' },
        { hotspotId: 'b', owner: 'maintenance_vendor', timeframe: 'week' },
      ],
    );
    expect(s.total).toBe(100);
    expect(s.missed).toEqual([]);
  });
  it('penalizes misses and false alarms', () => {
    const s = scoreVisit(hs, [{ hotspotId: 'a', isIssue: true, category: 'lighting', severity: 'high', note: 'x' }, { hotspotId: 'c', isIssue: true }], []);
    expect(s.found).toEqual(['a']);
    expect(s.missed).toEqual(['b']);
    expect(s.falsePositives).toEqual(['c']);
    expect(s.detection).toBe(40); // 50 - 10
    expect(s.followUp).toBe(0);
  });
  it('gives partial credit for severity and timeframe one step off', () => {
    expect(scoreDocumentation(hs[0], { hotspotId: 'a', isIssue: true, category: 'lighting', severity: 'medium' })).toBe(55);
    expect(scorePlanItem(hs[0], { hotspotId: 'a', owner: 'host', timeframe: 'now' })).toBe(20);
    expect(noteQuality('short', ['x'])).toBe(0);
    expect(noteQuality('the pole light is dark over stalls', ['light', 'dark'])).toBe(1);
  });
  it('uses only valid categories and owners in the site data, with a mix of issues and decoys', () => {
    const cats = new Set(tdata.categories.map((c) => c.id));
    const owners = new Set(tdata.owners.map((c) => c.id));
    for (const site of sv.sites) {
      const issues = site.hotspots.filter((h) => h.issue);
      expect(issues.length).toBeGreaterThanOrEqual(5);
      expect(site.hotspots.length - issues.length).toBeGreaterThanOrEqual(4);
      for (const h of issues) {
        h.category!.forEach((c) => expect(cats.has(c), c).toBe(true));
        h.owner!.forEach((o) => expect(owners.has(o), o).toBe(true));
      }
    }
  });
});

const bids = rfp.bids as Bid[];
const req = rfp.requirements;
const rec = rfp.recommendedWeights as Weights;

describe('RFP lab', () => {
  it('validates weights', () => {
    expect(weightsValid(rec)).toBe(true);
    expect(weightsValid({ ...rec, price: 35 })).toBe(false);
  });
  it('normalizes criteria with the best bid at 100', () => {
    const cs = criterionScores(bids, req);
    expect(cs.A.price).toBe(100);
    expect(cs.B.price).toBeCloseTo((96000 / 118000) * 100);
    expect(cs.C.response).toBe(100);
    expect(cs.A.insurance).toBe(0);
    expect(cs.C.capacity).toBeCloseTo(66.67, 1);
  });
  it('ranks with the insurance gate: B wins under recommended weights, A is ineligible', () => {
    const r = rankBids(bids, req, rec);
    expect(r[0].id).toBe('B');
    expect(r[0].score).toBeCloseTo(85.71, 1);
    expect(r[1].id).toBe('C');
    expect(r[2]).toMatchObject({ id: 'A', eligible: false });
    // Even with all weight on price, A stays last because it's ineligible
    expect(rankBids(bids, req, { price: 100, response: 0, references: 0, insurance: 0, capacity: 0 }).at(-1)!.id).toBe('A');
  });
  it('scores SOW, selection and defense', () => {
    const clauses = rfp.sowClauses as SowClause[];
    expect(scoreSow(clauses, ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7'])).toBe(100);
    expect(scoreSow(clauses, ['c1', 'c10'])).toBe(Math.round(100 / 7 - 20) < 0 ? 0 : Math.round(100 / 7 - 20));
    expect(scoreSelection(bids, req, rec, rec, 'B')).toBe(100);
    expect(scoreSelection(bids, req, rec, { price: 0, response: 60, references: 40, insurance: 0, capacity: 0 }, 'C')).toBe(70);
    expect(scoreSelection(bids, req, rec, rec, 'C')).toBe(40);
    expect(scoreSelection(bids, req, rec, rec, 'A')).toBe(0);
    const bTrue = rfp.reasons.map((r, i) => (r.trueFor.includes('B') ? i : -1)).filter((i) => i >= 0);
    expect(scoreDefense(rfp.reasons, bTrue, 'B')).toBe(100);
    expect(scoreDefense(rfp.reasons, [1], 'B')).toBe(0);
  });
  it('applies the renewal rule to every scenario', () => {
    const got = rfp.renewals.map((r) => renewalDecision(r).choice);
    expect(got).toEqual(['renegotiate', 'replace', 'renew', 'renegotiate']);
    expect(rfpTotal(100, 100, 100, true)).toBe(100);
    expect(rfpTotal(50, 0, 0, false)).toBe(15);
  });
});
