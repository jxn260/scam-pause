import { link } from '../store';
import { Fragment, useEffect, useState, type ReactNode } from 'react';

export function Page({ title, back, children, right }: { title: string; back?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mx-auto max-w-xl px-4 pb-28 pt-3 lg:max-w-3xl lg:px-8 lg:pb-12">
      <header className="safe-top sticky top-0 z-20 -mx-4 mb-3 flex items-center gap-2 border-b border-slate-200 bg-slate-50/95 px-4 py-3 lg:-mx-8 lg:px-8 backdrop-blur">
        {back !== undefined && (
          <a href={link(back)} className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-2xl text-slate-600 active:bg-slate-200" aria-label="Back">
            ‹
          </a>
        )}
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{title}</h1>
        {right}
      </header>
      {children}
    </div>
  );
}

export function Card({ children, className = '', onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm ${onClick ? 'cursor-pointer active:bg-slate-50' : ''} ${className}`}>
      {children}
    </div>
  );
}

export function LinkCard({ href, children, className = '' }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={link(href)} className={`block rounded-2xl border border-slate-200 bg-white p-4 shadow-sm active:bg-slate-50 ${className}`}>
      {children}
    </a>
  );
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-brand-600 text-white active:bg-brand-700 disabled:bg-slate-300',
  secondary: 'bg-white text-slate-800 border border-slate-300 active:bg-slate-100 disabled:text-slate-400',
  ghost: 'text-brand-700 active:bg-brand-50',
  danger: 'bg-rose-600 text-white active:bg-rose-700',
};

export function Button({
  children,
  onClick,
  variant = 'primary',
  disabled,
  className = '',
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: Variant;
  disabled?: boolean;
  className?: string;
  type?: 'button' | 'submit';
}) {
  return (
    <button type={type} disabled={disabled} onClick={onClick} className={`min-h-11 rounded-xl px-4 py-2.5 text-base font-medium transition ${VARIANTS[variant]} ${className}`}>
      {children}
    </button>
  );
}

/** Two-tap confirm (the claude.ai viewer blocks window.confirm). The first tap arms it; tap again within 4 s to run. */
export function ConfirmButton({ children, confirmText = 'Tap again to confirm', onConfirm, variant = 'ghost', className = '', plain }: { children: ReactNode; confirmText?: string; onConfirm: () => void; variant?: Variant; className?: string; plain?: boolean }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(t);
  }, [armed]);
  const click = () => (armed ? (setArmed(false), onConfirm()) : setArmed(true));
  if (plain)
    return (
      <button type="button" onClick={click} className={`min-h-11 text-sm ${armed ? 'font-semibold text-rose-700' : 'text-slate-500'} ${className}`}>
        {armed ? confirmText : children}
      </button>
    );
  return (
    <Button variant={armed ? 'danger' : variant} className={className} onClick={click}>
      {armed ? confirmText : children}
    </Button>
  );
}

/** A large tap-target option button used in quizzes and simulators. */
export function Choice({ label, selected, onClick, state, sub }: { label: ReactNode; selected?: boolean; onClick?: () => void; state?: 'right' | 'wrong' | 'partial'; sub?: ReactNode }) {
  const color =
    state === 'right'
      ? 'border-emerald-500 bg-emerald-50'
      : state === 'wrong'
        ? 'border-rose-400 bg-rose-50'
        : state === 'partial'
          ? 'border-amber-400 bg-amber-50'
          : selected
            ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600'
            : 'border-slate-200 bg-white active:bg-slate-50';
  return (
    <button type="button" onClick={onClick} className={`block min-h-11 w-full rounded-xl border px-3 py-2.5 text-left text-[15px] leading-snug ${color}`}>
      {label}
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </button>
  );
}

export function Bar({ value, className = '', color = 'bg-brand-600' }: { value: number; className?: string; color?: string }) {
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-slate-200 ${className}`}>
      <div className={`h-full rounded-full ${color} transition-all`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Pill({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'brand' | 'amber' | 'rose' | 'emerald' | 'violet' }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-700',
    brand: 'bg-brand-100 text-brand-900',
    amber: 'bg-amber-100 text-amber-900',
    rose: 'bg-rose-100 text-rose-800',
    emerald: 'bg-emerald-100 text-emerald-800',
    violet: 'bg-violet-100 text-violet-800',
  };
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-xl bg-slate-100 p-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="text-xl font-semibold tabular-nums">{value}</div>
      {sub && <div className="text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export function Fictional({ text = 'Fictional practice data. Not real sites, vendors, policies or numbers.' }: { text?: string }) {
  return <div className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">⚠︎ {text}</div>;
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="mb-5">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

export function scoreTone(n: number): 'emerald' | 'amber' | 'rose' {
  return n >= 80 ? 'emerald' : n >= 60 ? 'amber' : 'rose';
}

// ---------- Minimal markdown: paragraphs, bullets, numbered lists, bold, italic, [verify] ----------

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|\[verify\])/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok === '[verify]') out.push(<span key={k++} className="ml-0.5 rounded bg-amber-100 px-1 text-[11px] font-semibold uppercase text-amber-800">verify</span>);
    else if (tok.startsWith('**')) out.push(<strong key={k++}>{tok.slice(2, -2)}</strong>);
    else out.push(<em key={k++}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const blocks = text.split(/\n\s*\n/);
  return (
    <div className="prose-lite text-[15px] text-slate-800">
      {blocks.map((b, i) => {
        const lines = b.split('\n').filter((l) => l.trim());
        if (lines.length && lines.every((l) => /^\s*[-•]\s+/.test(l)))
          return (
            <ul key={i}>
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*[-•]\s+/, ''))}</li>
              ))}
            </ul>
          );
        if (lines.length && lines.every((l) => /^\s*\d+[.)]\s+/.test(l)))
          return (
            <ol key={i}>
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*\d+[.)]\s+/, ''))}</li>
              ))}
            </ol>
          );
        // mixed block: render lines with soft breaks, bullets inline
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(l.replace(/^\s*[-•]\s+/, '• '))}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

export function money(n: number, dp = 0): string {
  const sign = n < 0 ? '-' : '';
  return `${sign}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
}

export function pct(n: number, dp = 0): string {
  return `${(n * 100).toFixed(dp)}%`;
}
