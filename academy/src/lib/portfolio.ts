import { mulberry32 } from './rng';

// ---------- Types ----------
export interface UpgradeDef {
  id: string;
  name: string;
  cost: number;
  health: number;
  amenity: number;
  sessions: number;
  fixesOldLighting?: boolean;
  needsMood?: number;
}
export interface EventDef {
  id: string;
  text: string;
  health: number;
  mood: number;
  resetMood?: number;
  sessions?: number;
  ratingHitWithoutShade?: number;
}
export interface SiteDef {
  id: string;
  name: string;
  type: string;
  stalls: number;
  sessions: number;
  health: number;
  amenity: number;
  mood: number;
  expires: number; // month the agreement expires (1-based, relative to start)
  oldLighting: boolean;
  hiddenIssue: string | null;
}
export interface Config {
  months: number;
  actionsPerMonth: number;
  annualBudget: number;
  revenuePerSession: number;
  upgrades: UpgradeDef[];
  repairCost: number;
  costShareCost: number;
  events: EventDef[];
}

export type Status = 'active' | 'renewed' | 'lost';
export interface SiteState extends SiteDef {
  issue: string | null; // current issue (hidden unless known)
  issueKnown: boolean;
  upgrades: string[];
  costShare: boolean;
  lastContact: number; // month of last visit/call
  calledThisMonth: boolean;
  status: Status;
  ratingPenalty: number; // temporary, decays
}
export interface LogEntry {
  month: number;
  text: string;
  tone: 'good' | 'bad' | 'neutral';
}
export interface Snapshot {
  month: number;
  retention: number; // 0..1
  rating: number;
  spend: number;
  mood: number;
}
export interface GameState {
  seed: number;
  month: number; // 1..months; months+1 = finished
  actionsLeft: number;
  spend: number;
  sites: SiteState[];
  log: LogEntry[];
  history: Snapshot[];
}

export type Action =
  | { type: 'visit'; site: string }
  | { type: 'call'; site: string }
  | { type: 'repair'; site: string }
  | { type: 'upgrade'; site: string; upgrade: string }
  | { type: 'costShare'; site: string }
  | { type: 'negotiate'; site: string };

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

// ---------- Derived metrics ----------

/** Customer rating 1..5, from site condition, amenities and temporary penalties. */
export function rating(s: Pick<SiteState, 'health' | 'amenity' | 'ratingPenalty'>): number {
  return clamp(2.4 + (s.health / 100) * 1.6 + (s.amenity - 3) * 0.35 - s.ratingPenalty, 1, 5);
}

/** Renewal probability for a negotiation attempt. Transparent so it can be taught. */
export function renewalProbability(s: SiteState, atExpiry = false): number {
  const p = 0.1 + (s.mood / 100) * 0.6 + ((s.health - 50) / 100) * 0.3 + (rating(s) - 3.5) * 0.1 + (s.costShare ? 0.12 : 0) - (atExpiry ? 0.15 : 0);
  return clamp(p, 0.02, 0.97);
}

export const annualRevenue = (s: SiteState, perSession: number) => s.sessions * 12 * perSession;

/** Expected annual revenue at risk: revenue × (1 − renewal probability), for sites still active. */
export function revenueAtRisk(s: SiteState, perSession: number): number {
  return s.status === 'active' ? annualRevenue(s, perSession) * (1 - renewalProbability(s)) : 0;
}

export function portfolioMetrics(st: GameState) {
  const due = st.sites.filter((s) => s.expires <= Math.min(st.month - 1, 12) || s.status !== 'active');
  const lost = st.sites.filter((s) => s.status === 'lost').length;
  const retention = due.length ? 1 - lost / due.length : 1;
  const live = st.sites.filter((s) => s.status !== 'lost');
  const totalSessions = live.reduce((a, s) => a + s.sessions, 0);
  const avgRating = totalSessions ? live.reduce((a, s) => a + rating(s) * s.sessions, 0) / totalSessions : 0;
  const avgMood = live.length ? live.reduce((a, s) => a + s.mood, 0) / live.length : 0;
  return { retention, avgRating, avgMood, lost, renewed: st.sites.filter((s) => s.status === 'renewed').length, totalSessions };
}

// ---------- Engine ----------

export function initGame(seed: number, defs: SiteDef[], cfg: Config): GameState {
  const sites: SiteState[] = defs.map((d) => ({
    ...d,
    issue: d.hiddenIssue,
    issueKnown: false,
    upgrades: [],
    costShare: false,
    lastContact: 0,
    calledThisMonth: false,
    status: 'active',
    ratingPenalty: 0,
  }));
  const st: GameState = { seed, month: 1, actionsLeft: cfg.actionsPerMonth, spend: 0, sites, log: [], history: [] };
  return { ...st, history: [snapshot(st, 0)] };
}

