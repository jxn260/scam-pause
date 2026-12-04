import { Card, Page, Pill, scoreTone } from '../components/ui';
import { allLessons, competencyName, jobsim, sims } from '../content';
import coverage from '../content/coverage.json';
import { useStore, link } from '../store';
import type { CompetencyId } from '../types';

interface Item {
  area: string;
  text: string;
  source: string;
  competencies: CompetencyId[];
  lessons: string[];
  sims: string[];
}

export default function Coverage() {
  const { progress } = useStore();
  const items = coverage.items as Item[];
  const areas = [...new Set(items.map((i) => i.area))];
  return (
    <Page title="What the job needs" back="/more">
      <p className="mb-4 text-sm text-slate-600">{coverage.note} A ✓ means you've done it.</p>
      {areas.map((a) => (
        <section key={a} className="mb-5">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">{a}</h2>
          <div className="space-y-2">
            {items.filter((i) => i.area === a).map((i) => {
              const tasks = (jobsim?.tasks ?? []).filter((t) => t.competencies.some((c) => i.competencies.includes(c)));
              const tasksDone = tasks.filter((t) => progress.job?.[t.id]);
              const jobScore = tasksDone.length ? Math.round(tasksDone.reduce((s, t) => s + (progress.job![t.id].score), 0) / tasksDone.length) : null;
              return (
                <Card key={i.text} className="!p-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[15px] font-medium">{i.text}</p>
                    <Pill tone={i.source === 'insider' ? 'violet' : 'slate'}>{i.source === 'insider' ? 'insider' : 'posting'}</Pill>
                  </div>
                  <div className="mt-1 text-xs text-slate-500">{i.competencies.map(competencyName).join(' · ')}</div>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-sm">
                    {i.lessons.map((id) => {
                      const l = allLessons.find((x) => x.id === id);
                      if (!l) return null;
                      return (
                        <a key={id} href={link(`/lesson/${id}`)} className="rounded-lg bg-slate-100 px-2 py-1">
                          {progress.lessons[id] ? '✓ ' : '📘 '}{l.title}
                        </a>
                      );
                    })}
                    {i.sims.map((id) => {
                      const s = sims.find((x) => x.id === id);
                      if (!s) return null;
                      return (
                        <a key={id} href={link(s.route)} className="rounded-lg bg-brand-50 px-2 py-1 text-brand-900">
                          {progress.sims[id] ? '✓ ' : `${s.icon} `}{s.title.split(':')[0]}
                        </a>
                      );
                    })}
                    {tasks.length > 0 && (
                      <a href={link('/job')} className="rounded-lg bg-amber-50 px-2 py-1 text-amber-900">
                        💼 {tasksDone.length}/{tasks.length} job tasks{jobScore !== null && <> · <b className={scoreTone(jobScore) === 'emerald' ? 'text-emerald-700' : scoreTone(jobScore) === 'amber' ? 'text-amber-700' : 'text-rose-700'}>{jobScore}</b></>}
                      </a>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      ))}
    </Page>
  );
}
