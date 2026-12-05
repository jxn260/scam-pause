import { useEffect, useMemo, useRef, useState } from 'react';
import { AnswerBox, GradeView } from '../../components/AnswerBox';
import { aiAvailable, gradeWritten, interviewRequest, type GradeResult } from '../../lib/ai';
import { Button, Card, Markdown, Page, Pill } from '../../components/ui';
import { fmtSec, useCountdown } from '../../components/Timer';
import { competencyName, questions } from '../../content';
import { addXp, clearSession } from '../../lib/progress';
import { useSaved, useStore } from '../../store';
import type { InterviewQuestion } from '../../types';

const TYPES = ['all', 'property', 'behavioral', 'situational', 'technical'] as const;

function Drill({ q, onNext }: { q: InterviewQuestion; onNext: () => void }) {
  const { progress, update } = useStore();
  const [reveal, setReveal] = useSaved(`q:${q.id}:reveal`, false);
  const timer = useCountdown(q.type === 'technical' ? 180 : 120);
  const prev = progress.questions[q.id];
  const rate = (n: number, next = true) => {
    update((p, day) => addXp({ ...p, questions: { ...p.questions, [q.id]: { rating: n, at: new Date().toISOString() } } }, prev ? 5 : 15, day));
    if (next) onNext();
  };
  const [ai, setAi] = useState(false);
  useEffect(() => {
    aiAvailable().then(setAi);
  }, []);
  const [text, setText] = useSaved(`q:${q.id}:text`, '');
  const [grade, setGrade] = useSaved<GradeResult | null>(`q:${q.id}:grade`, null);
  const [busy, setBusy] = useState(false);
  const ctl = useRef<AbortController | null>(null);
  const gradeIt = async () => {
    setBusy(true);
    timer.pause();
    ctl.current = new AbortController();
    const g = await gradeWritten(interviewRequest(q, text), [], ctl.current.signal);
    setBusy(false);
    if (g.gradedBy !== 'claude') {
      setAi(false);
      return;
    }
    setGrade(g);
    setReveal(true);
    rate(Math.max(1, Math.round((g.score / 20) * 10) / 10), false);
  };
  return (
    <Card>
      <div className="mb-2 flex flex-wrap gap-1.5">
        <Pill tone="violet">{q.type}</Pill>
        {q.competencies.map((c) => <Pill key={c}>{competencyName(c)}</Pill>)}
        {prev && <Pill tone="emerald">Last: {prev.rating}/5</Pill>}
      </div>
      <p className="text-lg font-semibold leading-snug">{q.question}</p>
      <div className="mt-3 flex items-center gap-2">
        <span className={`text-2xl font-bold tabular-nums ${timer.remaining < 0 ? 'text-rose-600' : ''}`}>{fmtSec(timer.remaining)}</span>
        {timer.running ? <Button variant="secondary" onClick={timer.pause}>Pause</Button> : <Button variant="secondary" onClick={timer.start}>{timer.elapsed ? 'Resume' : 'Start timer'}</Button>}
        <span className="text-xs text-slate-500">Aim for 90 to 120 seconds</span>
      </div>
      {ai && !grade && (
        <div className="mt-4">
          <div className="mb-1 text-sm font-semibold text-slate-600">Mock interviewer: answer out loud with Dictate, or type it</div>
          <AnswerBox value={text} onChange={setText} minWords={80} maxWords={350} rows={7} disabled={busy} placeholder="Say or type your answer as you would in the interview…" />
          {busy ? (
            <div className="mt-2 flex gap-2">
              <div className="flex-1 rounded-xl bg-brand-50 p-3 text-center text-sm text-brand-800">The interviewer is scoring your answer…</div>
              <Button variant="secondary" onClick={() => ctl.current?.abort()}>Stop</Button>
            </div>
          ) : (
            <Button className="mt-2 w-full" disabled={text.trim().split(/\s+/).length < 20} onClick={gradeIt}>Grade my answer</Button>
          )}
        </div>
      )}
      {grade && (
        <div className="mt-4">
          <GradeView g={grade} />
          <Button className="mt-2 w-full" onClick={onNext}>Next question ›</Button>
        </div>
      )}
      {!reveal ? (
        <Button className="mt-4 w-full" variant="secondary" onClick={() => { setReveal(true); timer.pause(); }}>Reveal a strong answer</Button>
      ) : (
        <div className="mt-4 rounded-xl bg-slate-50 p-3">
          <Markdown text={q.strongAnswer} />
          <div className="mt-2 text-sm font-semibold text-slate-600">What they listen for</div>
          <ul className="list-disc pl-5 text-sm text-slate-700">
            {q.lookFor.map((l, i) => <li key={i}>{l}</li>)}
          </ul>
        </div>
      )}
      {!grade && <>
      <div className="mt-4 text-sm font-semibold text-slate-600">{ai ? 'Or rate yourself:' : 'How did your answer go?'}</div>
      <div className="mt-1.5 grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onClick={() => rate(n)} className="min-h-11 rounded-xl border border-slate-300 bg-white text-base font-semibold active:bg-brand-50">{n}</button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-slate-400"><span>Rambled / blank</span><span>Crisp, specific, with numbers</span></div>
      </>}
    </Card>
  );
}