function snapshot(st: GameState, month: number): Snapshot {
  const m = portfolioMetrics(st);
  return { month, retention: m.retention, rating: m.avgRating, spend: st.spend, mood: m.avgMood };
}

export function actionCost(a: Action, cfg: Config): number {
  if (a.type === 'repair') return cfg.repairCost;
  if (a.type === 'costShare') return cfg.costShareCost;
  if (a.type === 'upgrade') return cfg.upgrades.find((u) => u.id === a.upgrade)?.cost ?? 0;
  return 0;
}

/** Why an action can't be taken right now, or null if it can. */
export function actionBlocked(st: GameState, a: Action, cfg: Config): string | null {
  const s = st.sites.find((x) => x.id === a.site);
  if (!s) return 'Unknown site';
  if (st.month > cfg.months) return 'The year is over';
  if (s.status === 'lost') return 'This host has left the portfolio';
  if (st.actionsLeft <= 0) return 'No actions left this month';
  if (st.spend + actionCost(a, cfg) > cfg.annualBudget) return 'Not enough budget left';
  if (a.type === 'upgrade') {
    const u = cfg.upgrades.find((x) => x.id === a.upgrade);
    if (!u) return 'Unknown upgrade';
    if (s.upgrades.includes(u.id)) return 'Already done';
    if (u.fixesOldLighting && !s.oldLighting) return 'Lighting is already LED';
    if (u.needsMood && s.mood < u.needsMood) return `The host needs to trust you more (mood ${u.needsMood}+)`;
  }
  if (a.type === 'costShare' && s.costShare) return 'Already offered';
  if (a.type === 'negotiate') {
    if (s.status === 'renewed') return 'Already renewed';
    if (s.expires - st.month > 3) return 'Too early: renewal talks open 3 months before expiry';
  }
  if (a.type === 'call' && s.calledThisMonth) return 'Already called this month';
  return null;
}

export function applyAction(st: GameState, a: Action, cfg: Config): GameState {
  const blocked = actionBlocked(st, a, cfg);
  if (blocked) throw new Error(blocked);
  const rnd = mulberry32(st.seed * 31 + st.month * 977 + st.actionsLeft * 13 + st.sites.findIndex((x) => x.id === a.site));
  const log: LogEntry[] = [];
  const sites = st.sites.map((s) => {
    if (s.id !== a.site) return s;
    const n: SiteState = { ...s };
    switch (a.type) {
      case 'visit':
        n.health = clamp(n.health + 4, 0, 100);
        n.mood = clamp(n.mood + 7, 0, 100);
        n.lastContact = st.month;
        if (n.issue && !n.issueKnown) {
          n.issueKnown = true;
          log.push({ month: st.month, text: `Site visit at ${n.name} found an issue: ${n.issue}.`, tone: 'neutral' });
        } else log.push({ month: st.month, text: `Site visit at ${n.name}: walked the site with the host.`, tone: 'good' });
        break;
      case 'call':
        n.mood = clamp(n.mood + (st.month - n.lastContact <= 1 ? 2 : 4), 0, 100);
        n.lastContact = st.month;
        n.calledThisMonth = true;
        log.push({ month: st.month, text: `Check-in call with ${n.name}.`, tone: 'good' });
        break;
      case 'repair':
        if (n.issue && n.issueKnown) {
          n.health = clamp(n.health + 22, 0, 100);
          n.mood = clamp(n.mood + 6, 0, 100);
          log.push({ month: st.month, text: `Fixed at ${n.name}: ${n.issue}.`, tone: 'good' });
          n.issue = null;
          n.issueKnown = false;
        } else {
          n.health = clamp(n.health + 10, 0, 100);
          log.push({ month: st.month, text: `General repairs at ${n.name}.${n.issue ? ' (A hidden issue remains: a visit would find it.)' : ''}`, tone: 'neutral' });
        }
        break;
      case 'upgrade': {
        const u = cfg.upgrades.find((x) => x.id === a.upgrade)!;
        n.health = clamp(n.health + u.health, 0, 100);
        n.amenity = clamp(n.amenity + u.amenity, 1, 5);
        n.sessions = Math.round(n.sessions * (1 + u.sessions));
        n.mood = clamp(n.mood + 5, 0, 100);
        n.upgrades = [...n.upgrades, u.id];
        if (u.fixesOldLighting) n.oldLighting = false;
        log.push({ month: st.month, text: `${u.name} at ${n.name}.`, tone: 'good' });
        break;
      }
      case 'costShare':
        n.costShare = true;
        n.mood = clamp(n.mood + 12, 0, 100);
        log.push({ month: st.month, text: `Cost-share offer accepted by ${n.name}.`, tone: 'good' });
        break;
      case 'negotiate': {
        const p = renewalProbability(n);
        if (rnd() < p) {
          n.status = 'renewed';
          n.expires = n.expires + 36;
          log.push({ month: st.month, text: `Renewed ${n.name} for 3 more years (chance was ${Math.round(p * 100)}%).`, tone: 'good' });
        } else {
          n.mood = clamp(n.mood - 4, 0, 100);
          log.push({ month: st.month, text: `${n.name} isn't ready to sign (chance was ${Math.round(p * 100)}%). Build the relationship and try again.`, tone: 'bad' });
        }
        n.lastContact = st.month;
        break;
      }
    }
    return n;
  });
  return { ...st, sites, actionsLeft: st.actionsLeft - 1, spend: st.spend + actionCost(a, cfg), log: [...st.log, ...log] };
}

