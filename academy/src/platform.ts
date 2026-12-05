// Optional platform capabilities. Inside the claude.ai viewer, `window.claude.use(name)` provides
// synced storage (db), the viewer's identity (user), AI grading (sample), dictation and downloads.
// Everywhere else (GitHub Pages, local dev) every capability resolves to null and the app falls back
// to localStorage, the built-in rubric grader, typing, and copy-to-clipboard.

type Use = (name: string) => Promise<unknown>;

function getUse(): Use | null {
  const c = (globalThis as unknown as { claude?: { use?: Use } }).claude;
  return c && typeof c.use === 'function' ? c.use.bind(c) : null;
}

const cache = new Map<string, Promise<unknown>>();

/** Resolve a capability or null. Never throws, and gives up after 10 s. */
export function capability<T>(name: string): Promise<T | null> {
  if (!cache.has(name)) {
    const use = getUse();
    const p = !use
      ? Promise.resolve(null)
      : Promise.race([use(name).catch(() => null), new Promise((r) => setTimeout(() => r(null), 10000))]);
    cache.set(name, p);
  }
  return cache.get(name) as Promise<T | null>;
}

export const inClaudeViewer = () => getUse() !== null;

// ---- Minimal shapes of the capabilities we use ----
export interface DbDoc {
  get(): Promise<{ exists?: boolean; data?: () => unknown } | unknown>;
  set(value: Record<string, unknown>): Promise<unknown>;
  onSnapshot?(next: (snap: unknown) => void, error?: (e: unknown) => void): () => void;
}
export interface Db {
  doc(path: string): DbDoc;
}
export interface UserCap {
  id(): Promise<string>;
}
export interface SampleFn {
  (input: string | { role: 'user' | 'assistant'; content: string }[], opts?: Record<string, unknown>): Promise<{ text: string; truncated?: boolean }>;
  json?: (input: string | { role: 'user' | 'assistant'; content: string }[], opts?: Record<string, unknown>) => Promise<unknown>;
}
export interface Dictation {
  start(): Promise<unknown>;
  stop(): Promise<unknown>;
  onPartial(cb: (e: { text: string }) => void): unknown;
  onFinal(cb: (e: { text: string }) => void): unknown;
  onState(cb: (e: { state: string; reason?: string }) => void): unknown;
}
export interface Downloads {
  save(file: { filename: string; data: string | Blob }): Promise<unknown>;
}

/** Normalize whatever a db get() returns into a plain value (or null). */
export function snapshotValue(snap: unknown): unknown {
  if (!snap) return null;
  const s = snap as { exists?: boolean | (() => boolean); data?: unknown };
  const exists = typeof s.exists === 'function' ? s.exists() : s.exists;
  if (exists === false) return null;
  if (typeof s.data === 'function') return (s.data as () => unknown)();
  if (s.data !== undefined) return s.data;
  return snap;
}
