import { useEffect, useRef, useState } from 'react';
import { capability, type Dictation } from '../platform';
import { wordCount } from '../lib/jobsim';
import type { GradeResult } from '../lib/ai';
import { Bar, Pill, scoreTone } from './ui';

/** Dictation through the claude.ai viewer (Chromium and the desktop app). Null elsewhere. */
export function useDictation(onText: (t: string) => void) {
  const [d, setD] = useState<Dictation | null>(null);
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState('');
  const cb = useRef(onText);
  cb.current = onText;
  useEffect(() => {
    let live = true;
    capability<Dictation>('dictation').then((x) => {
      if (!live || !x) return;
      x.onPartial(({ text }) => setPartial(text));
      x.onFinal(({ text }) => {
        setPartial('');
        cb.current(text);
      });
      x.onState(({ state }) => setListening(state === 'listening'));
      setD(x);
    });
    return () => {
      live = false;
    };
  }, []);
  const start = () => {
    if (!d) return;
    d.start().catch(() => setListening(false));
  };
  const stop = () => {
    d?.stop().catch(() => undefined);
  };
  return { available: !!d, listening, partial, start, stop };
}

export function AnswerBox({
  value,
  onChange,
  minWords,
  maxWords,
  placeholder,
  rows = 9,
  lang,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  minWords?: number;
  maxWords?: number;
  placeholder?: string;
  rows?: number;
  lang?: string;
  disabled?: boolean;
}) {
  const latest = useRef(value);
  latest.current = value;
  const dict = useDictation((t) => onChange((latest.current ? latest.current.replace(/\s*$/, ' ') : '') + t));
  const n = wordCount(value);
  const tone = minWords && n < minWords ? 'text-amber-700' : maxWords && n > maxWords ? 'text-rose-700' : 'text-slate-500';
  return (
    <div>
      <textarea
        value={value}
        lang={lang}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        placeholder={placeholder}
        className="w-full rounded-xl border border-slate-300 bg-white p-3 text-[15px] leading-relaxed focus:border-brand-500 focus:outline-none disabled:bg-slate-50"
      />
      {dict.partial && <p className="mt-1 text-sm italic text-slate-400">{dict.partial}…</p>}
      <div className="mt-1 flex items-center justify-between gap-2 text-xs">
        <span className={tone}>
          {n} words{minWords && maxWords ? ` · aim for ${minWords} to ${maxWords}` : ''}
        </span>
        {dict.available && !disabled && (
          <button type="button" onClick={dict.listening ? dict.stop : dict.start} className={`min-h-10 rounded-full px-3 text-sm font-medium ${dict.listening ? 'bg-rose-600 text-white' : 'bg-white ring-1 ring-slate-300'}`}>
            {dict.listening ? '■ Stop dictating' : '🎙 Dictate'}
          </button>
        )}
      </div>
    </div>
  );
}

export function GradeView({ g }: { g: GradeResult }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-semibold">{g.gradedBy === 'claude' ? 'Graded by Claude against the rubric' : 'Graded by the built-in rubric'}</span>
        <Pill tone={scoreTone(g.score)}>{g.score}/100</Pill>
      </div>
      <div className="space-y-2">
        {g.criteria.map((c) => (
          <div key={c.criterion}>
            <div className="flex justify-between gap-2 text-sm">
              <span>{c.criterion}</span>
              <span className="shrink-0 tabular-nums text-slate-500">
                {Math.round(c.points * 10) / 10}/{c.max}
              </span>
            </div>
            <Bar value={(c.points / (c.max || 1)) * 100} color={c.points / (c.max || 1) >= 0.75 ? 'bg-emerald-500' : c.points / (c.max || 1) >= 0.5 ? 'bg-amber-500' : 'bg-rose-500'} />
            {c.note && <p className="mt-0.5 text-xs text-slate-500">{c.note}</p>}
          </div>
        ))}
      </div>
      {g.feedback && <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{g.feedback}</p>}
      {g.note && <p className="mt-2 text-xs text-amber-700">{g.note}</p>}
      {g.gradedBy === 'rubric' && <p className="mt-2 text-xs text-slate-400">The built-in rubric checks for required content and length only. Compare with the model answer for tone and judgment.</p>}
    </div>
  );
}