export default function QuestionBank() {
  const { progress } = useStore();
  const [type, setType] = useSaved<(typeof TYPES)[number]>('qbank:type', 'property');
  const [mode, setMode] = useSaved<'weakest' | 'order'>('qbank:mode', 'weakest');
  const { update } = useStore();
  // The list order is frozen when you pick a filter, and saved, so reopening lands on the same question
  const [order, setOrder] = useSaved<{ f: string; ids: string[] } | null>('qbank:order', null);
  const f = `${type}:${mode}`;
  const [currentId, setCurrentId] = useSaved<string | null>('qbank:current', null);
  const computed = useMemo(() => {
    const qs = questions.filter((q) => type === 'all' || q.type === type);
    if (mode === 'order') return qs;
    // unpracticed first, then lowest-rated
    return [...qs].sort((a, b) => (progress.questions[a.id]?.rating ?? 0) - (progress.questions[b.id]?.rating ?? 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, mode]);
  const list = order?.f === f ? order.ids.map((id) => questions.find((q) => q.id === id)).filter((q): q is (typeof questions)[number] => !!q) : computed;
  useEffect(() => {
    if (order?.f !== f) setOrder({ f, ids: computed.map((q) => q.id) });
  }, [order, f, computed, setOrder]);
  const i = Math.max(0, list.findIndex((q) => q.id === currentId));
  const q = list[i];
  const setI = (n: number) => {
    const nextQ = list[((n % list.length) + list.length) % list.length];
    if (q) update((p) => clearSession(p, `q:${q.id}:`)); // moving on: the next visit to this question starts fresh
    setCurrentId(nextQ?.id ?? null);
  };
  return (
    <Page title="Question bank" back="/interview">
      <div className="-mx-4 mb-2 flex gap-1 overflow-x-auto px-4 pb-1">
        {TYPES.map((t) => (
          <button key={t} onClick={() => { setType(t); setCurrentId(null); }} className={`min-h-10 shrink-0 rounded-full px-3.5 text-sm capitalize ${type === t ? 'bg-slate-800 text-white' : 'bg-white ring-1 ring-slate-200'}`}>{t}</button>
        ))}
      </div>
      <div className="mb-3 flex items-center justify-between text-sm text-slate-500">
        <span>Question {i + 1} of {list.length}</span>
        <button className="text-brand-700" onClick={() => { setMode(mode === 'weakest' ? 'order' : 'weakest'); setCurrentId(null); }}>{mode === 'weakest' ? 'Weakest first' : 'In order'} ⇄</button>
      </div>
      {q ? <Drill key={q.id} q={q} onNext={() => setI(i + 1)} /> : <Card>No questions.</Card>}
      <Button variant="ghost" className="mt-2 w-full" onClick={() => setI(i + 1)}>Skip ›</Button>
    </Page>
  );
}
