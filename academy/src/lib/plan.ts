/** Which plan day (1-based) today is, given a start date; null if not started. Days past the end stay on the last day. */
export function currentPlanDay(startDate: string | null, day: string, length: number): number | null {
  if (!startDate || !length) return null;
  const a = Date.UTC(+startDate.slice(0, 4), +startDate.slice(5, 7) - 1, +startDate.slice(8, 10));
  const b = Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
  const n = Math.floor((b - a) / 86400000) + 1;
  return Math.max(1, Math.min(length, n));
}

export const taskKey = (day: number, index: number) => `${day}:${index}`;