/** Advance the world one month: decay, new issues, mood drift, one event, expiries. */
export function endMonth(st: GameState, cfg: Config): GameState {
  const m = st.month;
  const rnd = mulberry32(st.seed * 7919 + m * 104729);
  const log: LogEntry[] = [];
  let sites = st.sites.map((s) => {
    if (s.status === 'lost') return s;
    const n: SiteState = { ...s, calledThisMonth: false, ratingPenalty: Math.max(0, s.ratingPenalty - 0.1) };
    n.health = clamp(n.health - (2 + (n.oldLighting ? 2 : 0) + Math.floor(rnd() * 3)), 0, 100);
    if (!n.issue && rnd() < 0.12) {
      n.issue = ['Overflowing trash at the stalls', 'Damaged bollard', 'Faded EV-only paint', 'Flickering fixture', 'Broken wheel stop'][Math.floor(rnd() * 5)];
      n.issueKnown = false;
    }
    if (n.issue) {
      n.health = clamp(n.health - 4, 0, 100);
      n.mood = clamp(n.mood - 2, 0, 100);
    }
    const r = rating(n);
    const neglect = m - n.lastContact > 3 ? 3 : 0;
    n.mood = clamp(n.mood + (n.health - 60) / 12 + (r - 4) * 3 - neglect, 0, 100);
    n.sessions = Math.max(0, Math.round(n.sessions * (1 + (r - 4) * 0.015 + 0.004)));
    return n;
  });

  // One random event per month on a random active site
  const active = sites.filter((s) => s.status !== 'lost');
  if (active.length) {
    const ev = cfg.events[Math.floor(rnd() * cfg.events.length)];
    const target = active[Math.floor(rnd() * active.length)];
    sites = sites.map((s) => {
      if (s.id !== target.id) return s;
      const n = { ...s };
      n.health = clamp(n.health + ev.health, 0, 100);
      n.mood = clamp(ev.resetMood ?? n.mood + ev.mood, 0, 100);
      if (ev.sessions) n.sessions = Math.round(n.sessions * (1 + ev.sessions));
      if (ev.ratingHitWithoutShade && !n.upgrades.includes('canopy')) n.ratingPenalty += ev.ratingHitWithoutShade;
      return n;
    });
    log.push({ month: m, text: `${target.name}: ${ev.text}`, tone: ev.mood > 0 ? 'good' : 'bad' });
  }

  // Expiries: unrenewed agreements get one last attempt at a penalty, else the host leaves.
  sites = sites.map((s) => {
    if (s.status !== 'active' || s.expires !== m) return s;
    const p = renewalProbability(s, true);
    if (rnd() < p) {
      log.push({ month: m, text: `${s.name} renewed at the last minute (chance was ${Math.round(p * 100)}%). Too close for comfort.`, tone: 'neutral' });
      return { ...s, status: 'renewed' as Status, expires: s.expires + 24 };
    }
    log.push({ month: m, text: `${s.name} did not renew and is leaving the portfolio.`, tone: 'bad' });
    return { ...s, status: 'lost' as Status };
  });

  const next: GameState = { ...st, month: m + 1, actionsLeft: cfg.actionsPerMonth, sites, log: [...st.log, ...log] };
  return { ...next, history: [...st.history, snapshot(next, m)] };
}

/** Final score: 50% retention, 30% customer rating, 20% budget discipline. */
export function portfolioScore(st: GameState, cfg: Config): { score: number; retention: number; rating: number; budget: number } {
  const m = portfolioMetrics(st);
  const retention = m.retention * 100;
  const ratingScore = clamp(((m.avgRating - 3) / 1.5) * 100, 0, 100);
  const budget = st.spend <= cfg.annualBudget ? 100 : 0;
  return { score: Math.round(0.5 * retention + 0.3 * ratingScore + 0.2 * budget), retention: Math.round(retention), rating: Math.round(m.avgRating * 100) / 100, budget };
}
