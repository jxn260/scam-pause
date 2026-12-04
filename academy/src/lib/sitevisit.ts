export interface Hotspot {
  id: string;
  label: string;
  issue: boolean;
  category?: string[];
  severity?: string;
  owner?: string[];
  timeframe?: string;
  keywords?: string[];
}

export interface Finding {
  hotspotId: string;
  isIssue: boolean;
  category?: string;
  severity?: string;
  note?: string;
}

export interface PlanItem {
  hotspotId: string;
  owner: string;
  timeframe: string;
}

const SEV = ['low', 'medium', 'high', 'critical'];
const TF = ['now', '24h', 'week', 'pm'];

export interface VisitScore {
  detection: number; // 0..100
  documentation: number; // 0..100
  followUp: number; // 0..100
  total: number; // 0..100
  found: string[];
  missed: string[];
  falsePositives: string[];
}

/** Score one documented issue: category 40, severity 30 (one step off = 15), note quality 30. */
export function scoreDocumentation(h: Hotspot, f: Finding): number {
  let pts = 0;
  if (f.category && h.category?.includes(f.category)) pts += 40;
  if (f.severity && h.severity) {
    const d = Math.abs(SEV.indexOf(f.severity) - SEV.indexOf(h.severity));
    pts += d === 0 ? 30 : d === 1 ? 15 : 0;
  }
  pts += noteQuality(f.note ?? '', h.keywords ?? []) * 30;
  return pts;
}

/** 0..1: a useful note is specific (a few words long) and names the thing and the problem. */
export function noteQuality(note: string, keywords: string[]): number {
  const n = note.toLowerCase().trim();
  if (n.length < 8) return 0;
  const hits = keywords.filter((k) => n.includes(k.toLowerCase())).length;
  const lengthPart = n.length >= 25 ? 0.4 : 0.2;
  return Math.min(1, lengthPart + (hits > 0 ? 0.6 : 0));
}

/** Follow-up: owner 60, timeframe 40 (adjacent = 20). */
export function scorePlanItem(h: Hotspot, p: PlanItem | undefined): number {
  if (!p) return 0;
  let pts = h.owner?.includes(p.owner) ? 60 : 0;
  if (h.timeframe) {
    const d = Math.abs(TF.indexOf(p.timeframe) - TF.indexOf(h.timeframe));
    pts += d === 0 ? 40 : d === 1 ? 20 : 0;
  }
  return pts;
}

/**
 * Detection = found / planted, minus 10 points per false alarm.
 * Documentation and follow-up average over planted issues (missed issues score 0).
 * Total = 50% detection, 20% documentation, 30% follow-up.
 */
export function scoreVisit(hotspots: Hotspot[], findings: Finding[], plan: PlanItem[]): VisitScore {
  const issues = hotspots.filter((h) => h.issue);
  const byId = new Map(findings.map((f) => [f.hotspotId, f]));
  const found = issues.filter((h) => byId.get(h.id)?.isIssue).map((h) => h.id);
  const missed = issues.filter((h) => !byId.get(h.id)?.isIssue).map((h) => h.id);
  const falsePositives = hotspots.filter((h) => !h.issue && byId.get(h.id)?.isIssue).map((h) => h.id);
  const n = Math.max(1, issues.length);
  const detection = Math.max(0, (found.length / n) * 100 - falsePositives.length * 10);
  const documentation = issues.reduce((s, h) => s + (found.includes(h.id) ? scoreDocumentation(h, byId.get(h.id)!) : 0), 0) / n;
  const followUp = issues.reduce((s, h) => s + (found.includes(h.id) ? scorePlanItem(h, plan.find((p) => p.hotspotId === h.id)) : 0), 0) / n;
  const total = 0.5 * detection + 0.2 * documentation + 0.3 * followUp;
  return { detection: Math.round(detection), documentation: Math.round(documentation), followUp: Math.round(followUp), total: Math.round(total), found, missed, falsePositives };
}
