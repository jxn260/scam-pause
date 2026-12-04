import { mulberry32, shuffle } from './rng';

export type Field = 'category' | 'priority' | 'owner' | 'action';
export interface TicketKey {
  category: string[];
  priority: string[];
  owner: string[];
  action: string[];
}
export interface TicketDef {
  id: string;
  source?: string;
  kind?: string;
  kindEs?: string;
  site: string;
  text: string;
  es: string;
  key: TicketKey;
  why: string;
}
export interface Triage {
  category: string;
  priority: string;
  owner: string;
  action: string;
  dueHours: number;
}
export interface ShiftTicket {
  def: TicketDef;
  arrival: number; // sim minutes from start of shift
  isEvent: boolean;
  triagedAt?: number;
  triage?: Triage;
}

export type Difficulty = 'easy' | 'medium' | 'hard';
export const DIFFICULTY: Record<Difficulty, { tickets: number; events: number; shiftMin: number; simMinPerSec: number }> = {
  easy: { tickets: 8, events: 1, shiftMin: 480, simMinPerSec: 1 },
  medium: { tickets: 12, events: 2, shiftMin: 480, simMinPerSec: 1.5 },
  hard: { tickets: 16, events: 3, shiftMin: 480, simMinPerSec: 2 },
};

/** Fictional practice targets: time to acknowledge+assign (min) and to resolve (h). */
export const RESPONSE_MIN: Record<string, number> = { P1: 30, P2: 120, P3: 240, P4: 480 };
export const RESOLVE_HOURS: Record<string, number> = { P1: 4, P2: 24, P3: 72, P4: 168 };

export const FIELD_POINTS: Record<Field | 'due', number> = { category: 25, priority: 25, owner: 20, action: 20, due: 10 };
const PRI_ORDER = ['P1', 'P2', 'P3', 'P4'];

export interface TriageScore {
  points: number; // 0..100
  fields: Record<Field | 'due', { ok: boolean; partial?: boolean; points: number }>;
}

/** Score one triage decision against the answer key. Any accepted value earns full credit; priority one step off earns half. */
export function scoreTriage(key: TicketKey, t: Triage): TriageScore {
  const fields = {} as TriageScore['fields'];
  for (const f of ['category', 'owner', 'action'] as const) {
    const ok = key[f].includes(t[f]);
    fields[f] = { ok, points: ok ? FIELD_POINTS[f] : 0 };
  }
  const pOk = key.priority.includes(t.priority);
  const dist = Math.min(...key.priority.map((p) => Math.abs(PRI_ORDER.indexOf(p) - PRI_ORDER.indexOf(t.priority))));
  fields.priority = pOk ? { ok: true, points: 25 } : dist === 1 ? { ok: false, partial: true, points: 12 } : { ok: false, points: 0 };
  // Due date should match the resolve target of the priority the key expects (or the one chosen, if that's accepted).
  const targetPri = pOk ? t.priority : key.priority[0];
  const dueOk = t.dueHours === RESOLVE_HOURS[targetPri];
  fields.due = { ok: dueOk, points: dueOk ? FIELD_POINTS.due : 0 };
  const points = Object.values(fields).reduce((s, f) => s + f.points, 0);
  return { points, fields };
}

/** The priority used for the response clock: the key's most urgent accepted priority. */
export function keyPriority(key: TicketKey): string {
  return [...key.priority].sort((a, b) => PRI_ORDER.indexOf(a) - PRI_ORDER.indexOf(b))[0];
}

export function responseDeadline(t: ShiftTicket): number {
  return t.arrival + RESPONSE_MIN[keyPriority(t.def.key)];
}

export function withinSla(t: ShiftTicket): boolean {
  return t.triagedAt !== undefined && t.triagedAt <= responseDeadline(t);
}

/**
 * Live SLA rate: met / (triaged + untriaged already past deadline).
 * Returns null when nothing is measurable yet.
 */
export function slaRate(tickets: ShiftTicket[], now: number): number | null {
  let met = 0;
  let measured = 0;
  for (const t of tickets) {
    if (t.arrival > now) continue;
    if (t.triagedAt !== undefined) {
      measured++;
      if (withinSla(t)) met++;
    } else if (now > responseDeadline(t)) {
      measured++;
    }
  }
  return measured ? met / measured : null;
}

/** Build a shift: random tickets + events, arrivals spread across the first ~85% of the shift, sorted. */
export function buildShift(seed: number, difficulty: Difficulty, bank: TicketDef[], events: TicketDef[]): ShiftTicket[] {
  const cfg = DIFFICULTY[difficulty];
  const rnd = mulberry32(seed);
  const chosen = shuffle(rnd, bank).slice(0, cfg.tickets);
  const evs = shuffle(rnd, events).slice(0, cfg.events);
  const window = Math.round(cfg.shiftMin * 0.85);
  const tickets: ShiftTicket[] = chosen.map((def, i) => ({
    def,
    // stratified arrivals so the queue doesn't bunch up
    arrival: Math.round(((i + rnd() * 0.9) / cfg.tickets) * window),
    isEvent: false,
  }));
  evs.forEach((def, i) => {
    tickets.push({ def, arrival: Math.round(((i + 0.5 + (rnd() - 0.5) * 0.6) / cfg.events) * window), isEvent: true });
  });
  tickets[0].arrival = 0; // something to do right away
  return tickets.sort((a, b) => a.arrival - b.arrival);
}

export interface ShiftResult {
  quality: number; // 0..100 mean triage points (untriaged = 0)
  sla: number; // 0..100
  score: number; // 0..100
  triaged: number;
  total: number;
}

/** Final score: 70% decision quality, 30% speed (SLA rate at end of shift). */
export function shiftResult(tickets: ShiftTicket[], endTime: number): ShiftResult {
  const arrived = tickets.filter((t) => t.arrival <= endTime);
  const pts = arrived.map((t) => (t.triage ? scoreTriage(t.def.key, t.triage).points : 0));
  const quality = arrived.length ? pts.reduce((a, b) => a + b, 0) / arrived.length : 0;
  // At shift end, anything untriaged counts as missed.
  const met = arrived.filter(withinSla).length;
  const sla = arrived.length ? (met / arrived.length) * 100 : 0;
  return {
    quality: Math.round(quality),
    sla: Math.round(sla),
    score: Math.round(0.7 * quality + 0.3 * sla),
    triaged: arrived.filter((t) => t.triage).length,
    total: arrived.length,
  };
}

export function formatClock(simMin: number, startHour = 8): string {
  const total = startHour * 60 + Math.floor(simMin);
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  const ap = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ap}`;
}
