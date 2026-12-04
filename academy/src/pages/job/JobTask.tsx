import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, Choice, ConfirmButton, Fictional, Markdown, Page, Pill, scoreTone } from '../../components/ui';
import { AnswerBox, GradeView } from '../../components/AnswerBox';
import { fmtSec } from '../../components/Timer';
import { competencyName, jobsim } from '../../content';
import { gradeCalc, gradeDecision, gradeMulti, gradeRank, timeFactor } from '../../lib/jobsim';
import { gradeWritten, type GradeResult } from '../../lib/ai';
import { addXp, type JobAnswer } from '../../lib/progress';
import { mulberry32, shuffle } from '../../lib/rng';
import { navigate, useStore } from '../../store';
import type { JobTask } from '../../types';

export const CHANNEL_ICON: Record<JobTask['channel'], string> = { email: '✉️', ticket: '🎫', call: '📞', text: '💬', report: '📊', meeting: '👥', site: '📍' };

function hashSeed(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function useElapsed(running: boolean) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [running]);
  return sec;
}

type Saver = (answer: unknown, raw: number, extra?: Partial<JobAnswer>) => void;

function DecisionInput({ t, done, save }: { t: Extract<JobTask, { kind: 'decision' }>; done?: JobAnswer; save: Saver }) {
  const [pick, setPick] = useState<number | null>(null);
  const chosen = done ? (done.answer as number) : null;
  const best = Math.max(...t.options.map((o) => o.points));
  return (
    <div className="space-y-2">
      <p className="font-semibold">{t.question}</p>
      {t.options.map((o, i) => (
        <Choice
          key={i}
          label={o.text}
          selected={done ? chosen === i : pick === i}
          onClick={done ? undefined : () => setPick(i)}
          state={done ? (o.points === best ? 'right' : chosen === i ? (o.points > 0 ? 'partial' : 'wrong') : undefined) : undefined}
          sub={done && (chosen === i || o.points === best) ? o.feedback : undefined}
        />
      ))}
      {!done && <Button className="w-full" disabled={pick === null} onClick={() => pick !== null && save(pick, gradeDecision(t, pick))}>Submit decision</Button>}
    </div>
  );
}

function MultiInput({ t, done, save }: { t: Extract<JobTask, { kind: 'multi' }>; done?: JobAnswer; save: Saver }) {
  const [picked, setPicked] = useState<number[]>([]);
  const chosen = done ? (done.answer as number[]) : picked;
  return (
    <div className="space-y-2">
      <p className="font-semibold">{t.question}</p>
      <p className="text-sm text-slate-500">Select all that apply.</p>
      {t.options.map((o, i) => (
        <Choice
          key={i}
          label={o.text}
          selected={chosen.includes(i)}
          onClick={done ? undefined : () => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]))}
          state={done ? (o.correct ? (chosen.includes(i) ? 'right' : 'partial') : chosen.includes(i) ? 'wrong' : undefined) : undefined}
          sub={done && (o.correct || chosen.includes(i)) ? `${o.correct ? (chosen.includes(i) ? '✓ ' : 'Missed: ') : '✗ '}${o.feedback}` : undefined}
        />
      ))}
      {!done && <Button className="w-full" disabled={!picked.length} onClick={() => save(picked, gradeMulti(t, picked))}>Submit</Button>}
    </div>
  );
}

