import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { loadProgress, saveProgress, today, type Progress } from './lib/progress';

interface Store {
  progress: Progress;
  update: (fn: (p: Progress, day: string) => Progress) => void;
  replace: (p: Progress) => void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState<Progress>(() => loadProgress());
  useEffect(() => saveProgress(progress), [progress]);
  const update = useCallback((fn: (p: Progress, day: string) => Progress) => setProgress((p) => fn(p, today())), []);
  const replace = useCallback((p: Progress) => setProgress(p), []);
  return <Ctx.Provider value={{ progress, update, replace }}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
}

// ---------- Tiny hash router (hash routing works on GitHub Pages without 404 hacks) ----------

export function useRoute(): string {
  const get = () => window.location.hash.replace(/^#/, '') || '/';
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
  window.location.hash = to;
}
