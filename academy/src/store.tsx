import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { STORAGE_KEY, isBlank, loadProgress, mergeProgress, migrate, reconcile, saveProgress, today, type Progress } from './lib/progress';
import { capability, inClaudeViewer, snapshotValue, type Db, type UserCap } from './platform';

export type SyncState = 'local' | 'connecting' | 'synced' | 'saving' | 'error';

interface Store {
  progress: Progress;
  update: (fn: (p: Progress, day: string) => Progress) => void;
  replace: (p: Progress) => void;
  sync: SyncState;
}

const Ctx = createContext<Store | null>(null);

const stamp = (p: Progress): Progress => ({ ...p, updatedAt: new Date().toISOString() });
const MIN_GAP_MS = 2500; // at most one synced write every 2.5 s; local saves happen on every change

export function StoreProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState<Progress>(() => loadProgress());
  const [sync, setSync] = useState<SyncState>(() => (inClaudeViewer() ? 'connecting' : 'local'));
  const startedBlank = useRef(isBlank(progress));
  const remote = useRef<{ db: Db; path: string } | null>(null);
  const lastWritten = useRef<string>('');
  const writing = useRef(false);
  const lastWriteAt = useRef(0);
  const latest = useRef(progress);
  latest.current = progress;

  // Local save on every change, so closing the app at any moment loses nothing on this device
  useEffect(() => saveProgress(progress), [progress]);

  /** Take in a copy written by another device. Unsynced changes here are combined with it, never thrown away. */
  const adopt = useCallback((json: string, first: boolean) => {
    if (!json || json === lastWritten.current) return;
    const remoteP = migrate(JSON.parse(json));
    const local = latest.current;
    const unsynced = JSON.stringify(local) !== lastWritten.current;
    let next: Progress;
    if (first) next = reconcile(local, startedBlank.current, remoteP);
    else if ((remoteP.updatedAt ?? '') <= (local.updatedAt ?? '')) next = local;
    else next = unsynced && !isBlank(local) ? { ...mergeProgress(local, remoteP), updatedAt: remoteP.updatedAt } : remoteP;
    lastWritten.current = json;
    if (next !== local) setProgress(next);
  }, []);

  const pull = useCallback(
    async (first: boolean) => {
      const r = remote.current;
      if (!r) return;
      const snap = snapshotValue(await r.db.doc(r.path).get()) as { json?: string } | null;
      adopt(snap?.json ?? '', first);
    },
    [adopt],
  );

  const push = useCallback(async () => {
    const r = remote.current;
    if (!r || writing.current) return;
    const json = JSON.stringify(latest.current);
    if (json === lastWritten.current) return;
    writing.current = true;
    lastWriteAt.current = Date.now();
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
  }, []);

  // Connect to synced storage when running inside the Claude app
  useEffect(() => {
    let cancelled = false;
    let unsub: (() => void) | undefined;
    (async () => {
      const [db, user] = await Promise.all([capability<Db>('db'), capability<UserCap>('user')]);
      if (cancelled) return;
      if (!db || !user) return setSync('local');
      try {
        const id = await user.id();
        if (!id || cancelled) return setSync('local');
        remote.current = { db, path: `data/users/${id}/progress` };
        await pull(true);
        if (cancelled) return;
        setSync('synced');
        // Live updates: progress made on your other device shows up here without reopening
        unsub = remote.current.db.doc(remote.current.path).onSnapshot?.(
          (snap) => {
            const v = snapshotValue(snap) as { json?: string } | null;
            if (v?.json && !writing.current) adopt(v.json, false);
          },
          () => undefined,
        );
      } catch {
        if (!cancelled) setSync('error');
      }
    })();
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [pull, adopt]);

  // Another tab on this device saved newer progress: switch to it rather than overwrite it later
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const other = migrate(JSON.parse(e.newValue));
        if ((other.updatedAt ?? '') > (latest.current.updatedAt ?? '')) setProgress(other);
      } catch {
        /* ignore a bad write */
      }
    };
    window.addEventListener('storage', on);
    return () => window.removeEventListener('storage', on);
  }, []);

  // Synced write: soon after a change, but no more often than every few seconds, one at a time
  useEffect(() => {
    if (!remote.current) return;
    const wait = Math.max(600, MIN_GAP_MS - (Date.now() - lastWriteAt.current));
    const t = window.setTimeout(push, wait);
    return () => window.clearTimeout(t);
  }, [progress, sync, push]);

  // Leaving the app: write now. Coming back: pick up anything done on another device meanwhile.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') void push();
      else void pull(false).catch(() => undefined);
    };
    const onHide = () => void push();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onHide);
    };
  }, [push, pull]);

  const update = useCallback((fn: (p: Progress, day: string) => Progress) => setProgress((p) => stamp(fn(p, today()))), []);
  const replace = useCallback((p: Progress) => setProgress(stamp(p)), []);
  return <Ctx.Provider value={{ progress, update, replace, sync }}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
}

/**
 * Drop-in replacement for useState that autosaves: the value lives in progress.session[key], so it survives
 * closing the app, reloads and switching devices. Values must be plain JSON.
 */
export function useSaved<T>(key: string, initial: T | (() => T)): [T, (v: T | ((prev: T) => T)) => void] {
  const { progress, update } = useStore();
  const [val, setVal] = useState<T>(() => {
    const s = progress.session;
    if (key && s && key in s) return s[key] as T;
    return typeof initial === 'function' ? (initial as () => T)() : initial;
  });
  const first = useRef(true);
  useEffect(() => {
    if (first.current || !key) {
      first.current = false;
      return;
    }
    update((p) => ({ ...p, session: { ...(p.session ?? {}), [key]: val } }));
  }, [val, key, update]);
  return [val, setVal];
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
