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

/** Choose the copy to keep when local and synced progress differ: the most recently updated wins. */
export function newerProgress(a: Progress | null, b: Progress | null): Progress | null {
  if (!a) return b;
  if (!b) return a;
  return (a.updatedAt ?? a.createdAt) >= (b.updatedAt ?? b.createdAt) ? a : b;
}
