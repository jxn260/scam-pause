import { LinkCard, Page, Pill, Section } from '../../components/ui';
import { competencies, questions } from '../../content';
import { useStories } from '../../hooks';
import { storyCoverage } from '../../lib/activities';
import { useStore } from '../../store';

export default function InterviewHome() {
  const { progress } = useStore();
  const stories = useStories();
  const cov = storyCoverage(stories, competencies.map((c) => c.id).filter((c) => c !== 'interview'));
  const rated = questions.filter((q) => progress.questions[q.id]).length;
  return (
    <Page title="Interview prep">
      <div className="space-y-2">
        <LinkCard href="/interview/stories">
          <div className="flex items-start justify-between gap-2">
            <div className="font-semibold">⭐ STAR story builder</div>
            <Pill tone={cov.missing.length ? 'amber' : 'emerald'}>{cov.covered.length}/{cov.covered.length + cov.missing.length} competencies</Pill>
          </div>
          <p className="mt-1 text-sm text-slate-600">{stories.length} drafts from your background. Edit them, map them to the job, and close the gaps.</p>
        </LinkCard>
        <LinkCard href="/interview/questions">
          <div className="flex items-start justify-between gap-2">
            <div className="font-semibold">🎯 Question bank</div>
            <Pill>{rated}/{questions.length} practiced</Pill>
          </div>
          <p className="mt-1 text-sm text-slate-600">Behavioral, situational, technical and property-management questions, with a timer, a strong answer to reveal, and self-rating.</p>
        </LinkCard>
        <LinkCard href="/interview/voice">
          <div className="font-semibold">🎙️ Voice practice</div>
          <p className="mt-1 text-sm text-slate-600">Record an answer in the browser and play it back. Nothing is uploaded.</p>
        </LinkCard>
        <LinkCard href="/case">
          <div className="font-semibold">🎤 Case Study Studio</div>
          <p className="mt-1 text-sm text-slate-600">Timed prep, an 8-slide outline, a presenting timer and a 20-point rubric.</p>
        </LinkCard>
      </div>
      {cov.missing.length > 0 && (
        <Section title="Competencies with no STAR story yet">
          <div className="flex flex-wrap gap-1.5">
            {cov.missing.map((c) => <Pill key={c} tone="amber">{competencies.find((x) => x.id === c)?.name}</Pill>)}
          </div>
        </Section>
      )}
      <Section title="Insider focus">
        <p className="text-sm text-slate-600">The hiring team reportedly cares most about <strong>property management</strong>, <strong>owning sites and amenities</strong>, <strong>site visits</strong> and <strong>keeping hosts in the portfolio over the long term</strong>. Make sure at least two stories land squarely on those, and practice the "property" questions first.</p>
      </Section>
    </Page>
  );
}
