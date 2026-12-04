import { useStore } from '../store';
import type { Lang } from '../lib/i18n';

export function useLang(): [Lang, (l: Lang) => void] {
  const { progress, update } = useStore();
  return [progress.settings.lang, (lang) => update((p) => ({ ...p, settings: { ...p.settings, lang } }))];
}

export function LangToggle() {
  const [lang, setLang] = useLang();
  return (
    <div className="flex overflow-hidden rounded-lg border border-slate-300 text-xs font-semibold" role="group" aria-label="Language">
      {(['en', 'es'] as const).map((l) => (
        <button key={l} onClick={() => setLang(l)} className={`min-h-9 min-w-10 px-2 ${lang === l ? 'bg-slate-800 text-white' : 'bg-white text-slate-600'}`}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
