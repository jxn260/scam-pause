export type Criterion = 'price' | 'response' | 'references' | 'insurance' | 'capacity';
export const CRITERIA: Criterion[] = ['price', 'response', 'references', 'insurance', 'capacity'];
export type Weights = Record<Criterion, number>;

export interface Bid {
  id: string;
  name: string;
  annualPrice: number;
  responseHours: number;
  references: number; // 1..5
  glPerOccurrence: number;
  crews: number;
}
export interface Requirements {
  glPerOccurrence: number;
  crewsNeeded: number;
}

export const weightsValid = (w: Weights) => CRITERIA.reduce((s, c) => s + w[c], 0) === 100 && CRITERIA.every((c) => w[c] >= 0);

/** Normalize each criterion to 0..100 (best bid = 100 for price/response). */
export function criterionScores(bids: Bid[], req: Requirements): Record<string, Record<Criterion, number>> {
  const minPrice = Math.min(...bids.map((b) => b.annualPrice));
  const minResp = Math.min(...bids.map((b) => b.responseHours));
  const out: Record<string, Record<Criterion, number>> = {};
  for (const b of bids) {
    out[b.id] = {
      price: (minPrice / b.annualPrice) * 100,
      response: (minResp / b.responseHours) * 100,
      references: (b.references / 5) * 100,
      insurance: b.glPerOccurrence >= req.glPerOccurrence ? 100 : 0,
      capacity: Math.min(1, b.crews / req.crewsNeeded) * 100,
    };
  }
  return out;
}

export const meetsInsurance = (b: Bid, req: Requirements) => b.glPerOccurrence >= req.glPerOccurrence;

export interface Ranked {
  id: string;
  score: number; // 0..100 weighted
  eligible: boolean;
}

/** Weighted scores, sorted best first. Bids failing the insurance gate are ineligible however they score. */
export function rankBids(bids: Bid[], req: Requirements, w: Weights): Ranked[] {
  const cs = criterionScores(bids, req);
  return bids
    .map((b) => ({ id: b.id, score: CRITERIA.reduce((s, c) => s + (w[c] / 100) * cs[b.id][c], 0), eligible: meetsInsurance(b, req) }))
    .sort((a, b) => Number(b.eligible) - Number(a.eligible) || b.score - a.score);
}

export interface SowClause {
  id: string;
  kind: 'essential' | 'nice' | 'bad';
}
/** SOW score: share of essentials included, minus 20 per bad clause, plus 5 per nice-to-have (cap 100). */
export function scoreSow(clauses: SowClause[], picked: string[]): number {
  const ess = clauses.filter((c) => c.kind === 'essential');
  const got = ess.filter((c) => picked.includes(c.id)).length;
  const bad = clauses.filter((c) => c.kind === 'bad' && picked.includes(c.id)).length;
  const nice = clauses.filter((c) => c.kind === 'nice' && picked.includes(c.id)).length;
  return Math.max(0, Math.min(100, Math.round((got / Math.max(1, ess.length)) * 100 - bad * 20 + nice * 5)));
}

/** Selection: the recommended winner = 100; your own top eligible pick under your weights = 70; other eligible = 40; ineligible = 0. */
export function scoreSelection(bids: Bid[], req: Requirements, recommended: Weights, yours: Weights, pick: string): number {
  const rec = rankBids(bids, req, recommended);
  const mine = rankBids(bids, req, yours);
  const bid = bids.find((b) => b.id === pick);
  if (!bid || !meetsInsurance(bid, req)) return 0;
  if (rec[0].id === pick) return 100;
  if (mine[0].id === pick) return 70;
  return 40;
}

/** Defense: correct reasons for the chosen vendor minus wrong ones, over the number of true reasons. */
export function scoreDefense(reasons: { text: string; trueFor: string[] }[], picked: number[], vendor: string): number {
  const trueCount = reasons.filter((r) => r.trueFor.includes(vendor)).length;
  if (!trueCount) return 0;
  const right = picked.filter((i) => reasons[i]?.trueFor.includes(vendor)).length;
  const wrong = picked.length - right;
  return Math.max(0, Math.round(((right - wrong) / trueCount) * 100));
}

export interface RenewalFacts {
  slaAttainment: number; // 0..1
  invoiceErrors: number;
  safetyIncidents: number;
  cooperative: boolean;
  alternatives: number;
}
export type RenewalChoice = 'renew' | 'renegotiate' | 'replace';

/** A simple, explainable renewal rule. */
export function renewalDecision(f: RenewalFacts): { choice: RenewalChoice; reason: string } {
  if (f.safetyIncidents > 0 && !f.cooperative && f.alternatives > 0)
    return { choice: 'replace', reason: 'A safety incident plus pushback on the data, with qualified alternatives available: run a replacement RFP and manage a transition.' };
  if (f.slaAttainment < 0.6 && f.alternatives > 0) return { choice: 'replace', reason: 'Performance is far below target and alternatives exist.' };
  if (f.slaAttainment < 0.6) return { choice: 'renegotiate', reason: 'Performance is poor, but there is no qualified alternative yet. Renegotiate a short term with SLA credits and a performance plan, and start developing a second vendor.' };
  if (f.slaAttainment < 0.85 || f.invoiceErrors >= 3)
    return { choice: 'renegotiate', reason: 'Below target but fixable with a cooperative vendor: a performance plan, SLA credits, and a shorter term or an added crew.' };
  return { choice: 'renew', reason: 'Meeting the SLA with clean billing. Renew, and benchmark the price increase.' };
}

/** Total RFP lab score: SOW 30%, selection 40%, defense 10%, renewal 20%. */
export function rfpTotal(sow: number, selection: number, defense: number, renewalCorrect: boolean): number {
  return Math.round(0.3 * sow + 0.4 * selection + 0.1 * defense + 0.2 * (renewalCorrect ? 100 : 0));
}
