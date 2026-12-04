import type { CardState } from './progress';

/** Leitner spaced repetition: box n is reviewed again after INTERVALS[n] days. */
export const INTERVALS = [0, 1, 2, 4, 8, 16];
export const MAX_BOX = 5;

export function addDays(day: string, n: number): string {
  const d = new Date(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)));
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function reviewCard(state: CardState | undefined, knewIt: boolean, day: string): CardState {
  const box = knewIt ? Math.min(MAX_BOX, (state?.box ?? 1) + 1) : 1;
  return { box, due: addDays(day, INTERVALS[box]) };
}

export function isDue(state: CardState | undefined, day: string): boolean {
  return !state || state.due <= day;
}

/** Cards due today, new cards last, capped. */
export function dueCards<T extends { id: string }>(cards: T[], states: Record<string, CardState>, day: string, limit = 20): T[] {
  const due = cards.filter((c) => states[c.id] && isDue(states[c.id], day));
  const fresh = cards.filter((c) => !states[c.id]);
  return [...due, ...fresh].slice(0, limit);
}

/** Mastery 0..1: box 5 = mastered, unseen = 0. */
export function mastery(ids: string[], states: Record<string, CardState>): number {
  if (!ids.length) return 0;
  const sum = ids.reduce((s, id) => s + (states[id] ? (states[id].box - 1) / (MAX_BOX - 1) : 0), 0);
  return sum / ids.length;
}
