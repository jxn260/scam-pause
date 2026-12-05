import { useEffect, useRef, useState } from 'react';
import { Button } from './ui';
import { useSaved } from '../store';

/** A pausable countdown. With saveKey it autosaves, and comes back paused at the same time after the app is closed. */
export function useCountdown(initialSec: number, saveKey?: string) {
  const [saved, setSaved] = useSaved(saveKey ? `timer:${saveKey}` : '', { total: initialSec, elapsed: 0 });
  const [total, setTotal] = useState(saveKey ? saved.total : initialSec);
  const [elapsed, setElapsed] = useState(saveKey ? saved.elapsed : 0);
  const [running, setRunning] = useState(false);
  const startRef = useRef<number | null>(null);
  const baseRef = useRef(saveKey ? saved.elapsed : 0);
  const lastSave = useRef(0);
  useEffect(() => {
    if (!saveKey) return;
    if (!running || Date.now() - lastSave.current > 2000) {
      lastSave.current = Date.now();
      setSaved({ total, elapsed: Math.round(elapsed) });
    }
  }, [saveKey, total, elapsed, running, setSaved]);
  useEffect(() => {
    const hide = () => document.visibilityState === 'hidden' && setRunning(false);
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);
  useEffect(() => {
    if (!running) return;
    startRef.current = Date.now();
    const id = window.setInterval(() => setElapsed(baseRef.current + (Date.now() - (startRef.current ?? Date.now())) / 1000), 250);
    return () => {
      baseRef.current += (Date.now() - (startRef.current ?? Date.now())) / 1000;
      window.clearInterval(id);
    };
  }, [running]);
  const reset = (sec = total) => {
    setRunning(false);
    baseRef.current = 0;
    setElapsed(0);
    setTotal(sec);
  };
  return { total, elapsed, remaining: total - elapsed, running, start: () => setRunning(true), pause: () => setRunning(false), reset };
}

export const fmtSec = (s: number) => {
  const neg = s < 0;
  const a = Math.abs(Math.round(s));
  return `${neg ? '-' : ''}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`;
};

export function TimerCard({ label, presets, defaultMin, saveKey }: { label: string; presets: number[]; defaultMin: number; saveKey?: string }) {
  const t = useCountdown(defaultMin * 60, saveKey);
  const over = t.remaining < 0;
  return (
    <div className={`rounded-2xl border p-4 ${over ? 'border-rose-300 bg-rose-50' : 'border-slate-200 bg-white'}`}>
      <div className="text-xs font-semibold uppercase text-slate-500">{label}</div>
      <div className={`my-1 text-5xl font-bold tabular-nums ${over ? 'text-rose-600' : ''}`}>{fmtSec(t.remaining)}</div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {presets.map((m) => (
          <button key={m} onClick={() => t.reset(m * 60)} className={`min-h-9 rounded-full border px-3 text-sm ${t.total === m * 60 ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-300'}`}>
            {m} min
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        {t.running ? (
          <Button variant="secondary" className="flex-1" onClick={t.pause}>Pause</Button>
        ) : (
          <Button className="flex-1" onClick={t.start}>{t.elapsed > 0 ? 'Resume' : 'Start'}</Button>
        )}
        <Button variant="secondary" onClick={() => t.reset()}>Reset</Button>
      </div>
    </div>
  );
}
