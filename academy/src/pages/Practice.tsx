import { LinkCard, Page, Pill, scoreTone } from '../components/ui';
import { sims, competencyName } from '../content';
import { useStore } from '../store';

export default function PracticePage() {
  const { progress } = useStore();
  return (
    <Page title="Simulators">
      <p className="mb-4 text-sm text-slate-600">The core of the academy: do the job on fictional practice data. Your best score per simulator feeds the readiness dashboard.</p>
      <div className="space-y-3">
        {sims.map((s) => {
          const r = progress.sims[s.id];
          return (
            <LinkCard key={s.id} href={s.route}>
              <div className="flex items-start gap-3">
                <div className="text-3xl leading-none">{s.icon}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold">{s.title}</div>
                    {r && <Pill tone={scoreTone(r.best)}>Best {r.best}</Pill>}
                  </div>
                  <p className="mt-0.5 text-sm text-slate-600">{s.blurb}</p>
                  <div className="mt-1.5 text-xs text-slate-500">{s.competencies.map(competencyName).join(' · ')}</div>
                </div>
              </div>
            </LinkCard>
          );
        })}
      </div>
    </Page>
  );
}
