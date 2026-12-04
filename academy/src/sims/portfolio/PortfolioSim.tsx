import { useState } from 'react';
import { Bar, Button, Card, Fictional, Page, Pill, Stat, money, ConfirmButton } from '../../components/ui';
import data from '../../content/sims/portfolio.json';
import { recordSim } from '../../lib/progress';
import { actionBlocked, actionCost, annualRevenue, applyAction, endMonth, initGame, portfolioMetrics, portfolioScore, rating, renewalProbability, revenueAtRisk, type Action, type Config, type GameState, type SiteDef, type SiteState } from '../../lib/portfolio';
import { useStore } from '../../store';

const cfg = data as unknown as Config;
const SAVE_KEY = 'cam-academy-portfolio-game';

function Spark({ values, max, min = 0, label, fmt }: { values: number[]; max: number; min?: number; label: string; fmt: (n: number) => string }) {
  const w = 160;
  const h = 44;
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * w},${h - ((v - min) / Math.max(0.0001, max - min)) * h}`).join(' ');
  return (
    <div className="rounded-xl bg-slate-100 p-2.5">
      <div className="flex justify-between text-xs text-slate-500">
        <span>{label}</span>
        <span className="font-semibold text-slate-800">{fmt(values.at(-1) ?? 0)}</span>
      </div>
      <svg viewBox={`-2 -2 ${w + 4} ${h + 4}`} className="mt-1 h-11 w-full" preserveAspectRatio="none" aria-hidden>
        <polyline points={pts} fill="none" stroke="#0d9488" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

function SiteCard({ s, st, onAct }: { s: SiteState; st: GameState; onAct: (a: Action) => void }) {
  const [open, setOpen] = useState(false);
  const left = s.expires - st.month;
  const r = rating(s);
  const actions: { a: Action; label: string }[] = [
    { a: { type: 'visit', site: s.id }, label: 'Site visit' },
    { a: { type: 'call', site: s.id }, label: 'Call the host' },
    { a: { type: 'repair', site: s.id }, label: `Dispatch repair (${money(cfg.repairCost)})` },
    { a: { type: 'negotiate', site: s.id }, label: `Negotiate renewal (${Math.round(renewalProbability(s) * 100)}% chance)` },
    { a: { type: 'costShare', site: s.id }, label: `Offer cost share (${money(cfg.costShareCost)})` },
    ...cfg.upgrades.map((u) => ({ a: { type: 'upgrade', site: s.id, upgrade: u.id } as Action, label: `${u.name} (${money(u.cost)})` })),
  ];
  return (
    <Card className={`!p-3 ${s.status === 'lost' ? 'opacity-50' : ''}`}>
      <button className="block w-full text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate font-semibold">{s.name}</div>
            <div className="text-xs text-slate-500">{s.type} · {s.stalls} stalls · {s.sessions.toLocaleString()} sessions/mo</div>
          </div>
          {s.status === 'lost' ? <Pill tone="rose">Lost</Pill> : s.status === 'renewed' ? <Pill tone="emerald">Renewed</Pill> : <Pill tone={left <= 3 ? 'rose' : left <= 6 ? 'amber' : 'slate'}>Expires in {left} mo</Pill>}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
          <div>
            <div className="flex justify-between"><span className="text-slate-500">Site health</span><span>{Math.round(s.health)}</span></div>
            <Bar value={s.health} color={s.health < 50 ? 'bg-rose-500' : 'bg-brand-600'} />
          </div>
          <div>
            <div className="flex justify-between"><span className="text-slate-500">Host mood</span><span>{Math.round(s.mood)}</span></div>
            <Bar value={s.mood} color={s.mood < 45 ? 'bg-rose-500' : s.mood < 60 ? 'bg-amber-500' : 'bg-emerald-500'} />
          </div>
          <div className="text-slate-600">⭐ {r.toFixed(2)} rating · amenities {s.amenity.toFixed(1)}/5</div>
          <div className="text-right text-slate-600">At risk {money(revenueAtRisk(s, cfg.revenuePerSession))}/yr</div>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {s.issueKnown && s.issue && <Pill tone="rose">⚠︎ {s.issue}</Pill>}
          {s.oldLighting && <Pill tone="amber">Old lighting</Pill>}
          {s.costShare && <Pill tone="violet">Cost share</Pill>}
          {s.upgrades.map((u) => <Pill key={u} tone="brand">{cfg.upgrades.find((x) => x.id === u)?.name}</Pill>)}
        </div>
      </button>
      {open && s.status !== 'lost' && (
        <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
          {actions.map(({ a, label }) => {
            const why = actionBlocked(st, a, cfg);
            return (
              <button key={label} disabled={!!why} onClick={() => onAct(a)} className="block min-h-11 w-full rounded-xl border border-slate-200 px-3 py-2 text-left text-sm active:bg-slate-50 disabled:bg-slate-50 disabled:text-slate-400">
                {label}
                {why && <span className="block text-xs">{why}</span>}
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export default function PortfolioSim() {
  const { progress, update } = useStore();
  const [st, setSt] = useState<GameState | null>(() => {
    if (progress.portfolioGame) return progress.portfolioGame as GameState;
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? (JSON.parse(raw) as GameState) : null;
    } catch {
      return null;
    }
  });
  const [monthLog, setMonthLog] = useState<number | null>(null);
  const save = (s: GameState | null) => {
    setSt(s);
    // Kept in progress so an unfinished year syncs across devices
    update((p) => ({ ...p, portfolioGame: s ?? undefined }));
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* storage unavailable */
    }
  };

  if (!st)
    return (
      <Page title="Host Portfolio Manager" back="/practice">
        <Fictional text={data.disclaimer} />
        <Card className="mb-3">
          <p className="text-[15px]">You own 10 host sites for 12 months. Every month you get <strong>{cfg.actionsPerMonth} actions</strong> and an annual budget of <strong>{money(cfg.annualBudget)}</strong>.</p>
          <ul className="mt-2 list-disc pl-5 text-sm text-slate-600">
            <li><strong>Site visits</strong> lift host mood and reveal hidden issues you can't see from tickets.</li>
            <li><strong>Calls</strong> are cheap relationship upkeep. Hosts you ignore for 3+ months cool off.</li>
            <li><strong>Repairs</strong> work best on issues you've confirmed with a visit.</li>
            <li><strong>Upgrades</strong> raise amenities, sessions and the customer rating. Restroom access needs host trust.</li>
            <li><strong>Renewal talks</strong> open 3 months before expiry, and the chance of success is shown. If an agreement reaches expiry unsigned, you get one last attempt at a penalty.</li>
            <li>Score: 50% retention, 30% customer rating, 20% staying on budget.</li>
          </ul>
          <p className="mt-2 text-sm text-slate-600">Tip: rank sites by revenue at risk and months to expiry, and spend visits where both are high.</p>
        </Card>
        <Button className="w-full" onClick={() => save(initGame(Date.now() % 1e6, data.sites as SiteDef[], cfg))}>Start year</Button>
      </Page>
    );

  const finished = st.month > cfg.months;
  const m = portfolioMetrics(st);
  const sorted = [...st.sites].sort((a, b) => (a.status === 'lost' ? 1 : 0) - (b.status === 'lost' ? 1 : 0) || a.expires - b.expires);

  if (finished) {
    const sc = portfolioScore(st, cfg);
    return (
      <Page title="Year in review" back="/practice">
        <div className="mb-3 grid grid-cols-2 gap-2">
          <Stat label="Score" value={sc.score} />
          <Stat label="Retention" value={`${sc.retention}%`} sub={`${m.renewed} renewed · ${m.lost} lost`} />
          <Stat label="Avg rating" value={sc.rating.toFixed(2)} sub="sessions-weighted" />
          <Stat label="Spend" value={money(st.spend)} sub={`of ${money(cfg.annualBudget)}`} />
        </div>
        <div className="mb-3 grid grid-cols-2 gap-2">
          <Spark label="Retention" values={st.history.map((h) => h.retention * 100)} max={100} fmt={(n) => `${Math.round(n)}%`} />
          <Spark label="Rating" values={st.history.map((h) => h.rating)} min={3} max={5} fmt={(n) => n.toFixed(2)} />
          <Spark label="Cumulative spend" values={st.history.map((h) => h.spend)} max={cfg.annualBudget} fmt={(n) => money(n)} />
          <Spark label="Avg host mood" values={st.history.map((h) => h.mood)} max={100} fmt={(n) => String(Math.round(n))} />
        </div>
        <Card className="mb-3 bg-brand-50">
          <div className="text-sm font-semibold text-brand-900">🎤 Interview angle</div>
          <p className="mt-1 text-sm">"I run a renewal calendar starting 12 months out. I rank hosts by revenue at risk and relationship health, I put site visits where both are worst, and I go into every renewal with fixes already delivered. That's how I kept a 30+ account book renewing at Sun Life, and the same discipline applies to hosts."</p>
        </Card>
        <h2 className="mb-2 font-semibold">Month by month</h2>
        <div className="space-y-1 text-sm">
          {st.log.map((l, i) => (
            <div key={i} className={l.tone === 'bad' ? 'text-rose-700' : l.tone === 'good' ? 'text-emerald-800' : 'text-slate-700'}>
              M{l.month}: {l.text}
            </div>
          ))}
        </div>
        <Button className="mt-4 w-full" onClick={() => save(null)}>New year</Button>
      </Page>
    );
  }

  const act = (a: Action) => save(applyAction(st, a, cfg));
  const lastLog = monthLog !== null ? st.log.filter((l) => l.month === monthLog) : [];

  return (
    <Page title={`Month ${st.month} of ${cfg.months}`} back="/practice" right={<ConfirmButton plain confirmText="Abandon year?" onConfirm={() => save(null)}>Reset</ConfirmButton>}>
      <div className="sticky top-[60px] z-10 -mx-4 mb-3 grid grid-cols-4 gap-1.5 bg-slate-50 px-4 pb-2">
        <Stat label="Actions" value={st.actionsLeft} />
        <Stat label="Budget left" value={`$${Math.round((cfg.annualBudget - st.spend) / 1000)}k`} />
        <Stat label="Retention" value={`${Math.round(m.retention * 100)}%`} />
        <Stat label="Rating" value={m.avgRating.toFixed(2)} />
      </div>
      {lastLog.length > 0 && (
        <Card className="mb-3 border-violet-300 bg-violet-50">
          <div className="text-sm font-semibold text-violet-900">Month {monthLog} recap</div>
          <ul className="mt-1 space-y-1 text-sm">
            {lastLog.map((l, i) => <li key={i}>• {l.text}</li>)}
          </ul>
          <Button variant="ghost" className="!px-0" onClick={() => setMonthLog(null)}>Dismiss</Button>
        </Card>
      )}
      <p className="mb-2 text-xs text-slate-500">Tap a site for actions. Sorted by expiry. Revenue at risk = annual sessions × {money(cfg.revenuePerSession)} × (1 − renewal chance).</p>
      <div className="space-y-2">
        {sorted.map((s) => <SiteCard key={s.id} s={s} st={st} onAct={act} />)}
      </div>
      <Button className="mt-4 w-full" onClick={() => {
        const next = endMonth(st, cfg);
        setMonthLog(st.month);
        save(next);
        if (next.month > cfg.months) {
          const sc = portfolioScore(next, cfg);
          update((p, day) => recordSim(p, 'portfolio', sc.score, day, `retention ${sc.retention}%, rating ${sc.rating}`));
        }
      }}>
        End month {st.month}{st.actionsLeft > 0 ? ` (${st.actionsLeft} actions unused)` : ''} ›
      </Button>
      <p className="mt-2 text-center text-xs text-slate-400">Total annual revenue under management: {money(st.sites.filter((s) => s.status !== 'lost').reduce((a, s) => a + annualRevenue(s, cfg.revenuePerSession), 0))} · next action cost shown on each button · {actionCost({ type: 'visit', site: '' }, cfg) === 0 ? 'visits and calls are free' : ''}</p>
    </Page>
  );
}
