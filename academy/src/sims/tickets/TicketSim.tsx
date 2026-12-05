import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, Choice, Fictional, Page, Pill, Stat, scoreTone } from '../../components/ui';
import { LangToggle, useLang } from '../../components/LangToggle';
import data from '../../content/sims/tickets.json';
import { t } from '../../lib/i18n';
import { clearSession, recordSim } from '../../lib/progress';
import { useSaved, useStore } from '../../store';
import {
  buildShift,
  DIFFICULTY,
  formatClock,
  responseDeadline,
  scoreTriage,
  shiftResult,
  slaRate,
  type Difficulty,
  type ShiftTicket,
  type TicketDef,
  type Triage,
} from '../../lib/tickets';

type Opt = { id: string; en: string; es: string };
const label = (opts: Opt[], id: string, lang: 'en' | 'es') => opts.find((o) => o.id === id)?.[lang] ?? id;

function ChipGroup({ opts, value, onChange, lang }: { opts: Opt[]; value: string; onChange: (v: string) => void; lang: 'en' | 'es' }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {opts.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          className={`min-h-10 rounded-full border px-3 py-1.5 text-sm ${value === o.id ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}
        >
          {o[lang]}
        </button>
      ))}
    </div>
  );
}

function TriagePanel({ ticket, lang, onSubmit, onClose }: { ticket: ShiftTicket; lang: 'en' | 'es'; onSubmit: (t: Triage) => void; onClose: () => void }) {
  const [tr, setTr] = useSaved<Triage>(`sim:tickets:tr:${ticket.def.id}`, { category: '', priority: '', owner: '', action: '', dueHours: 0 });
  const ready = tr.category && tr.priority && tr.owner && tr.action && tr.dueHours;
  const set = (k: keyof Triage) => (v: string) => setTr({ ...tr, [k]: k === 'dueHours' ? Number(v) : v });
  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-black/40" onClick={onClose}>
      <div className="mt-auto max-h-[88dvh] overflow-y-auto rounded-t-3xl bg-white p-4 pb-8 safe-bottom" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300" />
        <TicketText ticket={ticket} lang={lang} />
        {(
          [
            ['category', data.categories],
            ['priority', data.priorities],
            ['owner', data.owners],
            ['action', data.actions],
          ] as const
        ).map(([k, opts]) => (
          <div key={k} className="mt-4">
            <div className="mb-1.5 text-sm font-semibold text-slate-600">{t(lang, k)}</div>
            <ChipGroup opts={opts as Opt[]} value={tr[k]} onChange={set(k)} lang={lang} />
          </div>
        ))}
        <div className="mt-4">
          <div className="mb-1.5 text-sm font-semibold text-slate-600">{t(lang, 'due')}</div>
          <ChipGroup opts={data.dueOptions.map((h) => ({ id: String(h), en: h < 168 ? `${h} h` : '7 days', es: h < 168 ? `${h} h` : '7 días' }))} value={String(tr.dueHours || '')} onChange={set('dueHours')} lang={lang} />
        </div>
        <div className="mt-5 flex gap-2">
          <Button variant="secondary" onClick={onClose} className="flex-1">
            {t(lang, 'cancel')}
          </Button>
          <Button disabled={!ready} onClick={() => onSubmit(tr)} className="flex-[2]">
            {t(lang, 'submit')}
          </Button>
        </div>
      </div>
    </div>
  );
}

function TicketText({ ticket, lang }: { ticket: ShiftTicket; lang: 'en' | 'es' }) {
  const d = ticket.def;
  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center gap-1.5">
        {ticket.isEvent ? <Pill tone="violet">⚡ {lang === 'es' ? d.kindEs : d.kind}</Pill> : <Pill>{d.source}</Pill>}
        <span className="text-xs text-slate-500">{(data.sites as Record<string, string>)[d.site]}</span>
      </div>
      <p className="text-[15px] leading-snug">{lang === 'es' ? d.es : d.text}</p>
    </div>
  );
}

function Feedback({ ticket, lang }: { ticket: ShiftTicket; lang: 'en' | 'es' }) {
  if (!ticket.triage) return null;
  const s = scoreTriage(ticket.def.key, ticket.triage);
  const rows: [string, string, string, boolean, boolean | undefined][] = [
    [t(lang, 'category'), label(data.categories, ticket.triage.category, lang), ticket.def.key.category.map((x) => label(data.categories, x, lang)).join(' / '), s.fields.category.ok, false],
    [t(lang, 'priority'), ticket.triage.priority, ticket.def.key.priority.join(' / '), s.fields.priority.ok, s.fields.priority.partial],
    [t(lang, 'owner'), label(data.owners, ticket.triage.owner, lang), ticket.def.key.owner.map((x) => label(data.owners, x, lang)).join(' / '), s.fields.owner.ok, false],
    [t(lang, 'action'), label(data.actions, ticket.triage.action, lang), ticket.def.key.action.map((x) => label(data.actions, x, lang)).join(' / '), s.fields.action.ok, false],
    [t(lang, 'due'), `${ticket.triage.dueHours} h`, '', s.fields.due.ok, false],
  ];
  return (
    <div className="mt-2 space-y-1 text-sm">
      {rows.map(([k, mine, key, ok, partial]) => (
        <div key={k} className="flex gap-2">
          <span>{ok ? '✅' : partial ? '🟡' : '❌'}</span>
          <span className="text-slate-500">{k}:</span>
          <span className="min-w-0">
            {mine}
            {!ok && key && <span className="text-slate-500"> → {key}</span>}
          </span>
        </div>
      ))}
      <p className="pt-1 text-slate-600">
        <strong>{t(lang, 'why')}:</strong> {ticket.def.why}
      </p>
    </div>
  );
}

export default function TicketSim() {
  const [lang] = useLang();
  const { update } = useStore();
  // The whole shift autosaves. Reopening mid-shift brings it back paused, exactly where you left it.
  const [difficulty, setDifficulty] = useSaved<Difficulty>('sim:tickets:difficulty', 'easy');
  const [phase, setPhase] = useSaved<'setup' | 'run' | 'done'>('sim:tickets:phase', 'setup');
  const [tickets, setTickets] = useSaved<ShiftTicket[]>('sim:tickets:tickets', []);
  const [savedNow, setSavedNow] = useSaved('sim:tickets:now', 0);
  const [now, setNow] = useState(savedNow);
  const [paused, setPaused] = useState(phase === 'run');
  const [open, setOpen] = useSaved<string | null>('sim:tickets:open', null);
  const [lastDone, setLastDone] = useSaved<string | null>('sim:tickets:lastDone', null);
  const [eventBanner, setEventBanner] = useState<ShiftTicket | null>(null);
  const seenEvents = useRef(new Set<string>(tickets.filter((x) => x.isEvent && x.arrival <= savedNow).map((x) => x.def.id)));
  const lastSave = useRef(0);
  // The clock ticks 4 times a second: save it every 2 seconds, and whenever the shift pauses or ends
  useEffect(() => {
    if (paused || phase !== 'run' || Date.now() - lastSave.current > 2000) {
      lastSave.current = Date.now();
      setSavedNow(now);
    }
  }, [now, paused, phase, setSavedNow]);
  useEffect(() => {
    const hide = () => document.visibilityState === 'hidden' && setPaused(true);
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);
  const cfg = DIFFICULTY[difficulty];

  // Game clock
  useEffect(() => {
    if (phase !== 'run' || paused) return;
    const id = window.setInterval(() => setNow((n) => Math.min(cfg.shiftMin, n + cfg.simMinPerSec * 0.25)), 250);
    return () => window.clearInterval(id);
  }, [phase, paused, cfg]);

  const arrived = useMemo(() => tickets.filter((x) => x.arrival <= now), [tickets, now]);
  const pending = arrived.filter((x) => !x.triage).sort((a, b) => responseDeadline(a) - responseDeadline(b));
  const handled = arrived.filter((x) => x.triage).reverse();
  const allIn = tickets.length > 0 && tickets.every((x) => x.arrival <= now);

  // Event banner on arrival
  useEffect(() => {
    for (const x of arrived) {
      if (x.isEvent && !seenEvents.current.has(x.def.id)) {
        seenEvents.current.add(x.def.id);
        setEventBanner(x);
      }
    }
  }, [arrived]);

  // Ending early still counts every ticket in the shift: anything not triaged is a miss.
  const finish = () => {
    const res = shiftResult(tickets, cfg.shiftMin);
    update((p, day) => recordSim(p, 'tickets', res.score, day, `${difficulty}: quality ${res.quality}, SLA ${res.sla}%`));
    setPhase('done');
  };

  useEffect(() => {
    if (phase === 'run' && (now >= cfg.shiftMin || (allIn && pending.length === 0 && tickets.length > 0))) finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, phase, allIn, pending.length]);

  const start = () => {
    seenEvents.current = new Set();
    update((p) => clearSession(p, 'sim:tickets:tr:'));
    setTickets(buildShift(Date.now() % 1e9, difficulty, data.tickets as TicketDef[], data.events as TicketDef[]));
    setNow(0);
    setPaused(false);
    setLastDone(null);
    setPhase('run');
  };

  const sla = slaRate(tickets, now);

  if (phase === 'setup')
    return (
      <Page title="Ticket Queue" back="/practice" right={<LangToggle />}>
        <Fictional text={data.disclaimer} />
        <Card className="mb-4">
          <h2 className="font-semibold">A day in the submarket</h2>
          <p className="mt-1 text-sm text-slate-600">
            You cover {data.market}. Tickets arrive from customers, hosts, vendors and social media over an 8-hour shift. For each one, set the category, priority, owner, next action and a resolve-by target.
          </p>
          <ul className="mt-2 list-disc pl-5 text-sm text-slate-600">
            <li>Each ticket has a response clock (practice targets: P1 30 min, P2 2 h, P3 4 h, P4 end of shift). Triage it before the clock runs out.</li>
            <li>Resolve-by should match the priority (P1 4 h, P2 24 h, P3 72 h, P4 7 days).</li>
            <li>Score = 70% decision quality + 30% SLA rate.</li>
            <li>Random events: vendor no-shows, viral posts, host complaints and new sites going live.</li>
          </ul>
        </Card>
        <div className="mb-2 text-sm font-semibold text-slate-600">{t(lang, 'difficulty')}</div>
        <div className="mb-5 grid grid-cols-3 gap-2">
          {(['easy', 'medium', 'hard'] as const).map((d) => (
            <Choice key={d} selected={difficulty === d} onClick={() => setDifficulty(d)} label={<span className="font-medium">{t(lang, d)}</span>} sub={`${DIFFICULTY[d].tickets + DIFFICULTY[d].events} tickets · ${Math.round(DIFFICULTY[d].shiftMin / DIFFICULTY[d].simMinPerSec / 60)} min`} />
          ))}
        </div>
        <Button className="w-full" onClick={start}>
          {t(lang, 'start')}
        </Button>
      </Page>
    );

  if (phase === 'done') {
    const res = shiftResult(tickets, cfg.shiftMin);
    return (
      <Page title={t(lang, 'results')} back="/practice" right={<LangToggle />}>
        <div className="mb-4 grid grid-cols-3 gap-2">
          <Stat label={t(lang, 'score')} value={res.score} />
          <Stat label={t(lang, 'quality')} value={res.quality} />
          <Stat label={t(lang, 'sla')} value={`${res.sla}%`} />
        </div>
        <p className="mb-4 text-sm text-slate-600">
          Triaged {res.triaged} of {res.total} tickets. In the interview, talk about how you'd keep the SLA rate up: triage by customer impact first, merge duplicates, and send repeat patterns to a preventive fix.
        </p>
        <div className="space-y-2">
          {tickets.map((x) => (
              <Card key={x.def.id} className="!p-3">
                <TicketText ticket={x} lang={lang} />
                {x.triage ? (
                  <>
                    <div className="mt-1 flex gap-1.5">
                      <Pill tone={scoreTone(scoreTriage(x.def.key, x.triage).points)}>{scoreTriage(x.def.key, x.triage).points} pts</Pill>
                      <Pill tone={x.triagedAt! <= responseDeadline(x) ? 'emerald' : 'rose'}>{x.triagedAt! <= responseDeadline(x) ? 'In SLA' : 'Late'}</Pill>
                    </div>
                    <Feedback ticket={x} lang={lang} />
                  </>
                ) : (
                  <div className="mt-1">
                    <Pill tone="rose">Not triaged</Pill>
                    <p className="mt-1 text-sm text-slate-600">{x.def.why}</p>
                  </div>
                )}
              </Card>
            ))}
        </div>
        <Button className="mt-4 w-full" onClick={() => setPhase('setup')}>
          {t(lang, 'again')}
        </Button>
      </Page>
    );
  }

  const openTicket = tickets.find((x) => x.def.id === open);
  const nextArrival = tickets.find((x) => x.arrival > now);

  return (
    <Page title="Ticket Queue" back="/practice" right={<LangToggle />}>
      <div className="sticky top-[60px] z-10 -mx-4 mb-3 grid grid-cols-3 gap-2 bg-slate-50 px-4 pb-2">
        <Stat label={t(lang, 'clock')} value={formatClock(now)} />
        <Stat label={t(lang, 'queue')} value={pending.length} />
        <Stat label={t(lang, 'sla')} value={sla === null ? '–' : `${Math.round(sla * 100)}%`} />
      </div>

      {eventBanner && (
        <Card className="mb-3 border-violet-300 bg-violet-50">
          <div className="text-sm font-semibold text-violet-900">⚡ {t(lang, 'event')}: {lang === 'es' ? eventBanner.def.kindEs : eventBanner.def.kind}</div>
          <p className="mt-1 text-sm">{lang === 'es' ? eventBanner.def.es : eventBanner.def.text}</p>
          <Button variant="ghost" className="mt-1 !px-0" onClick={() => setEventBanner(null)}>
            OK
          </Button>
        </Card>
      )}

      <div className="space-y-2">
        {pending.map((x) => {
          const left = responseDeadline(x) - now;
          return (
            <Card key={x.def.id} onClick={() => setOpen(x.def.id)} className={left < 0 ? 'border-rose-300' : left < 15 ? 'border-amber-300' : ''}>
              <TicketText ticket={x} lang={lang} />
              <div className={`mt-1.5 text-xs font-medium ${left < 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                {left < 0 ? `${t(lang, 'overdue')} ${Math.round(-left)} min` : `${t(lang, 'respondIn')} ${Math.round(left)} min`}
              </div>
            </Card>
          );
        })}
        {pending.length === 0 && (
          <Card className="text-center text-sm text-slate-500">
            {t(lang, 'waiting')}
            {nextArrival && (
              <Button variant="secondary" className="mt-2 w-full" onClick={() => setNow(nextArrival.arrival)}>
                {t(lang, 'skipAhead')} ⏩
              </Button>
            )}
          </Card>
        )}
      </div>

      {handled.length > 0 && (
        <div className="mt-5">
          <div className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">Handled ({handled.length})</div>
          <div className="space-y-2">
            {handled.map((x) => (
              <Card key={x.def.id} className="!p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm">{lang === 'es' ? x.def.es : x.def.text}</span>
                  <Pill tone={scoreTone(scoreTriage(x.def.key, x.triage!).points)}>{scoreTriage(x.def.key, x.triage!).points}</Pill>
                </div>
                {lastDone === x.def.id && <Feedback ticket={x} lang={lang} />}
              </Card>
            ))}
          </div>
        </div>
      )}

      <div className="mt-5 flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={() => setPaused(!paused)}>
          {paused ? t(lang, 'resume') : t(lang, 'pause')}
        </Button>
        <Button variant="secondary" className="flex-1" onClick={finish}>
          {t(lang, 'endShift')}
        </Button>
      </div>

      {openTicket && (
        <TriagePanel
          key={openTicket.def.id}
          ticket={openTicket}
          lang={lang}
          onClose={() => setOpen(null)}
          onSubmit={(tr) => {
            setTickets((ts) => ts.map((x) => (x.def.id === openTicket.def.id ? { ...x, triage: tr, triagedAt: now } : x)));
            setLastDone(openTicket.def.id);
            setOpen(null);
          }}
        />
      )}
    </Page>
  );
}
