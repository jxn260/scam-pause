import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { loadProgress, migrate, newerProgress, saveProgress, today, type Progress } from './lib/progress';
import { capability, snapshotValue, type Db, type UserCap } from './platform';

export type SyncState = 'local' | 'connecting' | 'synced' | 'saving' | 'error';

interface Store {
  progress: Progress;
  update: (fn: (p: Progress, day: string) => Progress) => void;
  replace: (p: Progress) => void;
  sync: SyncState;
}

const Ctx = createContext<Store | null>(null);

const stamp = (p: Progress): Progress => ({ ...p, updatedAt: new Date().toISOString() });

export function StoreProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState<Progress>(() => loadProgress());
  const [sync, setSync] = useState<SyncState>('local');
  const remote = useRef<{ db: Db; path: string } | null>(null);
  const lastWritten = useRef<string>('');
  const writing = useRef(false);
  const latest = useRef(progress);
  latest.current = progress;

  // Local save on every change
  useEffect(() => saveProgress(progress), [progress]);

  // Connect to synced storage when running inside the claude.ai viewer
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [db, user] = await Promise.all([capability<Db>('db'), capability<UserCap>('user')]);
      if (!db || !user || cancelled) return;
      setSync('connecting');
      try {
        const id = await user.id();
        const path = `data/users/${id}/progress`;
        const snap = snapshotValue(await db.doc(path).get()) as { json?: string } | null;
        const remoteP = snap?.json ? migrate(JSON.parse(snap.json)) : null;
        if (cancelled) return;
        remote.current = { db, path };
        const winner = newerProgress(latest.current, remoteP);
        if (winner && winner !== latest.current) setProgress(winner);
        if (remoteP && winner === remoteP) lastWritten.current = JSON.stringify(remoteP);
        setSync('synced');
      } catch {
        if (!cancelled) setSync('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced write to synced storage, one write at a time, only when changed
  useEffect(() => {
    if (!remote.current) return;
    const t = window.setTimeout(async () => {
      const r = remote.current;
      if (!r || writing.current) return;
      const json = JSON.stringify(latest.current);
      if (json === lastWritten.current) return;
      writing.current = true;
      setSync('saving');
      try {
        await r.db.doc(r.path).set({ updatedAt: latest.current.updatedAt ?? '', json });
        lastWritten.current = json;
        setSync('synced');
      } catch {
        setSync('error');
      } finally {
        writing.current = false;
      }
    }, 1500);
    return () => window.clearTimeout(t);
  }, [progress, sync]);

  const update = useCallback((fn: (p: Progress, day: string) => Progress) => setProgress((p) => stamp(fn(p, today()))), []);
  const replace = useCallback((p: Progress) => setProgress(stamp(p)), []);
  return <Ctx.Provider value={{ progress, update, replace, sync }}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
}

// ---------- Tiny hash router ----------

// Routes are paths like "/lesson/m1-l1". In the URL they're encoded as a plain "#lesson--m1-l1", because
// the claude.ai viewer only passes simple #names (letters, digits, hyphens). Old "#/path" links still work.
export function toHash(route: string): string {
  const r = route.replace(/^\/+/, '');
  return '#' + (r ? r.split('/').join('--') : 'home');
}
export function fromHash(hash: string): string {
  const h = hash.replace(/^#/, '');
  if (!h || h === 'home') return '/';
  if (h.startsWith('/')) return h;
  return '/' + h.split('--').join('/');
}
export const link = toHash;

export function useRoute(): string {
  const get = () => fromHash(window.location.hash);
  const [route, setRoute] = useState(get);
  useEffect(() => {
    const on = () => {
      setRoute(get());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function navigate(to: string) {
  window.location.hash = toHash(to);
}
