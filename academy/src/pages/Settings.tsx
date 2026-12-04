import { useRef, useState } from 'react';
import { Button, Card, Page, Section } from '../components/ui';
import { LangToggle } from '../components/LangToggle';
import { emptyProgress, exportProgress, importProgress } from '../lib/progress';
import { useStore } from '../store';

export default function Settings() {
  const { progress, replace } = useStore();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const doExport = async () => {
    const text = exportProgress(progress);
    const name = `cam-academy-progress-${new Date().toISOString().slice(0, 10)}.json`;
    const blob = new Blob([text], { type: 'application/json' });
    // On iPhone the share sheet is the most reliable way to save a file
    const f = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [f] })) {
      try {
        await navigator.share({ files: [f], title: 'Academy progress' });
        setMsg({ ok: true, text: 'Exported.' });
        return;
      } catch {
        /* user cancelled or share failed: fall back to download */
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

  const doImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      const p = importProgress(await f.text());
      if (!confirm('Replace your current progress with this file?')) return;
      replace(p);
      setMsg({ ok: true, text: 'Progress imported.' });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
    if (file.current) file.current.value = '';
  };

  return (
    <Page title="Settings & data" back="/more">
      <Section title="Simulator language">
        <Card className="flex items-center justify-between">
          <span className="text-sm">Ticket Queue and Site Visit text and labels</span>
          <LangToggle />
        </Card>
      </Section>
      <Section title="Your progress">
        <Card>
          <p className="text-sm text-slate-600">Progress is saved in this browser only (localStorage). Export it as a backup or to move to another device. Heads-up: iOS can clear site data for home-screen apps that go unused for a few weeks, so export now and then.</p>
          <div className="mt-3 grid gap-2">
            <Button onClick={doExport}>Export progress (JSON)</Button>
            <Button variant="secondary" onClick={() => file.current?.click()}>Import progress…</Button>
            <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => doImport(e.target.files?.[0])} />
          </div>
          {msg && <p className={`mt-2 text-sm ${msg.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{msg.text}</p>}
        </Card>
      </Section>
      <Section title="Danger zone">
        <Button variant="danger" className="w-full" onClick={() => confirm('Erase all progress? Export first if you want a backup.') && (replace(emptyProgress()), localStorage.removeItem('cam-academy-portfolio-game'), setMsg({ ok: true, text: 'Progress reset.' }))}>
          Reset all progress
        </Button>
      </Section>
      <p className="text-xs text-slate-400">XP {progress.xp} · {Object.keys(progress.lessons).length} lessons · {Object.keys(progress.sims).length} simulators · started {progress.createdAt.slice(0, 10)}</p>
    </Page>
  );
}
