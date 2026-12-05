import type { StarStory } from '../types';

export const STORAGE_KEY = 'cam-academy-progress';
export const PROGRESS_VERSION = 1;

export interface SimRun {
  at: string; // ISO date
  score: number; // 0..100
  detail?: string;
}

export interface CardState {
  box: number; // Leitner box 1..5
  due: string; // ISO date (yyyy-mm-dd)
}

export interface CaseSubmission {
  caseId: string;
  at: string;
  rubric: Record<string, number>;
  total: number; // 0..20
  mathScore: number; // 0..100 from auto-checked numbers
}

export interface Progress {
  version: number;
  createdAt: string;
  xp: number;
  streak: { current: number; best: number; lastDay: string | null };
  activeDays: string[]; // yyyy-mm-dd
  lessons: Record<string, { completedAt: string; checkScore: number }>; // checkScore 0..100
  sims: Record<string, { best: number; runs: SimRun[] }>;
  cards: Record<string, CardState>;
  questions: Record<string, { rating: number; at: string }>; // self rating 1..5
  stories: StarStory[] | null; // null = use defaults
  cases: CaseSubmission[];
  caseDrafts: Record<string, { scratch: string; slides: string[]; notes?: string[]; answers: Record<string, string | string[]> }>;
  plan: { startDate: string | null; done: string[] }; // done = "day:index"
  settings: { lang: 'en' | 'es' };
  /** Set on every change; used to reconcile local and synced copies. */
  updatedAt?: string;
  /** In-progress Host Portfolio year (synced with everything else). */
  portfolioGame?: unknown;
  /** Job simulation answers and grades, keyed by task id. */
  job?: Record<string, JobAnswer>;
  /** Writing Lab and mock-interview graded attempts. */
  graded?: GradedAttempt[];
  /** Autosaved in-progress state of every screen (answers typed, simulator runs, timers), keyed by screen. */
  session?: Record<string, unknown>;
  /** The last activity opened, for "pick up where you left off". */
  lastRoute?: { route: string; label: string; at: string };
}

export interface JobAnswer {
  answer: unknown;
  score: number; // 0..100
  gradedBy: 'auto' | 'claude' | 'rubric';
  feedback?: string;
  criteria?: { criterion: string; points: number; max: number; note?: string }[];
  seconds?: number;
  at: string;
}

export interface GradedAttempt {
  kind: 'writing' | 'interview';
  ref: string;
  score: number; // 0..100
  gradedBy: 'claude' | 'rubric' | 'self';
  at: string;
}

export function today(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function emptyProgress(now = new Date()): Progress {
  return {
    version: PROGRESS_VERSION,
    createdAt: now.toISOString(),
    xp: 0,
    streak: { current: 0, best: 0, lastDay: null },
    activeDays: [],
    lessons: {},
    sims: {},
    cards: {},
    questions: {},
    stories: null,
    cases: [],
    caseDrafts: {},
    plan: { startDate: null, done: [] },
    settings: { lang: 'en' },
  };
}

function daysBetween(a: string, b: string): number {
  const da = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  const db = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10));
  return Math.round((db - da) / 86400000);
}

/** Register activity on a given day: updates streak and active days. Pure. */
export function touchStreak(p: Progress, day: string): Progress {
  if (p.streak.lastDay === day) return p;
  let current = 1;
  if (p.streak.lastDay) {
    const gap = daysBetween(p.streak.lastDay, day);
    if (gap === 1) current = p.streak.current + 1;
    else if (gap <= 0) current = p.streak.current; // clock went backwards; keep
  }
  return {
    ...p,
    streak: { current, best: Math.max(p.streak.best, current), lastDay: day },
    activeDays: p.activeDays.includes(day) ? p.activeDays : [...p.activeDays, day],
  };
}

/** Streak to display: resets to 0 if the last active day is more than 1 day ago. */
export function displayStreak(p: Progress, day: string): number {
  if (!p.streak.lastDay) return 0;
  return daysBetween(p.streak.lastDay, day) > 1 ? 0 : p.streak.current;
}

export function addXp(p: Progress, amount: number, day: string): Progress {
  return touchStreak({ ...p, xp: p.xp + Math.max(0, Math.round(amount)) }, day);
}

export function recordLesson(p: Progress, lessonId: string, checkScore: number, day: string): Progress {
  const prev = p.lessons[lessonId];
  const best = prev ? Math.max(prev.checkScore, checkScore) : checkScore;
  const xp = prev ? 10 : 50 + Math.round(checkScore / 5);
  return addXp({ ...p, lessons: { ...p.lessons, [lessonId]: { completedAt: prev?.completedAt ?? new Date().toISOString(), checkScore: best } } }, xp, day);
}

export function recordSim(p: Progress, simId: string, score: number, day: string, detail?: string): Progress {
  const s = Math.max(0, Math.min(100, Math.round(score)));
  const prev = p.sims[simId] ?? { best: 0, runs: [] };
  const runs = [...prev.runs, { at: new Date().toISOString(), score: s, detail }].slice(-20);
  return addXp({ ...p, sims: { ...p.sims, [simId]: { best: Math.max(prev.best, s), runs } } }, 40 + Math.round(s / 2), day);
}

