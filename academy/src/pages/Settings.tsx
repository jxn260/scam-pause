import { useEffect, useRef, useState } from 'react';
import { Button, Card, ConfirmButton, Page, Section } from '../components/ui';
import { LangToggle } from '../components/LangToggle';
import { emptyProgress, exportProgress, importProgress, type Progress } from '../lib/progress';
import { useStore } from '../store';
import { capability, inClaudeViewer, type Downloads } from '../platform';

const SYNC_TEXT = {
  local: 'Saved on this device only.',
  connecting: 'Connecting to your Claude account…',
  synced: 'Synced to your Claude account. Open this app on your phone or computer and your progress follows you.',
  saving: 'Saving to your Claude account…',
  error: 'Could not reach sync right now. Progress is still saved on this device.',
};

export default function Settings() {
  const { progress, replace, sync } = useStore();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<Progress | null>(null);
  const [paste, setPaste] = useState('');
  const [showPaste, setShowPaste] = useState(false);
  const [downloads, setDownloads] = useState<Downloads | null>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    capability<Downloads>('downloads').then(setDownloads);
  }, []);

  const name = `cam-academy-progress-${new Date().toISOString().slice(0, 10)}.json`;

  const doExport = async () => {
    const text = exportProgress(progress);
    if (downloads) {
      try {
        await downloads.save({ filename: name, data: text });
        setMsg({ ok: true, text: `Saved ${name}.` });
      } catch {
        setMsg({ ok: false, text: 'The download was declined. Use Copy instead.' });
      }
      return;
    }
    if (inClaudeViewer()) {
      setMsg({ ok: false, text: 'Downloads are not available here. Use Copy instead.' });
      return;
    }
    const blob = new Blob([text], { type: 'application/json' });
    const f = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [f] })) {
      try {
        await navigator.share({ files: [f], title: 'Academy progress' });
        setMsg({ ok: true, text: 'Exported.' });
        return;
      } catch {
        /* cancelled: fall back to a download */
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg({ ok: true, text: `Downloaded ${name}.` });
  };

  const doCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportProgress(progress));
      setMsg({ ok: true, text: 'Copied. Paste it into a note or email to keep a backup.' });
    } catch {
      setMsg({ ok: false, text: 'Copy was blocked by the browser.' });
    }
  };

  const stage = (text: string) => {
    try {
      setPending(importProgress(text));
      setMsg(null);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  };

  return (
    <Page title="Settings & data" back="/more">
      <Section title="Sync">
        <Card>
          <div className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${sync === 'synced' ? 'bg-emerald-500' : sync === 'error' ? 'bg-rose-500' : sync === 'local' ? 'bg-slate-400' : 'bg-amber-500'}`} />
            <span className="text-sm">{SYNC_TEXT[sync]}</span>
          </div>
          {sync === 'local' && <p className="mt-2 text-xs text-slate-500">Open the app from its Claude link while signed in to sync across devices. Otherwise, export a backup now and then.</p>}
        </Card>
      </Section>
      <Section title="Simulator language">
        <Card className="flex items-center justify-between">
          <span className="text-sm">Ticket Queue and Site Visit text and labels</span>
          <LangToggle />
        </Card>
      </Section>
      <Section title="Backup">
        <Card>
          <div className="grid gap-2">
            <Button onClick={doExport}>Export progress (JSON file)</Button>
            <Button variant="secondary" onClick={doCopy}>Copy progress to clipboard</Button>
            <Button variant="secondary" onClick={() => file.current?.click()}>Import from file…</Button>
            <Button variant="ghost" onClick={() => setShowPaste(!showPaste)}>Import by pasting…</Button>
            <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) stage(await f.text()); e.target.value = ''; }} />
          </div>
          {showPaste && (
            <div className="mt-2">
              <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={4} placeholder="Paste exported progress here" className="w-full rounded-xl border border-slate-300 p-2 font-mono text-xs" />
              <Button variant="secondary" className="mt-1 w-full" disabled={!paste.trim()} onClick={() => stage(paste)}>Check pasted progress</Button>
            </div>
          )}
          {pending && (
            <div className="mt-3 rounded-xl bg-amber-50 p-3 text-sm">
              <p>This backup has {pending.xp} XP and {Object.keys(pending.lessons).length} lessons. Importing replaces your current progress.</p>
              <div className="mt-2 flex gap-2">
                <Button variant="secondary" className="flex-1" onClick={() => setPending(null)}>Cancel</Button>
                <Button className="flex-1" onClick={() => { replace(pending); setPending(null); setPaste(''); setMsg({ ok: true, text: 'Progress imported.' }); }}>Replace</Button>
              </div>
            </div>
          )}
          {msg && <p className={`mt-2 text-sm ${msg.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{msg.text}</p>}
        </Card>
      </Section>
      <Section title="Danger zone">
        <ConfirmButton variant="secondary" className="w-full" confirmText="Tap again to erase everything" onConfirm={() => { replace(emptyProgress()); setMsg({ ok: true, text: 'Progress reset.' }); }}>
          Reset all progress
        </ConfirmButton>
      </Section>
      <p className="text-xs text-slate-400">XP {progress.xp} · {Object.keys(progress.lessons).length} lessons · {Object.keys(progress.sims).length} simulators · started {progress.createdAt.slice(0, 10)}</p>
    </Page>
  );
}
