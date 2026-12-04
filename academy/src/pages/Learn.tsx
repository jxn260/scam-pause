import { Bar, Card, LinkCard, Page, Pill, Section } from '../components/ui';
import { modules, competencyName } from '../content';
import { useStore } from '../store';

export function LearnPage() {
  const { progress } = useStore();
  return (
    <Page title="Learn">
      <p className="mb-4 text-sm text-slate-600">Six modules. Each lesson takes 5 to 10 minutes and ends with a quick check and an interview note.</p>
      <div className="space-y-3">
        {modules.map((m) => {
          const done = m.lessons.filter((l) => progress.lessons[l.id]).length;
          return (
            <LinkCard key={m.id} href={`/module/${m.id}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-medium uppercase text-slate-500">Module {m.number}</div>
                  <div className="font-semibold">{m.title}</div>
                </div>
                {m.id === 'm2' && <Pill tone="violet">Weighted</Pill>}
              </div>
              <p className="mt-1 text-sm text-slate-600">{m.description}</p>
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                <Bar value={(done / Math.max(1, m.lessons.length)) * 100} />
                <span className="shrink-0">
                  {done}/{m.lessons.length}
                </span>
              </div>
            </LinkCard>
          );
        })}
        <LinkCard href="/interview">
          <div className="text-xs font-medium uppercase text-slate-500">Module 6</div>
          <div className="font-semibold">Interview prep</div>
          <p className="mt-1 text-sm text-slate-600">STAR story builder, a 40+ question bank with timer and model answers, and voice practice.</p>
        </LinkCard>
        <LinkCard href="/spanish">
          <div className="text-xs font-medium uppercase text-slate-500">Track</div>
          <div className="font-semibold">Spanish for the field</div>
          <p className="mt-1 text-sm text-slate-600">Glossary, phrases and role-plays with vendor crews and hosts.</p>
        </LinkCard>
      </div>
    </Page>
  );
}

export function ModulePage({ param }: { param?: string }) {
  const { progress } = useStore();
  const m = modules.find((x) => x.id === param);
  if (!m) return <Page title="Not found" back="/learn">Module not found.</Page>;
  return (
    <Page title={`Module ${m.number}`} back="/learn">
      <h2 className="text-xl font-semibold">{m.title}</h2>
      <p className="mb-4 mt-1 text-sm text-slate-600">{m.description}</p>
      <Section title="Lessons">
        <div className="space-y-2">
          {m.lessons.map((l, i) => {
            const r = progress.lessons[l.id];
            return (
              <LinkCard key={l.id} href={`/lesson/${l.id}`}>
                <div className="flex items-start gap-3">
                  <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${r ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{r ? '✓' : i + 1}</div>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{l.title}</div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {l.minutes} min · {l.competencies.map(competencyName).join(', ')}
                    </div>
                    {r && <div className="mt-1 text-xs text-emerald-700">Check score: {r.checkScore}</div>}
                  </div>
                </div>
              </LinkCard>
            );
          })}
        </div>
      </Section>
      {!m.lessons.length && <Card>Lessons coming soon.</Card>}
    </Page>
  );
}