// ---------- Export / import ----------

export function exportProgress(p: Progress): string {
  return JSON.stringify({ app: 'cam-academy', exportedAt: new Date().toISOString(), progress: p }, null, 2);
}

/** Validates and migrates an imported file. Throws on invalid input. */
export function importProgress(text: string): Progress {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('File is not valid JSON.');
  }
  const obj = raw as { app?: string; progress?: unknown };
  const candidate = (obj && obj.app === 'cam-academy' ? obj.progress : raw) as Partial<Progress> | undefined;
  if (!candidate || typeof candidate !== 'object' || typeof candidate.version !== 'number') {
    throw new Error('This does not look like an Academy progress export.');
  }
  if (candidate.version > PROGRESS_VERSION) throw new Error('Export is from a newer app version.');
  return migrate(candidate);
}

/** Fill in any missing fields so older saves keep working. */
export function migrate(c: Partial<Progress>): Progress {
  const base = emptyProgress();
  return {
    ...base,
    ...c,
    version: PROGRESS_VERSION,
    streak: { ...base.streak, ...(c.streak ?? {}) },
    plan: { ...base.plan, ...(c.plan ?? {}) },
    settings: { ...base.settings, ...(c.settings ?? {}) },
  } as Progress;
}

export function loadProgress(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): Progress {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    if (!text) return emptyProgress();
    return migrate(JSON.parse(text));
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(p: Progress, storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage) {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* storage full or unavailable: ignore */
  }
}

/** A copy that has never been changed (fresh install, or storage the device cleared). */
export const isBlank = (p: Progress) => !p.updatedAt;

function unionRecord<T>(older: Record<string, T> | undefined, newer: Record<string, T> | undefined): Record<string, T> {
  return { ...(older ?? {}), ...(newer ?? {}) };
}
function unionBy<T>(a: T[] | undefined, b: T[] | undefined, key: (x: T) => string): T[] {
  const seen = new Map<string, T>();
  for (const x of [...(a ?? []), ...(b ?? [])]) seen.set(key(x), x);
  return [...seen.values()];
}

/** Combine two copies without losing anything: every entry from both, `newer` winning where both have one. */
export function mergeProgress(older: Progress, newer: Progress): Progress {
  const sims: Progress['sims'] = { ...older.sims };
  for (const [id, s] of Object.entries(newer.sims)) {
    const o = sims[id];
    sims[id] = o ? { best: Math.max(o.best, s.best), runs: unionBy(o.runs, s.runs, (r) => r.at).sort((x, y) => x.at.localeCompare(y.at)).slice(-20) } : s;
  }
  const lastDay = [older.streak.lastDay, newer.streak.lastDay].filter(Boolean).sort().pop() ?? null;
  const streakFrom = newer.streak.lastDay === lastDay ? newer.streak : older.streak;
  return {
    ...older,
    ...newer,
    createdAt: older.createdAt < newer.createdAt ? older.createdAt : newer.createdAt,
    xp: Math.max(older.xp, newer.xp),
    streak: { current: streakFrom.current, best: Math.max(older.streak.best, newer.streak.best), lastDay },
    activeDays: [...new Set([...older.activeDays, ...newer.activeDays])].sort(),
    lessons: unionRecord(older.lessons, newer.lessons),
    sims,
    cards: unionRecord(older.cards, newer.cards),
    questions: unionRecord(older.questions, newer.questions),
    stories: newer.stories ?? older.stories,
    cases: unionBy(older.cases, newer.cases, (c) => c.caseId + c.at),
    caseDrafts: unionRecord(older.caseDrafts, newer.caseDrafts),
    plan: { startDate: newer.plan.startDate ?? older.plan.startDate, done: [...new Set([...older.plan.done, ...newer.plan.done])] },
    portfolioGame: newer.portfolioGame ?? older.portfolioGame,
    job: unionRecord(older.job, newer.job),
    graded: unionBy(older.graded, newer.graded, (g) => g.kind + g.ref + g.at),
    session: unionRecord(older.session, newer.session),
    lastRoute: [older.lastRoute, newer.lastRoute].filter(Boolean).sort((a, b) => a!.at.localeCompare(b!.at)).pop(),
  };
}

/**
 * Decide what to keep when this device's copy meets the synced copy.
 * - The device started blank (new install, or the app cleared its storage): never let it erase the synced copy.
 *   Anything done on the device since opening is merged on top of it.
 * - Both are real copies: the more recently changed one wins whole, so a deliberate redo or reset on one device sticks.
 */
export function reconcile(local: Progress, localStartedBlank: boolean, remote: Progress | null): Progress {
  if (!remote) return local;
  if (localStartedBlank) return isBlank(local) ? remote : { ...mergeProgress(remote, local), updatedAt: local.updatedAt };
  if (isBlank(remote)) return local;
  return (local.updatedAt ?? '') >= (remote.updatedAt ?? '') ? local : remote;
}

/** Drop autosaved state for keys starting with `prefix` (when an activity is finished or restarted). */
export function clearSession(p: Progress, prefix: string): Progress {
  if (!p.session) return p;
  const session = Object.fromEntries(Object.entries(p.session).filter(([k]) => !k.startsWith(prefix)));
  return { ...p, session };
}