function RankInput({ t, done, save }: { t: Extract<JobTask, { kind: 'rank' }>; done?: JobAnswer; save: Saver }) {
  const shown = useMemo(() => shuffle(mulberry32(hashSeed(t.id)), t.items), [t]);
  const [seq, setSeq] = useState<string[]>([]);
  if (done) {
    const yours = done.answer as string[];
    return (
      <div>
        <p className="font-semibold">{t.question}</p>
        <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
          <div>
            <div className="mb-1 font-medium text-slate-500">Your order</div>
            <ol className="list-decimal space-y-1 pl-5">{yours.map((x, i) => <li key={x} className={t.items[i] === x ? 'text-emerald-700' : 'text-rose-700'}>{x}</li>)}</ol>
          </div>
          <div>
            <div className="mb-1 font-medium text-slate-500">Strong order</div>
            <ol className="list-decimal space-y-1 pl-5">{t.items.map((x) => <li key={x}>{x}</li>)}</ol>
          </div>
        </div>
        <div className="mt-3 rounded-xl bg-slate-50 p-3"><Markdown text={t.explanation} /></div>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <p className="font-semibold">{t.question}</p>
      <p className="text-sm text-slate-500">Tap the items from first to last.</p>
      {shown.map((x) => {
        const at = seq.indexOf(x);
        return (
          <Choice key={x} selected={at >= 0} onClick={() => (at >= 0 ? setSeq(seq.filter((y) => y !== x)) : setSeq([...seq, x]))} label={<span>{at >= 0 && <b className="mr-2 text-brand-700">{at + 1}.</b>}{x}</span>} />
        );
      })}
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" disabled={!seq.length} onClick={() => setSeq([])}>Clear</Button>
        <Button className="flex-1" disabled={seq.length !== t.items.length} onClick={() => save(seq, gradeRank(t, seq))}>Submit order</Button>
      </div>
    </div>
  );
}

function CalcInput({ t, done, save }: { t: Extract<JobTask, { kind: 'calc' }>; done?: JobAnswer; save: Saver }) {
  const [v, setV] = useState('');
  const num = Number(v.replace(/[$,%\s]/g, ''));
  return (
    <div className="space-y-2">
      <p className="font-semibold">{t.question}</p>
      {done ? (
        <>
          <p className="text-sm">Your answer: <b>{String(done.answer)} {t.unit}</b> · Correct: <b>{t.answer} {t.unit}</b> (±{t.tolerance})</p>
          <div className="rounded-xl bg-slate-50 p-3"><Markdown text={t.workings} /></div>
        </>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="Your answer" className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-lg" />
            <span className="shrink-0 text-slate-500">{t.unit}</span>
          </div>
          <p className="text-xs text-slate-400">Use a calculator or scratch paper, as you would at your desk.</p>
          <Button className="w-full" disabled={!v.trim() || !Number.isFinite(num)} onClick={() => save(num, gradeCalc(t, num))}>Submit</Button>
        </>
      )}
    </div>
  );
}

function WriteInput({ t, done, save, situation }: { t: Extract<JobTask, { kind: 'write' }>; done?: JobAnswer; save: Saver; situation: string }) {
  const { progress, update } = useStore();
  const draftKey = `job:${t.id}`;
  const [text, setText] = useState<string>(() => (done ? String(done.answer) : ((progress.caseDrafts[draftKey]?.scratch as string | undefined) ?? '')));
  const [busy, setBusy] = useState(false);
  const ctl = useRef<AbortController | null>(null);
  // Keep a draft so nothing is lost when switching devices or tabs
  useEffect(() => {
    if (done) return;
    const h = window.setTimeout(() => update((p) => ({ ...p, caseDrafts: { ...p.caseDrafts, [draftKey]: { scratch: text, slides: [], answers: {} } } })), 800);
    return () => window.clearTimeout(h);
  }, [text, done, draftKey, update]);

  const submit = async () => {
    setBusy(true);
    ctl.current = new AbortController();
    const g: GradeResult = await gradeWritten(
      { role: jobsim?.role ?? 'Market Asset Manager, Charging', title: t.title, situation, prompt: t.prompt, deliverable: t.deliverable, language: t.language, minWords: t.minWords, maxWords: t.maxWords, rubric: t.rubric, modelAnswer: t.modelAnswer, answer: text },
      t.localChecks,
      ctl.current.signal,
    );
    setBusy(false);
    if (g.note === 'Stopped.') return;
    save(text, g.score, { gradedBy: g.gradedBy, feedback: g.feedback + (g.note ? `\n\n${g.note}` : ''), criteria: g.criteria });
  };

  return (
    <div className="space-y-2">
      <p className="font-semibold">{t.prompt}</p>
      {!done && (
        <details className="rounded-xl bg-slate-50 p-3 text-sm">
          <summary className="cursor-pointer font-medium">How this is graded</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">{t.rubric.map((r) => <li key={r.criterion}><b>{r.criterion}</b> ({r.points}): {r.lookFor}</li>)}</ul>
        </details>
      )}
      <AnswerBox value={text} onChange={setText} minWords={t.minWords} maxWords={t.maxWords} lang={t.language} disabled={!!done || busy} placeholder={t.language === 'es' ? 'Escribe tu mensaje…' : 'Write it as you would send it…'} rows={12} />
      {done ? (
        <>
          <GradeView g={{ score: done.score, criteria: done.criteria ?? [], feedback: done.feedback ?? '', gradedBy: done.gradedBy === 'claude' ? 'claude' : 'rubric' }} />
          <details className="rounded-xl border border-slate-200 bg-white p-3" open>
            <summary className="cursor-pointer font-medium">Model answer</summary>
            <div className="mt-2"><Markdown text={t.modelAnswer} /></div>
          </details>
        </>
      ) : busy ? (
        <div className="flex gap-2">
          <div className="flex-1 rounded-xl bg-brand-50 p-3 text-center text-sm text-brand-800">Grading like a hiring manager would… (can take up to a minute)</div>
          <Button variant="secondary" onClick={() => ctl.current?.abort()}>Stop</Button>
        </div>
      ) : (
        <Button className="w-full" disabled={!text.trim()} onClick={submit}>Submit for grading</Button>
      )}
    </div>
  );
}

export default function JobTaskPage({ param }: { param?: string }) {
  const { progress, update } = useStore();
  const tasks = jobsim?.tasks ?? [];
  const idx = tasks.findIndex((x) => x.id === param);
  const t = tasks[idx];
  const done = t ? progress.job?.[t.id] : undefined;
  const elapsed = useElapsed(!done);
  if (!t) return <Page title="Task not found" back="/job"><Card>That task doesn't exist.</Card></Page>;

  const situation = [t.from ? `From: ${t.from}` : '', t.brief, ...(t.facts ?? []).map((f) => `${f.label}: ${f.value}`)].filter(Boolean).join('\n');
  const save: Saver = (answer, raw, extra) => {
    const tf = timeFactor(elapsed, t.targetMinutes);
    const score = Math.round(raw * tf);
    const a: JobAnswer = { answer, score, gradedBy: 'auto', seconds: elapsed, at: new Date().toISOString(), ...extra };
    if (tf < 1) a.feedback = `${a.feedback ? a.feedback + '\n\n' : ''}Time: you took ${fmtSec(elapsed)} against a ${t.targetMinutes}-minute target, so the score is ×${tf}.`;
    update((p, day) => addXp({ ...p, job: { ...(p.job ?? {}), [t.id]: a } }, 10 + Math.round(score / 5), day));
  };
  const next = tasks[idx + 1];
  const target = t.targetMinutes ? t.targetMinutes * 60 : 0;

  return (
    <Page title={`Day ${t.day} · ${t.title}`} back="/job">
      <Fictional text="Fictional scenario for practice. Sites, hosts, vendors and numbers are invented." />
      <Card className="mb-3">
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span className="text-lg">{CHANNEL_ICON[t.channel]}</span>
          {t.competencies.map((c) => <Pill key={c}>{competencyName(c)}</Pill>)}
        </div>
        {t.from && <div className="mb-2 text-sm text-slate-500">From: {t.from}</div>}
        <Markdown text={t.brief} />
        {t.facts && t.facts.length > 0 && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            {t.facts.map((f) => (
              <div key={f.label} className="rounded-xl bg-slate-100 p-2.5">
                <div className="text-[11px] uppercase text-slate-500">{f.label}</div>
                <div className="text-sm font-medium">{f.value}</div>
              </div>
            ))}
          </div>
        )}
      </Card>
      {!done && target > 0 && (
        <div className={`mb-3 flex items-center justify-between rounded-xl px-3 py-2 text-sm ${elapsed > target * 1.5 ? 'bg-rose-50 text-rose-800' : elapsed > target ? 'bg-amber-50 text-amber-800' : 'bg-white text-slate-600'}`}>
          <span>⏱ {fmtSec(elapsed)}</span>
          <span>Target {t.targetMinutes} min · scoring slows past {Math.round(t.targetMinutes! * 1.5)}</span>
        </div>
      )}
      <Card>
        {t.kind === 'decision' && <DecisionInput t={t} done={done} save={save} />}
        {t.kind === 'multi' && <MultiInput t={t} done={done} save={save} />}
        {t.kind === 'rank' && <RankInput t={t} done={done} save={save} />}
        {t.kind === 'calc' && <CalcInput t={t} done={done} save={save} />}
        {t.kind === 'write' && <WriteInput t={t} done={done} save={save} situation={situation} />}
      </Card>
      {done && (
        <Card className="mt-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Task score</span>
            <Pill tone={scoreTone(done.score)}>{done.score}/100</Pill>
          </div>
          {t.kind !== 'write' && done.feedback && <p className="mt-2 whitespace-pre-line text-sm text-slate-600">{done.feedback}</p>}
          <div className="mt-3 grid gap-2">
            {next ? <Button onClick={() => navigate(`/job/${next.id}`)}>Next task ›</Button> : <Button onClick={() => navigate('/job')}>See my scorecard</Button>}
            <ConfirmButton confirmText="Tap again to clear this answer" onConfirm={() => update((p) => { const j = { ...(p.job ?? {}) }; delete j[t.id]; return { ...p, job: j }; })}>Redo this task</ConfirmButton>
          </div>
        </Card>
      )}
    </Page>
  );
}
