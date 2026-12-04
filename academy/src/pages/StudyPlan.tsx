import { Button, Card, Page, Pill } from '../components/ui';
import { plan, sims } from '../content';
import { currentPlanDay, taskKey } from '../lib/plan';
import { addXp, today } from '../lib/progress';
import { useStore } from '../store';
import type { PlanTask } from '../types';

function routeFor(t: PlanTask): string {
  switch (t.kind) {
    case 'lesson':
      return `/lesson/${t.ref}`;
    case 'sim':
      return sims.find((s) => s.id === t.ref)?.route ?? '/practice';
    case 'case':
      return t.ref === 'generated' ? '/case' : `/case/${t.ref}`;
    case 'flashcards':
      return '/flashcards';
    case 'interview':
      return t.ref === 'stories' ? '/interview/stories' : '/interview/questions';
    case 'spanish':
      return '/spanish';
  }
}

const ICON: Record<PlanTask['kind'], string> = { lesson: '📘', sim: '🎮', case: '🎤', flashcards: '🃏', interview: '⭐', spanish: '🇲🇽' };

export default function StudyPlan() {
  const { progress, update } = useStore();
  const day = today();
  const current = currentPlanDay(progress.plan.startDate, day, plan.length);
  const done = new Set(progress.plan.done);
  const toggle = (k: string) =>
    update((p, d) => {
      const isDone = p.plan.done.includes(k);
      const next = { ...p, plan: { ...p.plan, done: isDone ? p.plan.done.filter((x) => x !== k) : [...p.plan.done, k] } };
      return isDone ? next : addXp(next, 10, d);
    });

  if (!progress.plan.startDate)
    return (
      <Page title="14-day study plan" back="/more">
        <Card>
          <p className="text-[15px]">Fourteen days of 20 to 30 minutes each. Property management and host retention come first, because that's what the hiring team reportedly cares most about. There's a full mock case on days 5, 10 and 14.</p>
          <Button className="mt-4 w-full" onClick={() => update((p) => ({ ...p, plan: { startDate: day, done: [] } }))}>Start today</Button>
        </Card>
        <div className="mt-4 space-y-1.5">
          {plan.map((d) => (
            <div key={d.day} className="flex justify-between rounded-xl bg-white px-3 py-2 text-sm shadow-sm">
              <span>Day {d.day}: {d.theme}</span>
              <span className="text-slate-500">{d.tasks.reduce((s, t) => s + t.minutes, 0)}m</span>
            </div>
          ))}
        </div>
      </Page>
    );

  return (
    <Page title="14-day study plan" back="/more" right={<button className="text-sm text-slate-500" onClick={() => confirm('Restart the plan from today?') && update((p) => ({ ...p, plan: { startDate: day, done: [] } }))}>Restart</button>}>
      <p className="mb-3 text-sm text-slate-600">Today is day {current}. Tap a task to open it, and tick it when done. You can work ahead or catch up on any day.</p>
      <div className="space-y-3">
        {plan.map((d) => {
          const keys = d.tasks.map((_, i) => taskKey(d.day, i));
          const n = keys.filter((k) => done.has(k)).length;
          const isToday = d.day === current;
          return (
            <Card key={d.day} className={isToday ? 'border-brand-500 ring-1 ring-brand-500' : ''}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold uppercase text-slate-500">Day {d.day}{isToday ? ' · today' : ''}</div>
                  <div className="font-semibold">{d.theme}</div>
                </div>
                <Pill tone={n === keys.length ? 'emerald' : 'slate'}>{n}/{keys.length}</Pill>
              </div>
              {(isToday || (current !== null && d.day > current - 2 && d.day < current + 2) || n < keys.length) && (
                <div className="mt-2 space-y-1.5">
                  {d.tasks.map((t, i) => {
                    const k = taskKey(d.day, i);
                    return (
                      <div key={k} className="flex items-center gap-2">
                        <button onClick={() => toggle(k)} aria-label={done.has(k) ? 'Mark not done' : 'Mark done'} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-lg ${done.has(k) ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-slate-300 bg-white'}`}>
                          {done.has(k) ? '✓' : ''}
                        </button>
                        <a href={`#${routeFor(t)}`} className={`flex min-h-11 flex-1 items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm ${done.has(k) ? 'text-slate-400 line-through' : ''}`}>
                          <span>{ICON[t.kind]} {t.label}</span>
                          <span className="shrink-0 pl-2 text-xs text-slate-500">{t.minutes}m</span>
                        </a>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </Page>
  );
}
