import { useMemo } from 'react';
import { Button, Card, Choice, Page, Pill, Stat } from '../components/ui';
import { spanish } from '../content';
import { clearSession, recordSim } from '../lib/progress';
import { roleplayScore } from '../lib/quiz';
import { useSaved, useStore } from '../store';
import type { Roleplay } from '../types';

function RoleplayRunner({ rp, onDone }: { rp: Roleplay; onDone: (score: number) => void }) {
  const [step, setStep] = useSaved(`spanish:rp:${rp.id}:step`, 0);
  const [picks, setPicks] = useSaved<Record<number, number[]>>(`spanish:rp:${rp.id}:picks`, {}); // turn index → option indexes tried
  const visible = rp.turns.slice(0, step + 1);
  const cur = rp.turns[step];
  const youTurns = rp.turns.map((t, i) => (t.speaker === 'you' ? i : -1)).filter((i) => i >= 0);
  const advance = () => (step + 1 < rp.turns.length ? setStep(step + 1) : onDone(roleplayScore(youTurns.map((i) => ({ firstTry: picks[i]?.[0] !== undefined && !!rp.turns[i].options?.[picks[i][0]]?.correct })))));
  return (
    <div>
      <p className="mb-3 text-sm text-slate-600">{rp.setting}</p>
      <div className="space-y-2">
        {visible.map((t, i) =>
          t.speaker === 'them' ? (
            <div key={i} className="mr-8 rounded-2xl rounded-tl-sm bg-white p-3 shadow-sm">
              <div className="text-[15px]">{t.es}</div>
              <div className="mt-1 text-xs text-slate-500">{t.en}</div>
            </div>
          ) : (
            <div key={i} className="space-y-1.5">
              {t.options?.map((o, j) => {
                const tried = picks[i]?.includes(j);
                const solved = picks[i]?.some((k) => t.options?.[k]?.correct);
                if (solved && !tried) return null;
                return (
                  <Choice
                    key={j}
                    label={<span>{o.es}<span className="mt-0.5 block text-xs text-slate-500">{o.en}</span></span>}
                    state={tried ? (o.correct ? 'right' : 'wrong') : undefined}
                    sub={tried ? o.feedback : undefined}
                    onClick={() => !solved && i === step && setPicks({ ...picks, [i]: [...(picks[i] ?? []), j] })}
                  />
                );
              })}
            </div>
          ),
        )}
      </div>
      {(cur.speaker === 'them' || picks[step]?.some((k) => cur.options?.[k]?.correct)) && (
        <Button className="mt-3 w-full" onClick={advance}>{step + 1 < rp.turns.length ? 'Continue' : 'Finish'}</Button>
      )}
    </div>
  );
}

export default function Spanish() {
  const { update, progress } = useStore();
  const [tab, setTab] = useSaved<'glossary' | 'phrases' | 'roleplay'>('spanish:tab', 'roleplay');
  const [q, setQ] = useSaved('spanish:q', '');
  const [cat, setCat] = useSaved('spanish:cat', 'all');
  const [rpId, setRpId] = useSaved<string | null>('spanish:rp', null);
  const rp = spanish.roleplays.find((r) => r.id === rpId) ?? null;
  const setRp = (r: Roleplay | null) => {
    if (r) update((p) => clearSession(p, `spanish:rp:${r.id}:`));
    setRpId(r?.id ?? null);
  };
  const [result, setResult] = useSaved<number | null>('spanish:result', null);
  const cats = useMemo(() => ['all', ...new Set(spanish.glossary.map((g) => g.category))], []);
  const gl = spanish.glossary.filter((g) => (cat === 'all' || g.category === cat) && (!q || `${g.en} ${g.es}`.toLowerCase().includes(q.toLowerCase())));

  if (rp)
    return (
      <Page title={rp.title} back="/spanish">
        {result === null ? (
          <RoleplayRunner key={rp.id} rp={rp} onDone={(s) => { setResult(s); update((p, day) => recordSim(p, 'spanish', s, day, rp.id)); }} />
        ) : (
          <>
            <Stat label="First-try accuracy" value={`${result}%`} />
            <Button className="mt-4 w-full" onClick={() => { setRp(null); setResult(null); }}>Back to role-plays</Button>
          </>
        )}
      </Page>
    );

  return (
    <Page title="Spanish for the field" back="/more">
      <div className="mb-3 grid grid-cols-3 gap-1.5">
        {(['roleplay', 'phrases', 'glossary'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`min-h-10 rounded-full text-sm font-medium capitalize ${tab === t ? 'bg-slate-800 text-white' : 'bg-white ring-1 ring-slate-200'}`}>{t === 'roleplay' ? 'Role-plays' : t}</button>
        ))}
      </div>
      {tab === 'roleplay' && (
        <div className="space-y-2">
          <p className="text-sm text-slate-600">Pick the best response at each turn. Tone matters: use usted with hosts and clients, be clear and respectful with crews. Your best first-try accuracy feeds the Spanish competency.</p>
          {spanish.roleplays.map((r) => (
            <Card key={r.id} onClick={() => setRp(r)}>
              <div className="font-semibold">{r.title}</div>
              <p className="text-sm text-slate-600">{r.setting}</p>
            </Card>
          ))}
          {progress.sims.spanish && <Pill tone="emerald">Best: {progress.sims.spanish.best}%</Pill>}
        </div>
      )}
      {tab === 'phrases' && (
        <div className="space-y-2">
          {spanish.phrases.map((p, i) => (
            <Card key={i} className="!p-3">
              <div className="text-[15px] font-medium">{p.es}</div>
              <div className="text-sm text-slate-600">{p.en}</div>
              <div className="mt-1 text-xs text-slate-400">{p.context}</div>
            </Card>
          ))}
        </div>
      )}
      {tab === 'glossary' && (
        <>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search English or Spanish…" className="mb-2 min-h-11 w-full rounded-xl border border-slate-300 px-3" />
          <div className="-mx-4 mb-3 flex gap-1 overflow-x-auto px-4 pb-1">
            {cats.map((c) => <button key={c} onClick={() => setCat(c)} className={`min-h-9 shrink-0 rounded-full px-3 text-sm capitalize ${cat === c ? 'bg-brand-600 text-white' : 'bg-white ring-1 ring-slate-200'}`}>{c}</button>)}
          </div>
          <div className="space-y-1.5">
            {gl.map((g, i) => (
              <div key={i} className="rounded-xl bg-white px-3 py-2 shadow-sm">
                <div className="flex justify-between gap-2"><span className="font-medium">{g.en}</span><span className="text-right text-brand-800">{g.es}</span></div>
                {g.note && <div className="text-xs text-slate-500">{g.note}</div>}
              </div>
            ))}
          </div>
        </>
      )}
    </Page>
  );
}
