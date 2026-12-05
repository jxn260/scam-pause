import { clearSession } from '../../lib/progress';
import { Button, Card, Choice, Fictional, Page, Pill, Stat, scoreTone } from '../../components/ui';
import { LangToggle, useLang } from '../../components/LangToggle';
import data from '../../content/sims/sitevisits.json';
import tdata from '../../content/sims/tickets.json';
import { t } from '../../lib/i18n';
import { recordSim } from '../../lib/progress';
import { scoreVisit, scoreDocumentation, scorePlanItem, type Finding, type PlanItem } from '../../lib/sitevisit';
import { useSaved, useStore } from '../../store';

type Site = (typeof data.sites)[number];
type Shape = Site['shapes'][number] & { label?: string; n?: number; fill?: string };
type Opt = { id: string; en: string; es: string };
const lbl = (opts: Opt[], id: string | undefined, lang: 'en' | 'es') => opts.find((o) => o.id === id)?.[lang] ?? id ?? '–';

function SiteMap({ site, findings, onTap }: { site: Site; findings: Finding[]; onTap: (id: string) => void }) {
  return (
    <svg viewBox="0 0 360 480" className="w-full rounded-2xl border border-slate-300" role="img" aria-label={`Map of ${site.name}`}>
      {(site.shapes as Shape[]).map((s, i) => {
        if (s.t === 'rect')
          return (
            <g key={i}>
              <rect x={s.x} y={s.y} width={s.w} height={s.h} fill={s.fill} rx={4} />
              {s.label && (
                <text x={s.x + (s.w ?? 0) / 2} y={s.y + (s.h ?? 0) / 2 + 4} textAnchor="middle" fontSize="11" fill={site.id === 'ridgeview' ? '#cbd5e1' : '#334155'}>
                  {s.label}
                </text>
              )}
            </g>
          );
        if (s.t === 'stalls')
          return (
            <g key={i}>
              {Array.from({ length: s.n ?? 0 }).map((_, j) => (
                <g key={j}>
                  <rect x={s.x + j * (s.w ?? 0)} y={s.y} width={(s.w ?? 0) - 3} height={s.h} fill="none" stroke={site.id === 'ridgeview' ? '#64748b' : '#94a3b8'} strokeWidth="1.5" />
                  <circle cx={s.x + j * (s.w ?? 0) + ((s.w ?? 0) - 3) / 2} cy={s.y + 8} r="4" fill="#14b8a6" opacity="0.7" />
                </g>
              ))}
            </g>
          );
        if (s.t === 'glow') return <circle key={i} cx={s.x} cy={s.y} r="55" fill="#fde68a" opacity="0.18" />;
        return null;
      })}
      {site.hotspots.map((h, i) => {
        const f = findings.find((x) => x.hotspotId === h.id);
        const fill = !f ? '#ffffff' : f.isIssue ? '#f43f5e' : '#10b981';
        return (
          <g key={h.id} onClick={() => onTap(h.id)} style={{ cursor: 'pointer' }}>
            <circle cx={h.x} cy={h.y} r="22" fill="transparent" />
            <circle cx={h.x} cy={h.y} r="12" fill={fill} stroke="#0f172a" strokeWidth="2" />
            <text x={h.x} y={h.y + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill={f ? '#fff' : '#0f172a'}>
              {i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Inspect({ site, id, lang, existing, onSave, onClose }: { site: Site; id: string; lang: 'en' | 'es'; existing?: Finding; onSave: (f: Finding) => void; onClose: () => void }) {
  const h = site.hotspots.find((x) => x.id === id)!;
  const [f, setF] = useSaved<Finding>(`sim:sitevisit:form:${id}`, existing ?? { hotspotId: id, isIssue: false });
  const [decided, setDecided] = useSaved(`sim:sitevisit:decided:${id}`, !!existing);
  const canSave = decided && (!f.isIssue || (f.category && f.severity));
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-black/40" onClick={onClose}>
      <div className="safe-bottom mt-auto max-h-[88dvh] overflow-y-auto rounded-t-3xl bg-white p-4 pb-8" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300" />
        <div className="text-xs font-semibold uppercase text-slate-500">{h.label}</div>
        <p className="mt-1 text-[15px]">{lang === 'es' ? h.obsEs : h.obs}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Choice label={`⚠︎ ${t(lang, 'issue')}`} selected={decided && f.isIssue} onClick={() => { setF({ ...f, isIssue: true }); setDecided(true); }} />
          <Choice label={`✓ ${t(lang, 'ok')}`} selected={decided && !f.isIssue} onClick={() => { setF({ hotspotId: id, isIssue: false }); setDecided(true); }} />
        </div>
        {f.isIssue && (
          <>
            <div className="mb-1.5 mt-4 text-sm font-semibold text-slate-600">{t(lang, 'category')}</div>
            <div className="flex flex-wrap gap-1.5">
              {tdata.categories.map((c) => (
                <button key={c.id} onClick={() => setF({ ...f, category: c.id })} className={`min-h-10 rounded-full border px-3 py-1.5 text-sm ${f.category === c.id ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300'}`}>
                  {c[lang]}
                </button>
              ))}
            </div>
            <div className="mb-1.5 mt-4 text-sm font-semibold text-slate-600">{t(lang, 'severity')}</div>
            <div className="grid grid-cols-4 gap-1.5">
              {data.severities.map((s) => (
                <button key={s.id} onClick={() => setF({ ...f, severity: s.id })} className={`min-h-10 rounded-lg border text-sm ${f.severity === s.id ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300'}`}>
                  {s[lang]}
                </button>
              ))}
            </div>
            <div className="mb-1.5 mt-4 text-sm font-semibold text-slate-600">{t(lang, 'note')} (what, where, how bad: as you'd write it with a photo)</div>
            <textarea value={f.note ?? ''} onChange={(e) => setF({ ...f, note: e.target.value })} rows={3} className="w-full rounded-xl border border-slate-300 p-3" placeholder="e.g. Pole light 2 out, stalls 5–12 dark, photo #4" />
          </>
        )}
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>{t(lang, 'cancel')}</Button>
          <Button className="flex-[2]" disabled={!canSave} onClick={() => onSave(f)}>{t(lang, 'save')}</Button>
        </div>
      </div>
    </div>
  );
}

export default function SiteVisitSim() {
  const [lang] = useLang();
  const { update } = useStore();
  const [siteId, setSiteId] = useSaved<string | null>('sim:sitevisit:siteId', null);
  const [findings, setFindings] = useSaved<Finding[]>('sim:sitevisit:findings', []);
  const [plan, setPlan] = useSaved<PlanItem[]>('sim:sitevisit:plan', []);
  const [open, setOpen] = useSaved<string | null>('sim:sitevisit:open', null);
  const [phase, setPhase] = useSaved<'walk' | 'plan' | 'done'>('sim:sitevisit:phase', 'walk');
  const site = data.sites.find((s) => s.id === siteId);

  if (!site)
    return (
      <Page title="Site Visit" back="/practice" right={<LangToggle />}>
        <Fictional text={data.disclaimer} />
        <p className="mb-4 text-sm text-slate-600">Walk a site on the map. Tap each numbered point, decide whether it's an issue, and document it. Then build a follow-up plan with owners and timeframes. Scoring: 50% what you found (false alarms cost points), 20% documentation, 30% follow-up plan.</p>
        <div className="space-y-3">
          {data.sites.map((s) => (
            <Card key={s.id} onClick={() => { update((p) => clearSession(clearSession(p, 'sim:sitevisit:form:'), 'sim:sitevisit:decided:')); setSiteId(s.id); setFindings([]); setPlan([]); setPhase('walk'); }}>
              <div className="font-semibold">{s.name}</div>
              <div className="text-sm text-slate-500">{s.time}</div>
              <p className="mt-1 text-sm text-slate-600">{s.brief}</p>
            </Card>
          ))}
        </div>
      </Page>
    );

  const issuesLogged = findings.filter((f) => f.isIssue);

  if (phase === 'walk')
    return (
      <Page title={site.name} back="/practice" right={<LangToggle />}>
        <p className="mb-2 text-sm text-slate-600"><strong>{site.time}</strong> {site.brief}</p>
        <SiteMap site={site} findings={findings} onTap={setOpen} />
        <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
          <Pill>{findings.length}/{site.hotspots.length} inspected</Pill>
          <Pill tone="rose">{issuesLogged.length} issues logged</Pill>
        </div>
        <div className="mt-3 space-y-1.5">
          {site.hotspots.map((h, i) => {
            const f = findings.find((x) => x.hotspotId === h.id);
            return <Choice key={h.id} onClick={() => setOpen(h.id)} label={`${i + 1}. ${h.label}`} state={f ? (f.isIssue ? 'wrong' : 'right') : undefined} sub={f ? (f.isIssue ? `${lbl(tdata.categories, f.category, lang)} · ${lbl(data.severities, f.severity, lang)}` : t(lang, 'ok')) : undefined} />;
          })}
        </div>
        <Button className="mt-4 w-full" disabled={issuesLogged.length === 0} onClick={() => setPhase('plan')}>
          {t(lang, 'finishWalk')} → {t(lang, 'followUp')}
        </Button>
        {open && (
          <Inspect key={open} site={site} id={open} lang={lang} existing={findings.find((f) => f.hotspotId === open)} onClose={() => setOpen(null)} onSave={(f) => { setFindings([...findings.filter((x) => x.hotspotId !== f.hotspotId), f]); setOpen(null); }} />
        )}
      </Page>
    );

  if (phase === 'plan') {
    const ready = issuesLogged.every((f) => { const p = plan.find((x) => x.hotspotId === f.hotspotId); return p?.owner && p?.timeframe; });
    const setP = (id: string, patch: Partial<PlanItem>) => {
      const cur = plan.find((x) => x.hotspotId === id) ?? { hotspotId: id, owner: '', timeframe: '' };
      setPlan([...plan.filter((x) => x.hotspotId !== id), { ...cur, ...patch }]);
    };
    return (
      <Page title={t(lang, 'followUp')} back="/practice" right={<LangToggle />}>
        <p className="mb-3 text-sm text-slate-600">For each issue, pick who owns the fix and how fast it needs to happen. In real life, each line becomes a work order, a host email or a data ticket, with photos.</p>
        <div className="space-y-3">
          {issuesLogged.map((f) => {
            const h = site.hotspots.find((x) => x.id === f.hotspotId)!;
            const p = plan.find((x) => x.hotspotId === f.hotspotId);
            return (
              <Card key={f.hotspotId}>
                <div className="font-medium">{h.label}</div>
                <div className="text-xs text-slate-500">{lbl(tdata.categories, f.category, lang)} · {lbl(data.severities, f.severity, lang)}{f.note ? ` · "${f.note}"` : ''}</div>
                <label className="mt-3 block text-sm font-semibold text-slate-600">{t(lang, 'owner')}</label>
                <select className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3" value={p?.owner ?? ''} onChange={(e) => setP(f.hotspotId, { owner: e.target.value })}>
                  <option value="">Choose…</option>
                  {tdata.owners.map((o) => <option key={o.id} value={o.id}>{o[lang]}</option>)}
                </select>
                <label className="mt-3 block text-sm font-semibold text-slate-600">{t(lang, 'when')}</label>
                <select className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3" value={p?.timeframe ?? ''} onChange={(e) => setP(f.hotspotId, { timeframe: e.target.value })}>
                  <option value="">Choose…</option>
                  {data.timeframes.map((o) => <option key={o.id} value={o.id}>{o[lang]}</option>)}
                </select>
              </Card>
            );
          })}
        </div>
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setPhase('walk')}>‹ Walk</Button>
          <Button className="flex-[2]" disabled={!ready} onClick={() => {
            const s = scoreVisit(site.hotspots, findings, plan);
            update((pr, day) => recordSim(pr, 'sitevisit', s.total, day, site.name));
            setPhase('done');
          }}>{t(lang, 'submitPlan')}</Button>
        </div>
      </Page>
    );
  }

  const s = scoreVisit(site.hotspots, findings, plan);
  return (
    <Page title={lang === 'es' ? 'Resultados de la visita' : 'Visit results'} back="/practice" right={<LangToggle />}>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <Stat label={t(lang, 'score')} value={s.total} />
        <Stat label="Detection" value={s.detection} sub={`${s.found.length} found · ${s.missed.length} missed · ${s.falsePositives.length} false`} />
        <Stat label="Documentation" value={s.documentation} />
        <Stat label="Follow-up plan" value={s.followUp} />
      </div>
      <div className="space-y-2">
        {site.hotspots.map((h, i) => {
          const f = findings.find((x) => x.hotspotId === h.id);
          const p = plan.find((x) => x.hotspotId === h.id);
          const status = h.issue ? (f?.isIssue ? 'found' : 'missed') : f?.isIssue ? 'false alarm' : 'ok';
          if (status === 'ok') return null;
          return (
            <Card key={h.id} className="!p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="font-medium">{i + 1}. {h.label}</div>
                <Pill tone={status === 'found' ? 'emerald' : status === 'missed' ? 'rose' : 'amber'}>{status}</Pill>
              </div>
              <p className="mt-1 text-sm text-slate-600">{h.obs}</p>
              {h.issue && (
                <div className="mt-2 text-sm">
                  <div><span className="text-slate-500">Key:</span> {h.category?.map((c) => lbl(tdata.categories, c, lang)).join(' / ')} · {lbl(data.severities, h.severity, lang)} · {h.owner?.map((o) => lbl(tdata.owners, o, lang)).join(' / ')} · {lbl(data.timeframes, h.timeframe, lang)}</div>
                  {f?.isIssue && (
                    <div className="mt-1 flex gap-1.5">
                      <Pill tone={scoreTone(scoreDocumentation(h, f))}>Doc {Math.round(scoreDocumentation(h, f))}</Pill>
                      <Pill tone={scoreTone(scorePlanItem(h, p))}>Plan {scorePlanItem(h, p)}</Pill>
                    </div>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>
      <Card className="mt-4 bg-brand-50">
        <div className="text-sm font-semibold text-brand-900">🎤 Interview angle</div>
        <p className="mt-1 text-sm">"On a site visit I walk it the way a first-time driver would: arrival, wayfinding, the stall, amenities, then leaving. I photograph every issue with its location, and I leave with a list of owners and dates, not just notes."</p>
      </Card>
      <Button className="mt-4 w-full" onClick={() => setSiteId(null)}>{t(lang, 'again')}</Button>
    </Page>
  );
}
