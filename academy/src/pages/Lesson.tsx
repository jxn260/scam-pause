import { useEffect, useMemo, useRef } from 'react';
import { Button, Card, Choice, Markdown, Page, Pill } from '../components/ui';
import { allLessons, competencyName, findLesson } from '../content';
import { useSaved, useStore, navigate } from '../store';
import { clearSession, recordLesson } from '../lib/progress';
import { checkScore, scoreOrder } from '../lib/quiz';
import { mulberry32, shuffle } from '../lib/rng';
import type { CheckQuestion } from '../types';

function OrderQuestion({ q, onDone, k }: { q: Extract<CheckQuestion, { type: 'order' }>; onDone: (score: number) => void; k: string }) {
  const shuffled = useMemo(() => {
    let s = shuffle(mulberry32(q.items.length * 7919 + q.prompt.length), q.items);
    if (s.every((x, i) => x === q.items[i])) s = [...s].reverse();
    return s;
  }, [q]);
  const [picked, setPicked] = useSaved<string[]>(`${k}:picked`, []);
  const [submitted, setSubmitted] = useSaved(`${k}:submitted`, false);
  const remaining = shuffled.filter((x) => !picked.includes(x));
  return (
    <div>
      <p className="mb-2 text-sm text-slate-500">Tap the items in the correct order.</p>
      <ol className="mb-3 space-y-1.5">
        {picked.map((x, i) => (
          <li key={x}>
            <Choice
              label={
                <span>
                  <span className="mr-2 font-semibold text-slate-500">{i + 1}.</span>
                  {x}
                </span>
              }
              state={submitted ? (q.items[i] === x ? 'right' : 'wrong') : 'partial'}
              onClick={() => !submitted && setPicked(picked.filter((p) => p !== x))}
            />
          </li>
        ))}
      </ol>
      <div className="space-y-1.5">
        {remaining.map((x) => (
          <Choice key={x} label={x} onClick={() => setPicked([...picked, x])} />
        ))}
      </div>
      {submitted && (
        <div className="mt-3 text-sm text-slate-700">
          <div className="font-medium">Correct order:</div>
          <ol className="ml-5 list-decimal">
            {q.items.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ol>
          <p className="mt-2">{q.explanation}</p>
        </div>
      )}
      {!submitted && (
        <Button
          className="mt-3 w-full"
          disabled={remaining.length > 0}
          onClick={() => {
            setSubmitted(true);
            onDone(scoreOrder(q.items, picked));
          }}
        >
          Check order
        </Button>
      )}
    </div>
  );
}

function ChoiceQuestion({ q, onDone, k }: { q: Extract<CheckQuestion, { type: 'mc' | 'scenario' }>; onDone: (score: number) => void; k: string }) {
  const [sel, setSel] = useSaved<number | null>(`${k}:sel`, null);
  return (
    <div>
      <div className="space-y-1.5">
        {q.options.map((o, i) => (
          <Choice
            key={i}
            label={o}
            state={sel === null ? undefined : i === q.answer ? 'right' : i === sel ? 'wrong' : undefined}
            onClick={() => {
              if (sel !== null) return;
              setSel(i);
              onDone(i === q.answer ? 1 : 0);
            }}
          />
        ))}
      </div>
      {sel !== null && <p className="mt-3 text-sm text-slate-700">{q.explanation}</p>}
    </div>
  );
}

export function Quiz({ questions, onComplete, saveKey }: { questions: CheckQuestion[]; onComplete: (score: number) => void; saveKey: string }) {
  const [scores, setScores] = useSaved<(number | null)[]>(`${saveKey}:scores`, () => questions.map(() => null));
  const done = scores.every((s) => s !== null);
  return (
    <div className="space-y-4">
      {questions.map((q, i) => (
        <Card key={i}>
          <div className="mb-1 flex items-center gap-2">
            <Pill>{q.type === 'mc' ? 'Multiple choice' : q.type === 'order' ? 'Ordering' : 'Scenario'}</Pill>
            <span className="text-xs text-slate-400">
              {i + 1}/{questions.length}
            </span>
          </div>
          <p className="mb-3 font-medium">{q.prompt}</p>
          {q.type === 'order' ? (
            <OrderQuestion k={`${saveKey}:q${i}`} q={q} onDone={(s) => setScores((x) => x.map((v, j) => (j === i ? s : v)))} />
          ) : (
            <ChoiceQuestion k={`${saveKey}:q${i}`} q={q} onDone={(s) => setScores((x) => x.map((v, j) => (j === i ? s : v)))} />
          )}
        </Card>
      ))}
      {done && (
        <Button className="w-full" onClick={() => onComplete(checkScore(scores as number[]))}>
          Finish lesson · score {checkScore(scores as number[])}
        </Button>
      )}
    </div>
  );
}

export default function LessonPage({ param }: { param?: string }) {
  const lesson = param ? findLesson(param) : undefined;
  const { update, progress } = useStore();
  const [finished, setFinished] = useSaved<number | null>(`lesson:${param}:finished`, null);
  // Reading position autosaves: reopening the lesson scrolls back to where you were
  const [scrollY, setScrollY] = useSaved(`lesson:${param}:scroll`, 0);
  const restored = useRef(false);
  useEffect(() => {
    if (!restored.current) {
      restored.current = true;
      if (scrollY > 0) window.setTimeout(() => window.scrollTo(0, scrollY), 50);
    }
    let t = 0;
    const on = () => {
      window.clearTimeout(t);
      t = window.setTimeout(() => setScrollY(Math.round(window.scrollY)), 400);
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('scroll', on);
    };
  }, [setScrollY]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lesson) return <Page title="Not found" back="/learn">Lesson not found.</Page>;
  const idx = allLessons.findIndex((l) => l.id === lesson.id);
  const next = allLessons[idx + 1];
  const prev = progress.lessons[lesson.id];

  return (
    <Page title={lesson.title} back={`/module/${lesson.moduleId}`}>
      <div className="mb-3 flex flex-wrap gap-1.5">
        <Pill>{lesson.minutes} min</Pill>
        {lesson.competencies.map((c) => (
          <Pill key={c} tone="brand">
            {competencyName(c)}
          </Pill>
        ))}
        {prev && <Pill tone="emerald">Done · {prev.checkScore}</Pill>}
      </div>
      <p className="mb-4 text-[15px] italic text-slate-600">{lesson.summary}</p>

      {lesson.sections.map((s, i) => (
        <section key={i} className="mb-5">
          <h2 className="mb-2 text-lg font-semibold">{s.heading}</h2>
          <Markdown text={s.body} />
        </section>
      ))}

      {lesson.experienceMap && (
        <div className="mb-5 rounded-2xl border border-violet-200 bg-violet-50 p-4">
          <div className="mb-1 text-sm font-semibold text-violet-900">🧭 How your experience maps</div>
          <Markdown text={lesson.experienceMap} />
        </div>
      )}

      <h2 className="mb-2 text-lg font-semibold">Quick check</h2>
      {finished === null ? (
        <Quiz
          saveKey={`lesson:${lesson.id}:quiz`}
          questions={lesson.check}
          onComplete={(score) => {
            setFinished(score);
            update((p, day) => recordLesson(clearSession(p, `lesson:${lesson.id}:quiz`), lesson.id, score, day));
          }}
        />
      ) : (
        <Card className="text-center">
          <div className="text-3xl font-bold">{finished}</div>
          <div className="text-sm text-slate-500">Check score saved</div>
          <Button variant="ghost" className="mt-1" onClick={() => setFinished(null)}>Retake the quick check</Button>
        </Card>
      )}

      <div className="my-5 rounded-2xl border border-brand-500/40 bg-brand-50 p-4">
        <div className="mb-1 text-sm font-semibold text-brand-900">🎤 How this shows up in the interview</div>
        <Markdown text={lesson.interviewNote} />
      </div>

      {finished !== null && next && (
        <Button className="w-full" onClick={() => navigate(`/lesson/${next.id}`)}>
          Next: {next.title} ›
        </Button>
      )}
    </Page>
  );
}
