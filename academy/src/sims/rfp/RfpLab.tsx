import { Bar, Button, Card, Choice, Fictional, Page, Pill, Stat, money } from '../../components/ui';
import data from '../../content/sims/rfp.json';
import { recordSim } from '../../lib/progress';
import { mulberry32, pick as rpick } from '../../lib/rng';
import {
  CRITERIA,
  criterionScores,
  rankBids,
  renewalDecision,
  rfpTotal,
  scoreDefense,
  scoreSelection,
  scoreSow,
  weightsValid,
  type Bid,
  type RenewalChoice,
  type SowClause,
  type Weights,
} from '../../lib/rfp';
import { useSaved, useStore } from '../../store';

const bids = data.bids as Bid[];
const req = data.requirements;
const recW = data.recommendedWeights as Weights;
const LABEL: Record<string, string> = { price: 'Price', response: 'Response SLA', references: 'References', insurance: 'Insurance', capacity: 'Capacity' };

export default function RfpLab() {
  const { update } = useStore();
  const [step, setStep] = useSaved('sim:rfp:step', 0);
  const [sow, setSow] = useSaved<string[]>('sim:rfp:sow', []);
  const [w, setW] = useSaved<Weights>('sim:rfp:w', { price: 20, response: 20, references: 20, insurance: 20, capacity: 20 });
  const [choice, setChoice] = useSaved<string | null>('sim:rfp:choice', null);
  const [reasons, setReasons] = useSaved<number[]>('sim:rfp:reasons', []);
  const [renewal, setRenewal] = useSaved<RenewalChoice | null>('sim:rfp:renewal', null);
  const [scenarioIdx] = useSaved('sim:rfp:scenario', () => data.renewals.indexOf(rpick(mulberry32(Date.now() % 100000), data.renewals)));
  const scenario = data.renewals[scenarioIdx] ?? data.renewals[0];
  const sum = CRITERIA.reduce((s, c) => s + w[c], 0);
  const cs = criterionScores(bids, req);
  const mine = rankBids(bids, req, w);

  const sowScore = scoreSow(data.sowClauses as SowClause[], sow);
  const selScore = choice ? scoreSelection(bids, req, recW, w, choice) : 0;
  const defScore = choice ? scoreDefense(data.reasons, reasons, choice) : 0;
  const key = renewalDecision(scenario);

  const steps = ['Scope', 'Score bids', 'Select', 'Renewal', 'Results'];
  const header = (
    <div className="mb-3 flex gap-1">
      {steps.map((s, i) => (
        <div key={s} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-brand-600' : 'bg-slate-200'}`} title={s} />
      ))}
    </div>
  );

  return (
    <Page title={`RFP Lab · ${steps[step]}`} back="/practice">
      {header}
      {step === 0 && (
        <>
          <Fictional text={data.disclaimer} />
          <Card className="mb-3">
            <div className="text-xs font-semibold uppercase text-slate-500">Service to procure</div>
            <p className="mt-1 text-[15px]">{data.service}</p>
          </Card>
          <p className="mb-2 text-sm text-slate-600">Build the scope of work. Tap every clause you'd put in the RFP. Some are traps.</p>
          <div className="space-y-1.5">
            {data.sowClauses.map((c) => (
              <Choice key={c.id} label={c.text} selected={sow.includes(c.id)} onClick={() => setSow(sow.includes(c.id) ? sow.filter((x) => x !== c.id) : [...sow, c.id])} />
            ))}
          </div>
          <Button className="mt-4 w-full" disabled={!sow.length} onClick={() => setStep(1)}>Issue RFP and receive bids ›</Button>
        </>
      )}

      {step === 1 && (
        <>
          <Card className="mb-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold">SOW score</span>
              <Pill tone={sowScore >= 80 ? 'emerald' : 'amber'}>{sowScore}</Pill>
            </div>
            <ul className="mt-2 space-y-1 text-sm">
              {data.sowClauses.map((c) => {
                const inc = sow.includes(c.id);
                const ok = (c.kind === 'bad') !== inc;
                if (c.kind === 'nice' && !inc) return null;
                return (
                  <li key={c.id} className="flex gap-2">
                    <span>{ok ? '✅' : '❌'}</span>
                    <span>
                      <span className={c.kind === 'bad' ? 'line-through' : ''}>{c.text.slice(0, 60)}…</span> <span className="text-slate-500">{c.why}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>
          <h2 className="mb-2 font-semibold">Three bids came in</h2>
          <div className="space-y-2">
            {data.bids.map((b) => (
              <Card key={b.id} className="!p-3">
                <div className="flex items-center justify-between">
                  <div className="font-semibold">{b.id}. {b.name}</div>
                  {b.glPerOccurrence < req.glPerOccurrence ? <Pill tone="rose">Fails insurance</Pill> : <Pill tone="emerald">COI OK</Pill>}
                </div>
                <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                  <span className="text-slate-500">Annual price</span><span>{money(b.annualPrice)}</span>
                  <span className="text-slate-500">Emergency response</span><span>{b.responseHours} h</span>
                  <span className="text-slate-500">References</span><span>{b.references} / 5</span>
                  <span className="text-slate-500">GL per occurrence</span><span>{money(b.glPerOccurrence)}</span>
                  <span className="text-slate-500">Crews (need {req.crewsNeeded})</span><span>{b.crews}</span>
                </div>
                <p className="mt-2 text-xs text-slate-500">{b.notes}</p>
              </Card>
            ))}
          </div>
          <h2 className="mb-1 mt-4 font-semibold">Set your weights</h2>
          <p className="mb-2 text-sm text-slate-600">They must total 100. Total now: <strong className={sum === 100 ? 'text-emerald-700' : 'text-rose-600'}>{sum}</strong></p>
          <div className="space-y-2">
            {CRITERIA.map((c) => (
              <div key={c} className="flex items-center gap-2">
                <span className="w-28 text-sm">{LABEL[c]}</span>
                <button className="h-11 w-11 rounded-xl border border-slate-300 bg-white text-lg" onClick={() => setW({ ...w, [c]: Math.max(0, w[c] - 5) })}>−</button>
                <span className="w-10 text-center font-semibold tabular-nums">{w[c]}</span>
                <button className="h-11 w-11 rounded-xl border border-slate-300 bg-white text-lg" onClick={() => setW({ ...w, [c]: Math.min(100, w[c] + 5) })}>+</button>
              </div>
            ))}
          </div>
          {weightsValid(w) && (
            <>
              <h2 className="mb-2 mt-4 font-semibold">Your weighted matrix</h2>
              <div className="space-y-2">
                {mine.map((r) => (
                  <Card key={r.id} className="!p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{r.id}. {bids.find((b) => b.id === r.id)!.name}</span>
                      <span className="font-semibold tabular-nums">{r.score.toFixed(1)}{!r.eligible && <span className="ml-1 text-xs text-rose-600">ineligible</span>}</span>
                    </div>
                    <div className="mt-2 space-y-1">
                      {CRITERIA.map((c) => (
                        <div key={c} className="flex items-center gap-2 text-xs">
                          <span className="w-24 text-slate-500">{LABEL[c]}</span>
                          <Bar value={cs[r.id][c]} />
                          <span className="w-8 text-right tabular-nums">{Math.round(cs[r.id][c])}</span>
                        </div>
                      ))}
                    </div>
                  </Card>
                ))}
              </div>
            </>
          )}
          <Button className="mt-4 w-full" disabled={!weightsValid(w)} onClick={() => setStep(2)}>Choose a vendor ›</Button>
        </>
      )}

      {step === 2 && (
        <>
          <p className="mb-2 text-sm text-slate-600">Pick the vendor you'd award, then tap every reason that's actually true for that vendor.</p>
          <div className="mb-4 grid grid-cols-3 gap-2">
            {bids.map((b) => (
              <Choice key={b.id} selected={choice === b.id} onClick={() => { setChoice(b.id); setReasons([]); }} label={<span className="font-semibold">{b.id}</span>} sub={b.name} />
            ))}
          </div>
          {choice && (
            <div className="space-y-1.5">
              {data.reasons.map((r, i) => (
                <Choice key={i} label={r.text} selected={reasons.includes(i)} onClick={() => setReasons(reasons.includes(i) ? reasons.filter((x) => x !== i) : [...reasons, i])} />
              ))}
            </div>
          )}
          <Button className="mt-4 w-full" disabled={!choice || !reasons.length} onClick={() => setStep(3)}>Award and fast-forward 12 months ›</Button>
        </>
      )}

      {step === 3 && (
        <>
          <Card className="mb-3">
            <div className="text-xs font-semibold uppercase text-slate-500">Renewal decision · {scenario.vendor}</div>
            <p className="mt-1 text-[15px]">{scenario.story}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Stat label="SLA attainment" value={`${Math.round(scenario.slaAttainment * 100)}%`} sub="target 90%" />
              <Stat label="Invoice errors" value={scenario.invoiceErrors} />
              <Stat label="Safety incidents" value={scenario.safetyIncidents} />
              <Stat label="Alternatives" value={scenario.alternatives} />
            </div>
          </Card>
          <div className="space-y-1.5">
            {(['renew', 'renegotiate', 'replace'] as const).map((c) => (
              <Choice key={c} selected={renewal === c} onClick={() => setRenewal(c)} label={<span className="font-medium capitalize">{c}</span>} sub={c === 'renew' ? 'Same terms, maybe with a price adjustment' : c === 'renegotiate' ? 'Performance plan, SLA credits, shorter term or added capacity' : 'Run a new RFP and plan the transition'} />
            ))}
          </div>
          <Button className="mt-4 w-full" disabled={!renewal} onClick={() => {
            const total = rfpTotal(sowScore, selScore, defScore, renewal === key.choice);
            update((p, day) => recordSim(p, 'rfp', total, day));
            setStep(4);
          }}>See results ›</Button>
        </>
      )}

      {step === 4 && choice && (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <Stat label="Total" value={rfpTotal(sowScore, selScore, defScore, renewal === key.choice)} />
            <Stat label="Scope of work" value={sowScore} />
            <Stat label="Selection" value={selScore} />
            <Stat label="Defense" value={defScore} />
          </div>
          <Card className="mb-3">
            <div className="font-semibold">Model selection</div>
            <p className="mt-1 text-sm text-slate-600">With the recommended weights (price 30, response 30, references 15, insurance 10, capacity 15), ranked:</p>
            <ol className="mt-2 list-decimal pl-5 text-sm">
              {rankBids(bids, req, recW).map((r) => (
                <li key={r.id}>{bids.find((b) => b.id === r.id)!.name}: {r.score.toFixed(1)} {!r.eligible && '(fails the insurance gate, so ineligible)'}</li>
              ))}
            </ol>
            <p className="mt-2 text-sm text-slate-600">The cheapest bid is a trap: an insurance shortfall is a gate, not a trade-off. Between B and C it's close. C is faster, but 2 crews can't reliably cover 12 sites, so B wins on balance. You picked <strong>{choice}</strong>.</p>
          </Card>
          <Card className="mb-3">
            <div className="font-semibold">Renewal: you chose {renewal}, the model says {key.choice}</div>
            <p className="mt-1 text-sm text-slate-600">{key.reason}</p>
          </Card>
          <Card className="mb-3 bg-brand-50">
            <div className="text-sm font-semibold text-brand-900">🎤 Interview angle</div>
            <p className="mt-1 text-sm">"At Samuels I ran annual RFPs and renewals for building-service vendors. I'd bring the same discipline here: a measurable scope, a weighted matrix agreed before bids open, insurance as a gate, and a scorecard all year so the renewal decision is already made by the time it comes up."</p>
          </Card>
          <Button className="w-full" onClick={() => { setStep(0); setSow([]); setChoice(null); setReasons([]); setRenewal(null); }}>Run it again</Button>
        </>
      )}
    </Page>
  );
}
