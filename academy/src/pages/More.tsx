import { LinkCard, Page } from '../components/ui';

const LINKS = [
  { href: '/job', icon: '💼', title: 'First week on the job', sub: 'The graded job simulation and your Ready / Not yet verdict' },
  { href: '/coverage', icon: '🗺️', title: 'What the job needs', sub: 'Every responsibility mapped to lessons, simulators and graded tasks' },
  { href: '/plan', icon: '🗓️', title: '14-day study plan', sub: '20 to 30 minutes a day, with mock cases on days 5, 10 and 14' },
  { href: '/flashcards', icon: '🃏', title: 'Flashcards', sub: 'Spaced repetition for terms, metrics and formulas' },
  { href: '/spanish', icon: '🇲🇽', title: 'Spanish track', sub: 'Glossary, phrases and role-plays' },
  { href: '/case', icon: '🎤', title: 'Case Study Studio', sub: 'Austin, Houston and generated cases' },
  { href: '/data', icon: '⚙️', title: 'Settings & data', sub: 'Export or import progress, language, reset' },
];

export default function MorePage() {
  return (
    <Page title="More">
      <div className="space-y-2">
        {LINKS.map((l) => (
          <LinkCard key={l.href} href={l.href}>
            <div className="flex items-center gap-3">
              <span className="text-2xl">{l.icon}</span>
              <div>
                <div className="font-medium">{l.title}</div>
                <div className="text-sm text-slate-500">{l.sub}</div>
              </div>
            </div>
          </LinkCard>
        ))}
      </div>
      <p className="mt-6 text-xs leading-relaxed text-slate-500">
        All scenarios, sites, vendors, hosts and datasets in this app are fictional practice data. Nothing here describes any company's internal tools, policies, org charts or numbers. Facts marked "verify" still need checking against a primary source. See SOURCES.md in the repository.
      </p>
    </Page>
  );
}
