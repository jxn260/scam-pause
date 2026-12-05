import { useMemo } from 'react';
import { Bar, Button, Card, Choice, Fictional, Page, Pill, Stat, money, pct, scoreTone } from '../../components/ui';
import { TimerCard, fmtSec, useCountdown } from '../../components/Timer';
import austin from '../../content/cases/austin.json';
import houston from '../../content/cases/houston.json';
import { RUBRIC, analyzeIssues, analyzeRenewals, generateCase, gradeAnswer, mathScore, modelAnswer, rootCauseScore, slideTitleIssues, type CaseData, type IssuesCase, type RenewalsCase } from '../../lib/cases';
import { recordSim } from '../../lib/progress';
import { useSaved, useStore } from '../../store';

function loadCase(id: string | undefined): CaseData | null {
  if (id === 'austin') return austin as IssuesCase;
  if (id === 'houston') return houston as RenewalsCase;
  const m = id?.match(/^gen-(issues|renewals)-(\d+)$/);
  return m ? generateCase(Number(m[2]), m[1] as 'issues' | 'renewals') : null;
}

const TABS = ['Brief', 'Prep', 'Numbers', 'Slides', 'Present', 'Score'] as const;
type Tab = (typeof TABS)[number];

function IssuesData({ c }: { c: IssuesCase }) {
  const a = analyzeIssues(c);
  return (
    <>
      <h3 className="mb-2 mt-4 font-semibold">Tickets by site (90 days)</h3>
      <div className="space-y-2">
        {c.sites.map((s) => {
          const total = Object.values(s.counts).reduce((x, y) => x + y, 0);
          return (
            <Card key={s.id} className="!p-3">
              <div className="flex justify-between gap-2">
                <span className="font-medium">{s.id} · {s.name}</span>
                <span className="font-semibold tabular-nums">{total}</span>
              </div>
              {s.note && <p className="text-xs text-slate-500">{s.note}</p>}
              <div className="mt-1.5 flex flex-wrap gap-1">
                {c.categories.filter((k) => s.counts[k]).map((k) => (
                  <Pill key={k}>{c.categoryNames[k]} {s.counts[k]}</Pill>
                ))}
              </div>
            </Card>
          );
        })}
      </div>
      <h3 className="mb-2 mt-4 font-semibold">By category</h3>
      <div className="space-y-2">
        {c.categories.map((k) => {
          const count = c.sites.reduce((s, x) => s + (x.counts[k] ?? 0), 0);
          return (
            <Card key={k} className="!p-3">
              <div className="flex justify-between text-sm">
                <span className="font-medium">{c.categoryNames[k]}</span>
                <span>{count} tickets</span>
              </div>
              <div className="mt-1 grid grid-cols-2 text-xs text-slate-600">
                <span>Met SLA: {c.metByCategory[k]}</span>
                <span>Avg cost/ticket: {money(c.costPerTicket[k])}</span>
              </div>
            </Card>
          );
        })}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Stat label="Quarter budget" value={money(c.budget)} />
        <Stat label="SLA target" value={pct(c.slaTarget)} />
      </div>
      <Card className="mt-3 !p-3 text-sm">
        <div className="font-medium">Vendors</div>
        {c.vendors.map((v) => <div key={v.name}>{v.name}: <span className="text-slate-600">{v.sla}</span></div>)}
        <div className="mt-2 font-medium">Option on the table</div>
        <div>LED retrofit: {money(c.led.costPerSite)} per site, cuts about {pct(c.led.reduction)} of lighting calls (candidate sites: {c.led.sites.join(', ')}).</div>
      </Card>
      <p className="mt-2 text-xs text-slate-400">Hint: total tickets {a.total}. Do the rest of the math yourself.</p>
    </>
  );
}

