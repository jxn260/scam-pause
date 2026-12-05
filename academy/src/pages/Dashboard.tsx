import { Bar, Card, LinkCard, Page, Pill, Section, scoreTone } from '../components/ui';
import { useReadiness } from '../hooks';
import { useStore, link } from '../store';
import { competencies, plan } from '../content';
import { displayStreak, today } from '../lib/progress';
import { currentPlanDay } from '../lib/plan';
import { VERDICT_TEXT } from '../lib/jobsim';

function Ring({ value }: { value: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 120 120" className="h-32 w-32 shrink-0" role="img" aria-label={`Overall readiness ${value} of 100`}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="#e2e8f0" strokeWidth="12" />
      {value > 0 && <circle cx="60" cy="60" r={r} fill="none" stroke="#0d9488" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(value / 100) * c} ${c}`} transform="rotate(-90 60 60)" />}
      <text x="60" y="58" textAnchor="middle" className="fill-slate-900" fontSize="30" fontWeight="700">
        {value}
      </text>
      <text x="60" y="78" textAnchor="middle" className="fill-slate-500" fontSize="11">
        of 100
      </text>
    </svg>
  );
}

export default function Dashboard() {
  const { progress } = useStore();
  const r = useReadiness();
  const day = today();
  const streak = displayStreak(progress, day);
  const pd = currentPlanDay(progress.plan.startDate, day, plan.length);
  const planDay = pd ? plan.find((d) => d.day === pd) : undefined;
  const sorted = [...r.competencies].sort((a, b) => (competencies.find((c) => c.id === b.id)?.weight ?? 0) - (competencies.find((c) => c.id === a.id)?.weight ?? 0));

  return (
    <Page title="Charging Asset Manager Academy">
      <Card className="mb-4">
        <div className="flex items-center gap-4">
          <Ring value={r.overall} />
          <div className="min-w-0">
            <div className="text-sm text-slate-500">Interview readiness</div>
            <div className="mt-1 flex flex-wrap gap-1.5">
              <Pill tone="brand">⚡ {progress.xp} XP</Pill>
              <Pill tone={streak ? 'amber' : 'slate'}>🔥 {streak}-day streak</Pill>
            </div>
            <p className="mt-2 text-xs text-slate-500">Weighted average of your best results on every activity mapped to each competency. The job simulation counts most.</p>
          </div>
        </div>
      </Card>

      {progress.lastRoute && (
        <LinkCard href={progress.lastRoute.route} className="mb-4 border-2 border-brand-500 bg-brand-50">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium uppercase text-brand-700">Pick up where you left off</div>
              <div className="truncate font-semibold">{progress.lastRoute.label}</div>
              <div className="text-xs text-slate-500">Everything autosaves, so you can stop and start any time.</div>
            </div>
            <span className="shrink-0 text-2xl text-brand-700">›</span>
          </div>
        </LinkCard>
      )}

      {r.job && (
        <Section title="Can you do the job?">
          <LinkCard href="/job" className={r.job.verdict === 'ready' ? 'border-emerald-500 bg-emerald-50' : r.job.verdict === 'almost' ? 'border-amber-500 bg-amber-50' : r.job.verdict === 'not_yet' ? 'border-rose-500 bg-rose-50' : 'border-brand-500'}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold">💼 {VERDICT_TEXT[r.job.verdict].label}</div>
                <div className="mt-0.5 text-sm text-slate-600">
                  {r.job.completed === 0
                    ? `First week on the job: ${r.job.total} real tasks graded like a manager would. This is the truest test of readiness.`
                    : r.job.verdict === 'incomplete'
                      ? `${r.job.completed} of ${r.job.total} tasks done. Finish the week for your verdict.`
                      : r.job.gaps.length
                        ? `Below the bar: ${r.job.gaps.map((g) => competencies.find((c) => c.id === g)?.name ?? g).join(', ')}.`
                        : 'Every competency is at or above the hire bar.'}
                </div>
              </div>
              {r.job.completed > 0 && <div className="shrink-0 text-2xl font-bold tabular-nums">{r.job.overall}</div>}
            </div>
          </LinkCard>
        </Section>
      )}

      {r.next && (
        <Section title="What to study next">
          <LinkCard href={r.next.activity.route} className="border-brand-500 bg-brand-50">
            <div className="text-xs font-medium uppercase text-brand-700">{r.next.competency.name}</div>
            <div className="mt-0.5 font-semibold">{r.next.activity.label}</div>
            <div className="mt-1 text-sm text-slate-600">{r.next.reason}</div>
          </LinkCard>
        </Section>
      )}

      <Section title="Today's plan" right={<a href={link('/plan')} className="text-sm text-brand-700">Open plan ›</a>}>
        {planDay ? (
          <LinkCard href="/plan">
            <div className="text-sm text-slate-500">Day {planDay.day} of {plan.length}</div>
            <div className="font-semibold">{planDay.theme}</div>
            <div className="mt-1 text-sm text-slate-600">
              {planDay.tasks.length} tasks · {planDay.tasks.reduce((s, t) => s + t.minutes, 0)} min
            </div>
          </LinkCard>
        ) : (
          <LinkCard href="/plan">
            <div className="font-semibold">Start the 14-day plan</div>
            <div className="text-sm text-slate-600">20 to 30 minutes a day, with a full mock case every few days.</div>
          </LinkCard>
        )}
      </Section>

      <Section title="Readiness by competency">
        <div className="space-y-2">
          {sorted.map((c) => {
            const meta = competencies.find((x) => x.id === c.id)!;
            return (
              <Card key={c.id} className="!p-3">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-[15px] font-medium">{c.name}</div>
                    <div className="text-xs text-slate-500">
                      {meta.source} · {c.attempted}/{c.total} activities
                    </div>
                  </div>
                  <Pill tone={scoreTone(c.score)}>{c.score}</Pill>
                </div>
                <Bar value={c.score} color={c.score >= 80 ? 'bg-emerald-500' : c.score >= 60 ? 'bg-amber-500' : 'bg-brand-600'} />
              </Card>
            );
          })}
        </div>
      </Section>
    </Page>
  );
}
