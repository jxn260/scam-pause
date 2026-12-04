import { link } from '../../store';
import { useEffect, useRef, useState } from 'react';
import { Button, Card, Page } from '../../components/ui';
import { fmtSec } from '../../components/Timer';
import { questions } from '../../content';

interface Take {
  url: string;
  seconds: number;
  prompt: string;
}

function pickMime(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  for (const t of ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']) if (MediaRecorder.isTypeSupported?.(t)) return t;
  return undefined;
}

export default function VoicePractice() {
  const [prompt, setPrompt] = useState(() => questions[Math.floor(Math.random() * Math.max(1, questions.length))]?.question ?? 'Tell me about yourself.');
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [takes, setTakes] = useState<Take[]>([]);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);
  const supported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => setElapsed((Date.now() - started.current) / 1000), 250);
    return () => window.clearInterval(id);
  }, [recording]);
  // Free object URLs only when leaving the page
  const urls = useRef<string[]>([]);
  useEffect(() => {
    urls.current = takes.map((t) => t.url);
  }, [takes]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const start = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickMime();
      const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks.current, { type: r.mimeType || mime || 'audio/webm' });
        setTakes((ts) => [{ url: URL.createObjectURL(blob), seconds: (Date.now() - started.current) / 1000, prompt }, ...ts]);
      };
      rec.current = r;
      started.current = Date.now();
      setElapsed(0);
      r.start();
      setRecording(true);
    } catch (e) {
      setError(`Couldn't access the microphone: ${(e as Error).message}. On iPhone, allow microphone access for Safari in Settings. Inside the Claude app the microphone is only available through Dictate in the Question bank.`);
    }
  };
  const stop = () => {
    rec.current?.stop();
    setRecording(false);
  };

  return (
    <Page title="Voice practice" back="/interview">
      <a href={link('/interview/questions')} className="mb-3 block rounded-xl border border-brand-500 bg-brand-50 p-3 text-sm">
        <b>Want a grade?</b> In the Question bank, use <b>🎙 Dictate</b> to answer out loud and the mock interviewer scores your answer against a rubric (in the Claude app). Recording below works in a regular browser, for listening back.
      </a>
      <p className="mb-3 text-sm text-slate-600">Recordings stay in this browser tab only. Nothing is uploaded or saved, and they disappear when you leave the page.</p>
      <Card>
        <div className="text-xs font-semibold uppercase text-slate-500">Prompt</div>
        <p className="mt-1 text-lg font-semibold leading-snug">{prompt}</p>
        <Button variant="ghost" className="!px-0" onClick={() => setPrompt(questions[Math.floor(Math.random() * questions.length)]?.question ?? prompt)}>Another question ↻</Button>
        <div className="my-3 text-center text-5xl font-bold tabular-nums">{fmtSec(elapsed)}</div>
        {!supported ? (
          <p className="text-sm text-rose-700">This browser doesn't support in-browser recording (it needs MediaRecorder; Safari supports it on iOS 14.3+). Inside the Claude app, recording isn't available, so use Dictate in the Question bank.</p>
        ) : recording ? (
          <Button variant="danger" className="w-full" onClick={stop}>■ Stop</Button>
        ) : (
          <Button className="w-full" onClick={start}>● Record</Button>
        )}
        {error && <p className="mt-2 text-sm text-rose-700">{error}</p>}
      </Card>
      {takes.length > 0 && (
        <div className="mt-4 space-y-2">
          {takes.map((t, i) => (
            <Card key={t.url} className="!p-3">
              <div className="text-xs text-slate-500">Take {takes.length - i} · {fmtSec(t.seconds)} {t.seconds > 150 ? '· a bit long' : t.seconds < 45 ? '· maybe too short' : '· good length'}</div>
              <div className="mb-2 line-clamp-2 text-sm">{t.prompt}</div>
              <audio controls src={t.url} className="w-full" />
            </Card>
          ))}
        </div>
      )}
      <Card className="mt-4 bg-slate-100 text-sm">
        <div className="font-semibold">Self-review checklist</div>
        <ul className="mt-1 list-disc pl-5 text-slate-700">
          <li>Did you answer in the first sentence?</li>
          <li>Did you say "I" and give at least one number?</li>
          <li>Did you tie it back to sites, hosts or customers?</li>
          <li>Filler words: count your "um"s and "like"s.</li>
        </ul>
      </Card>
    </Page>
  );
}