function RenewalsData({ c }: { c: RenewalsCase }) {
  return (
    <>
      <h3 className="mb-2 mt-4 font-semibold">Host sites</h3>
      <div className="space-y-2">
        {c.sites.map((s) => (
          <Card key={s.id} className="!p-3">
            <div className="flex justify-between gap-2">
              <span className="font-medium">{s.name}</span>
              <Pill tone={s.expiresIn <= 4 ? 'rose' : s.expiresIn <= 7 ? 'amber' : 'slate'}>{s.expiresIn} mo</Pill>
            </div>
            <div className="mt-1 grid grid-cols-3 text-xs text-slate-600">
              <span>{s.stalls} stalls</span>
              <span>{s.sessions.toLocaleString()}/mo</span>
              <span>⭐ {s.rating}</span>
            </div>
            <p className="mt-1 text-sm">{s.notes}</p>
            <div className="text-xs text-slate-500">Host sentiment: {s.sentiment}</div>
          </Card>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Budget" value={money(c.budget)} />
        <Stat label="Visits" value={c.visits} />
        <Stat label="$/session" value={money(c.revenuePerSession)} />
      </div>
      <h3 className="mb-2 mt-4 font-semibold">Upgrade options</h3>
      <div className="space-y-1.5">
        {c.options.map((o) => (
          <div key={o.id} className="flex justify-between rounded-xl bg-white px-3 py-2 text-sm shadow-sm">
            <span>{c.sites.find((s) => s.id === o.site)?.name}: {o.name}</span>
            <span className="tabular-nums">{money(o.cost)}</span>
          </div>
        ))}
      </div>
      <Card className="mt-3 !p-3 text-sm">
        <div className="font-medium">Practice risk model</div>
        <p className="text-slate-600">{c.model.explain}</p>
        <p className="mt-1 text-xs text-slate-500">Risk reduction assumed per option: {c.options.map((o) => `${o.id} ${Math.round(o.deltaChurn * 100)}pt`).join(' · ')}</p>
      </Card>
    </>
  );
}

function ModelReveal({ c, answers }: { c: CaseData; answers: Record<string, string | string[]> }) {
  const m = modelAnswer(c);
  const fmt = (spec: (typeof m.specs)[number], v: unknown): string => {
    if (v === undefined || v === '') return '—';
    if (Array.isArray(v)) return v.map((id) => spec.options?.find((o) => o.id === id)?.label ?? id).join('; ') || '—';
    if (spec.type === 'select') return spec.options?.find((o) => o.id === v)?.label ?? String(v);
    return spec.unit === '$' ? money(Number(v)) : spec.unit === '%' ? `${v}%` : `${v}${spec.unit ? ` ${spec.unit}` : ''}`;
  };
  return (
    <>
      <h3 className="mb-2 mt-5 text-lg font-semibold">Model answer</h3>
      <Card className="mb-3 border-brand-500 bg-brand-50">
        <div className="text-xs font-semibold uppercase text-brand-700">Headline</div>
        <p className="mt-1 font-medium">{m.headline}</p>
      </Card>
      <div className="space-y-2">
        {m.specs.map((s) => {
          const g = gradeAnswer(s, m.values[s.id], answers[s.id]);
          return (
            <Card key={s.id} className="!p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{s.label}</span>
                <Pill tone={g >= 1 ? 'emerald' : g > 0 ? 'amber' : 'rose'}>{g >= 1 ? '✓' : g > 0 ? '~' : '✗'}</Pill>
              </div>
              <div className="mt-1 text-sm"><span className="text-slate-500">You:</span> {fmt(s, answers[s.id])}</div>
              <div className="text-sm"><span className="text-slate-500">Model:</span> {fmt(s, m.values[s.id])}</div>
            </Card>
          );
        })}
      </div>
      {c.kind === 'issues' ? <IssuesModel c={c} /> : <RenewalsModel c={c} />}
      <h3 className="mb-2 mt-4 font-semibold">Model slide outline</h3>
      <ol className="space-y-1.5">
        {m.slides.map((s, i) => (
          <li key={i} className="rounded-xl bg-white p-3 text-sm shadow-sm"><span className="mr-1 font-semibold text-slate-400">{i + 1}.</span>{s}</li>
        ))}
      </ol>
    </>
  );
}

function IssuesModel({ c }: { c: IssuesCase }) {
  const a = analyzeIssues(c);
  return (
    <Card className="mt-3">
      <div className="font-semibold">Pareto of tickets</div>
      <div className="mt-2 space-y-1.5">
        {a.pareto.map((x) => (
          <div key={x.cat} className="text-xs">
            <div className="flex justify-between"><span>{x.name}: {x.count} ({pct(x.share)}), SLA {pct(x.slaRate)}</span><span className="text-slate-500">cum {pct(x.cumShare)}</span></div>
            <Bar value={x.share * 100 * 2.5} color={x.slaRate < 0.8 ? 'bg-rose-500' : 'bg-brand-600'} />
          </div>
        ))}
      </div>
      <div className="mt-3 space-y-1 text-sm">
        <div>SLA {pct(a.sla, 1)} = {a.met}/{a.total}. Hitting 90% at this volume needs {a.neededMet} met, which is {a.neededMet - a.met} more.</div>
        <div>Spend {money(a.spend)} vs {money(c.budget)}: {a.variance >= 0 ? 'over' : 'under'} by {money(Math.abs(a.variance))}. Cost per ticket {money(a.costPerTicket)}.</div>
        <div>LED: {a.led.calls} lighting calls at the retrofit sites × {pct(c.led.reduction)} = {a.led.avoidedPerQuarter.toFixed(1)} avoided per quarter × {money(c.costPerTicket.lighting)} = {money(a.led.savingsPerQuarter)}/quarter. Cost {money(a.led.cost)}, so payback is {a.led.paybackMonths.toFixed(1)} months.</div>
        <div>Projected SLA after the plan: <strong>{pct(a.projectedSla, 1)}</strong>. <span className="text-slate-500">{a.projectionNote}</span></div>
        <div className="pt-1 font-medium">Root causes</div>
        {c.rootCauses.filter((r) => r.planted).map((r) => <div key={r.id}>• {r.text}</div>)}
      </div>
    </Card>
  );
}

function RenewalsModel({ c }: { c: RenewalsCase }) {
  const a = analyzeRenewals(c);
  return (
    <Card className="mt-3">
      <div className="font-semibold">Ranking (revenue at risk ÷ months left)</div>
      <div className="mt-2 space-y-2">
        {a.ranked.map((s, i) => (
          <div key={s.id} className="text-sm">
            <div className="flex justify-between"><span className="font-medium">{i + 1}. {s.name}</span><span className="tabular-nums">{money(s.priority)}/mo</span></div>
            <div className="text-xs text-slate-500">{money(s.annualRevenue)}/yr × {pct(s.risk)} risk = {money(s.atRisk)} at risk · {s.expiresIn} mo left</div>
          </div>
        ))}
      </div>
      <div className="mt-3 text-sm">
        <div className="font-medium">Allocation ({money(a.spend)}, reserve {money(a.reserve)})</div>
        {a.allocationDetail.map((o) => (
          <div key={o.id}>• {c.sites.find((s) => s.id === o.site)?.name}: {o.name}, {money(o.cost)} → protects ~{money(o.value)} ({o.ratio === Infinity ? 'free' : `${o.ratio.toFixed(1)}×`})</div>
        ))}
        <div className="mt-1">Total at risk {money(a.totalAtRisk)} → about {money(a.atRiskAfter)} after the plan.</div>
        {c.rootCauses.filter((r) => r.planted).length > 0 && <div className="pt-2 font-medium">Key insights</div>}
        {c.rootCauses.filter((r) => r.planted).map((r) => <div key={r.id}>• {r.text}</div>)}
      </div>
    </Card>
  );
}

export default function CaseStudio({ param }: { param?: string }) {
  const c = useMemo(() => loadCase(param), [param]);
  const { progress, update } = useStore();
  const [tab, setTab] = useSaved<Tab>(`case:${param}:tab`, 'Brief');
  const [rubric, setRubric] = useSaved<Record<string, number>>(`case:${param}:rubric`, {});
  const [submitted, setSubmitted] = useSaved(`case:${param}:submitted`, false);
  const [slideIdx, setSlideIdx] = useSaved(`case:${param}:slide`, 0);
  const pres = useCountdown(10 * 60, `case:${param}:present`);
  if (!c) return <Page title="Case not found" back="/case">Unknown case.</Page>;
  const id = c.id;
  const draft = progress.caseDrafts[id] ?? { scratch: '', slides: Array(8).fill(''), notes: Array(8).fill(''), answers: {} };
  const setDraft = (patch: Partial<typeof draft>) => update((p) => ({ ...p, caseDrafts: { ...p.caseDrafts, [id]: { ...draft, ...patch } } }));
  const m = modelAnswer(c);
  const ms = mathScore(m, draft.answers);
  const rcPicked = (draft.answers.__rc as string[]) ?? [];
  const auto = { math: Math.round((ms / 100) * 4), root: rootCauseScore(c.rootCauses, rcPicked) };
  const total = RUBRIC.reduce((s, r) => s + (r.id === 'math' ? auto.math : r.id === 'root' ? auto.root : rubric[r.id] ?? 0), 0);

  return (
    <Page title={c.title} back="/case">
      <div className="-mx-4 mb-3 flex gap-1 overflow-x-auto px-4 pb-1">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`min-h-10 shrink-0 rounded-full px-3.5 text-sm font-medium ${tab === t ? 'bg-slate-800 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'Brief' && (
        <>
          <Fictional text={c.disclaimer} />
          <Card><p className="text-[15px]">{c.prompt}</p></Card>
          {c.kind === 'issues' ? <IssuesData c={c} /> : <RenewalsData c={c} />}
          <Button className="mt-4 w-full" onClick={() => setTab('Prep')}>Start prep ›</Button>
        </>
      )}

      {tab === 'Prep' && (
        <>
          <TimerCard label="Prep timer" presets={[45, 50, 60]} defaultMin={45} saveKey={`case:${param}:prep`} />
          <h3 className="mb-1 mt-4 font-semibold">Scratchpad</h3>
          <p className="mb-2 text-xs text-slate-500">Saved automatically. A suggested flow: answer first → what's driving it → root causes → plan with owners and dates → money → metrics.</p>
          <textarea value={draft.scratch} onChange={(e) => setDraft({ scratch: e.target.value })} rows={14} className="w-full rounded-xl border border-slate-300 p-3 font-mono text-sm" placeholder="Math, hypotheses, notes…" />
          <p className="mt-2 text-xs text-slate-400">Tip: the Brief tab still has all the data. Swipe between tabs while you work.</p>
        </>
      )}

      {tab === 'Numbers' && (
        <>
          <p className="mb-3 text-sm text-slate-600">Enter the key numbers and choices from your analysis. They're auto-checked after you submit.</p>
          <div className="space-y-3">
            {m.specs.map((s) => (
              <Card key={s.id} className="!p-3">
                <label className="text-sm font-medium">{s.label}{s.unit ? ` (${s.unit})` : ''}</label>
                {s.type === 'number' && (
                  <input inputMode="decimal" value={(draft.answers[s.id] as string) ?? ''} onChange={(e) => setDraft({ answers: { ...draft.answers, [s.id]: e.target.value } })} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3" />
                )}
                {s.type === 'select' && (
                  <select value={(draft.answers[s.id] as string) ?? ''} onChange={(e) => setDraft({ answers: { ...draft.answers, [s.id]: e.target.value } })} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3">
                    <option value="">Choose…</option>
                    {s.options?.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                )}
                {s.type === 'multi' && (
                  <div className="mt-2 space-y-1.5">
                    {s.options?.map((o) => {
                      const cur = (draft.answers[s.id] as string[]) ?? [];
                      return <Choice key={o.id} label={o.label} selected={cur.includes(o.id)} onClick={() => setDraft({ answers: { ...draft.answers, [s.id]: cur.includes(o.id) ? cur.filter((x) => x !== o.id) : [...cur, o.id] } })} />;
                    })}
                  </div>
                )}
              </Card>
            ))}
            {c.kind === 'renewals' && (
              <p className="text-xs text-slate-500">
                Selected spend: {money(c.options.filter((o) => ((draft.answers.allocation as string[]) ?? []).includes(o.id)).reduce((s, o) => s + o.cost, 0))} of {money(c.budget)}
              </p>
            )}
            <Card className="!p-3">
              <div className="text-sm font-medium">{c.kind === 'issues' ? 'Root causes you would present' : 'Key insights you would present'}</div>
              <div className="mt-2 space-y-1.5">
                {c.rootCauses.map((r) => (
                  <Choice key={r.id} label={r.text} selected={rcPicked.includes(r.id)} onClick={() => setDraft({ answers: { ...draft.answers, __rc: rcPicked.includes(r.id) ? rcPicked.filter((x) => x !== r.id) : [...rcPicked, r.id] } })} />
                ))}
              </div>
            </Card>
          </div>
        </>
      )}

      {tab === 'Slides' && (
        <>
          <p className="mb-3 text-sm text-slate-600">Eight slides. Each <strong>title states the point</strong> (a full sentence with the "so what"), not a label like "Background".</p>
          <div className="space-y-3">
            {Array.from({ length: 8 }).map((_, i) => {
              const title = draft.slides[i] ?? '';
              const issue = title ? slideTitleIssues(title) : null;
              return (
                <Card key={i} className="!p-3">
                  <div className="text-xs font-semibold text-slate-500">Slide {i + 1}{i === 0 ? ' · answer first' : i === 7 ? ' · metrics and ask' : ''}</div>
                  <textarea rows={2} value={title} onChange={(e) => { const s = [...draft.slides]; s[i] = e.target.value; setDraft({ slides: s }); }} className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-[15px] font-medium" placeholder="e.g. Lighting at two sites drives 26% of tickets, and an LED retrofit pays back in 3 months" />
                  {issue && <div className="text-xs text-amber-700">⚠︎ {issue}</div>}
                  <textarea rows={2} value={draft.notes?.[i] ?? ''} onChange={(e) => { const n = [...(draft.notes ?? Array(8).fill(''))]; n[i] = e.target.value; setDraft({ notes: n }); }} className="mt-1.5 w-full rounded-xl border border-slate-200 p-2.5 text-sm" placeholder="Supporting points / speaker notes" />
                </Card>
              );
            })}
          </div>
        </>
      )}

      {tab === 'Present' && (
        <>
          <div className={`rounded-2xl p-4 ${pres.remaining < 0 ? 'bg-rose-50' : 'bg-white'} border border-slate-200`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-slate-500">Presenting · slide {slideIdx + 1}/8</span>
              <span className={`text-2xl font-bold tabular-nums ${pres.remaining < 0 ? 'text-rose-600' : ''}`}>{fmtSec(pres.remaining)}</span>
            </div>
            <div className="mt-1 text-xs text-slate-500">Pace: about {fmtSec(pres.total / 8)} per slide. {pres.elapsed > ((slideIdx + 1) * pres.total) / 8 ? 'Behind: move on.' : 'On pace.'}</div>
            <div className="mt-4 min-h-24 text-xl font-semibold leading-snug">{draft.slides[slideIdx] || <span className="text-slate-400">(no title yet)</span>}</div>
            {draft.notes?.[slideIdx] && <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{draft.notes[slideIdx]}</p>}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Button variant="secondary" disabled={slideIdx === 0} onClick={() => setSlideIdx(slideIdx - 1)}>‹ Prev</Button>
            {pres.running ? <Button variant="secondary" onClick={pres.pause}>Pause</Button> : <Button onClick={pres.start}>{pres.elapsed ? 'Resume' : 'Start'}</Button>}
            <Button variant="secondary" disabled={slideIdx === 7} onClick={() => setSlideIdx(slideIdx + 1)}>Next ›</Button>
          </div>
          <div className="mt-2 flex gap-1.5">
            {[8, 10, 15].map((mm) => <button key={mm} onClick={() => { pres.reset(mm * 60); setSlideIdx(0); }} className={`min-h-9 rounded-full border px-3 text-sm ${pres.total === mm * 60 ? 'border-brand-600 bg-brand-50' : 'border-slate-300'}`}>{mm} min</button>)}
          </div>
          <p className="mt-3 text-xs text-slate-500">Tip: record yourself in Interview → Voice practice while you present, then play it back.</p>
        </>
      )}

      {tab === 'Score' && (
        <>
          <p className="mb-3 text-sm text-slate-600">Math and root causes are auto-scored from your Numbers tab. Rate the rest honestly, then submit to see the model answer.</p>
          <div className="space-y-2">
            {RUBRIC.map((r) => {
              const isAuto = r.id === 'math' || r.id === 'root';
              const val = r.id === 'math' ? auto.math : r.id === 'root' ? auto.root : rubric[r.id] ?? 0;
              return (
                <Card key={r.id} className="!p-3">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium">{r.label}</span>
                    <span className="tabular-nums">{val}/{r.max}{isAuto && <span className="ml-1 text-xs text-slate-400">auto</span>}</span>
                  </div>
                  {!isAuto && (
                    <div className="mt-2 flex gap-1.5">
                      {Array.from({ length: r.max + 1 }).map((_, n) => (
                        <button key={n} disabled={submitted} onClick={() => setRubric({ ...rubric, [r.id]: n })} className={`min-h-10 flex-1 rounded-lg border text-sm ${val === n ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300'}`}>{n}</button>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Stat label="Rubric total" value={`${total}/20`} />
            <Stat label="Numbers auto-check" value={`${ms}%`} />
          </div>
          {!submitted ? (
            <Button className="mt-4 w-full" onClick={() => {
              const rub = Object.fromEntries(RUBRIC.map((r) => [r.id, r.id === 'math' ? auto.math : r.id === 'root' ? auto.root : rubric[r.id] ?? 0]));
              update((p, day) => recordSim({ ...p, cases: [...p.cases, { caseId: id, at: new Date().toISOString(), rubric: rub, total, mathScore: ms }] }, 'case', (total / 20) * 100, day, id));
              setSubmitted(true);
            }}>Submit and reveal the model answer</Button>
          ) : (
            <>
              <Card className="mt-4">
                <div className="font-semibold">Your gap to the model</div>
                <div className="mt-2 space-y-1.5">
                  {RUBRIC.map((r) => {
                    const v = r.id === 'math' ? auto.math : r.id === 'root' ? auto.root : rubric[r.id] ?? 0;
                    return (
                      <div key={r.id} className="text-xs">
                        <div className="flex justify-between"><span>{r.label.split(':')[0]}</span><span>{v}/{r.max}</span></div>
                        <Bar value={(v / r.max) * 100} color={v / r.max >= 0.75 ? 'bg-emerald-500' : 'bg-amber-500'} />
                      </div>
                    );
                  })}
                </div>
                <Pill tone={scoreTone((total / 20) * 100)}>{total}/20</Pill>
              </Card>
              <ModelReveal c={c} answers={draft.answers} />
            </>
          )}
        </>
      )}
    </Page>
  );
}
