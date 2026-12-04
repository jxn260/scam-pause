import { Card, LinkCard, Page, Pill, Section, scoreTone } from '../../components/ui';
import { navigate, useStore } from '../../store';
import austin from '../../content/cases/austin.json';
import houston from '../../content/cases/houston.json';

export default function CaseList() {
  const { progress } = useStore();
  const best = (id: string) => {
    const subs = progress.cases.filter((c) => c.caseId === id);
    return subs.length ? Math.max(...subs.map((s) => s.total)) : null;
  };
  const builtIn = [austin, houston];
  return (
    <Page title="Case Study Studio" back="/practice">
      <p className="mb-4 text-sm text-slate-600">
        Practice the case presentation end to end: read the data, prep with a timer and scratchpad, enter your key numbers, build an 8-slide outline where every title states its point, present against a clock, then score yourself on a 20-point rubric and compare with the model answer, which is computed from the data.
      </p>
      <Section title="Built-in cases">
        <div className="space-y-2">
          {builtIn.map((c) => {
            const b = best(c.id);
            return (
              <LinkCard key={c.id} href={`/case/${c.id}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold">{c.title}</div>
                  {b !== null && <Pill tone={scoreTone((b / 20) * 100)}>{b}/20</Pill>}
                </div>
                <p className="mt-1 line-clamp-3 text-sm text-slate-600">{c.prompt}</p>
              </LinkCard>
            );
          })}
        </div>
      </Section>
      <Section title="Generate a new case">
        <div className="grid grid-cols-2 gap-2">
          <Card onClick={() => navigate(`/case/gen-issues-${Math.floor(Math.random() * 1e6)}`)}>
            <div className="text-2xl">🎲</div>
            <div className="font-medium">Non-charging issues</div>
            <div className="text-xs text-slate-500">Random market, tickets, root causes</div>
          </Card>
          <Card onClick={() => navigate(`/case/gen-renewals-${Math.floor(Math.random() * 1e6)}`)}>
            <div className="text-2xl">🎲</div>
            <div className="font-medium">Host renewals</div>
            <div className="text-xs text-slate-500">Random hosts, budget, options</div>
          </Card>
        </div>
      </Section>
      {progress.cases.length > 0 && (
        <Section title="Your submissions">
          <div className="space-y-1.5">
            {[...progress.cases].reverse().slice(0, 10).map((s, i) => (
              <LinkCard key={i} href={`/case/${s.caseId}`} className="!p-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="truncate">{s.caseId}</span>
                  <span className="flex gap-1.5">
                    <Pill>math {s.mathScore}</Pill>
                    <Pill tone={scoreTone((s.total / 20) * 100)}>{s.total}/20</Pill>
                  </span>
                </div>
              </LinkCard>
            ))}
          </div>
        </Section>
      )}
    </Page>
  );
}
