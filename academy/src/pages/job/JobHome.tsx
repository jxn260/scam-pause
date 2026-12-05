import { Bar, Card, ConfirmButton, Fictional, LinkCard, Markdown, Page, Pill, Section, scoreTone } from '../../components/ui';
import { allLessons, competencyName, jobsim } from '../../content';
import { scorecard, VERDICT_TEXT } from '../../lib/jobsim';
import { useStore, link } from '../../store';
import { clearSession } from '../../lib/progress';
import { CHANNEL_ICON } from './JobTask';

const VERDICT_STYLE = {
  ready: 'border-emerald-500 bg-emerald-50',
  almost: 'border-amber-500 bg-amber-50',
  not_yet: 'border-rose-500 bg-rose-50',
  incomplete: 'border-slate-300 bg-white',
};

export default function JobHome() {
  const { progress, update } = useStore();
  const sim = jobsim;
  if (!sim) return <Page title="First week on the job" back="/practice"><Card>The job simulation content hasn't loaded.</Card></Page>;
  const answers = progress.job ?? {};
  const sc = scorecard(sim.tasks, answers);
  const firstOpen = sim.tasks.find((t) => !answers[t.id]);
  const v = VERDICT_TEXT[sc.verdict];

  return (
    <Page title="First week on the job" back="/practice">
      <Fictional text={sim.disclaimer} />
      <Card className="mb-4">
        <p className="text-[15px]">
          You're the new <b>{sim.role}</b> for <b>{sim.market}</b>. Work through five days of real-shaped work: emails, tickets, calls, invoices and reports. Each task is graded the way a manager would judge it, including how long you take. Written work is graded by Claude against a rubric when you're in the Claude app, and by a built-in rubric otherwise.
        </p>
        {firstOpen && (
          <a href={link(`/job/${firstOpen.id}`)} className="mt-3 flex min-h-11 items-center justify-center rounded-xl bg-brand-600 px-4 font-medium text-white">
            {sc.completed ? `Continue: Day ${firstOpen.day}, ${firstOpen.title}` : 'Start Day 1'}
          </a>
        )}
      </Card>

      <Section title="Your verdict">
        <Card className={`border-2 ${VERDICT_STYLE[sc.verdict]}`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-lg font-bold">{v.label}</div>
              <p className="mt-1 text-sm text-slate-700">{v.detail}</p>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-3xl font-bold tabular-nums">{sc.overall}</div>
              <div className="text-xs text-slate-500">{sc.completed}/{sc.total} tasks</div>
            </div>
          </div>
          <p className="mt-2 text-xs text-slate-500">Bar to be "ready": 80+ overall and every competency at its hire bar (75, or 70 for Spanish).</p>
        </Card>
      </Section>

      <Section title="Competencies vs the hire bar">
        <div className="space-y-2">
          {sc.byCompetency.map((c) => {
            const lessons = allLessons.filter((l) => l.competencies.includes(c.id)).slice(0, 3);
            const below = c.done > 0 && c.score < c.bar;
            return (
              <Card key={c.id} className="!p-3">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-[15px] font-medium">{competencyName(c.id)}</span>
                  <Pill tone={c.score >= c.bar ? 'emerald' : c.done ? 'rose' : 'slate'}>{c.score} / bar {c.bar}</Pill>
                </div>
                <div className="relative">
                  <Bar value={c.score} color={c.score >= c.bar ? 'bg-emerald-500' : 'bg-rose-500'} />
                  <div className="absolute top-[-2px] h-3 w-0.5 bg-slate-800" style={{ left: `${c.bar}%` }} aria-hidden />
                </div>
                <div className="mt-1 text-xs text-slate-500">{c.done}/{c.tasks} tasks done</div>
                {below && lessons.length > 0 && (
                  <div className="mt-1.5 text-xs">
                    Study:{' '}
                    {lessons.map((l, i) => (
                      <span key={l.id}>
                        {i > 0 && ' · '}
                        <a className="text-brand-700 underline" href={link(`/lesson/${l.id}`)}>{l.title}</a>
                      </span>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </Section>

      {sim.days.map((d) => {
        const ts = sim.tasks.filter((t) => t.day === d.day);
        const ds = sc.byDay.find((x) => x.day === d.day);
        return (
          <Section key={d.day} title={`Day ${d.day}: ${d.title}`} right={ds && ds.done > 0 ? <Pill tone={scoreTone(ds.score)}>{ds.score}</Pill> : undefined}>
            <div className="mb-2 text-sm text-slate-600"><Markdown text={d.intro} /></div>
            <div className="space-y-1.5">
              {ts.map((t) => {
                const a = answers[t.id];
                return (
                  <LinkCard key={t.id} href={`/job/${t.id}`} className="!p-3">
                    <div className="flex items-center gap-3">
                      <span className="text-xl">{CHANNEL_ICON[t.channel]}</span>
                      <div className="min-w-0 flex-1">
                        <div className={`truncate text-[15px] ${a ? 'text-slate-500' : 'font-medium'}`}>{t.title}</div>
                        <div className="truncate text-xs text-slate-500">
                          {t.from ?? t.channel}
                          {t.targetMinutes ? ` · ${t.targetMinutes} min` : ''}
                        </div>
                      </div>
                      {a ? <Pill tone={scoreTone(a.score)}>{a.score}</Pill> : <span className="text-slate-300">›</span>}
                    </div>
                  </LinkCard>
                );
              })}
            </div>
          </Section>
        );
      })}

      {sc.completed > 0 && (
        <ConfirmButton className="w-full" confirmText="Tap again to clear the whole week" onConfirm={() => update((p) => clearSession({ ...p, job: {} }, 'job:'))}>
          Retake the whole week
        </ConfirmButton>
      )}
    </Page>
  );
}
