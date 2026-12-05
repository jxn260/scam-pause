import { lazy, Suspense, type ComponentType } from 'react';
import { useEffect } from 'react';
import { StoreProvider, useRoute, useStore, link } from './store';
import Dashboard from './pages/Dashboard';
import { LearnPage, ModulePage } from './pages/Learn';
import LessonPage from './pages/Lesson';
import PracticePage from './pages/Practice';
import MorePage from './pages/More';
import { findLesson, jobsim } from './content';

const TicketSim = lazy(() => import('./sims/tickets/TicketSim'));
const SiteVisitSim = lazy(() => import('./sims/sitevisit/SiteVisitSim'));
const RfpLab = lazy(() => import('./sims/rfp/RfpLab'));
const BudgetGame = lazy(() => import('./sims/budget/BudgetGame'));
const PortfolioSim = lazy(() => import('./sims/portfolio/PortfolioSim'));
const CaseStudio = lazy(() => import('./sims/case/CaseStudio'));
const CaseList = lazy(() => import('./sims/case/CaseList'));
const InterviewHome = lazy(() => import('./pages/interview/InterviewHome'));
const QuestionBank = lazy(() => import('./pages/interview/QuestionBank'));
const StoryBuilder = lazy(() => import('./pages/interview/StoryBuilder'));
const VoicePractice = lazy(() => import('./pages/interview/VoicePractice'));
const Flashcards = lazy(() => import('./pages/Flashcards'));
const StudyPlan = lazy(() => import('./pages/StudyPlan'));
const Spanish = lazy(() => import('./pages/Spanish'));
const Settings = lazy(() => import('./pages/Settings'));
const JobHome = lazy(() => import('./pages/job/JobHome'));
const JobTask = lazy(() => import('./pages/job/JobTask'));
const Coverage = lazy(() => import('./pages/Coverage'));

type Match = { C: ComponentType<{ param?: string }>; param?: string };

function match(route: string): Match {
  const [, a, b] = route.split('/');
  switch (a) {
    case '':
    case undefined:
      return { C: Dashboard };
    case 'learn':
      return { C: LearnPage };
    case 'module':
      return { C: ModulePage, param: b };
    case 'lesson':
      return { C: LessonPage, param: b };
    case 'practice':
      return { C: PracticePage };
    case 'sim':
      return (
        {
          tickets: { C: TicketSim },
          sitevisit: { C: SiteVisitSim },
          rfp: { C: RfpLab },
          budget: { C: BudgetGame },
          portfolio: { C: PortfolioSim },
        } as Record<string, Match>
      )[b] ?? { C: PracticePage };
    case 'job':
      return b ? { C: JobTask, param: b } : { C: JobHome };
    case 'coverage':
      return { C: Coverage };
    case 'case':
      return b ? { C: CaseStudio, param: b } : { C: CaseList };
    case 'interview':
      return b === 'questions' ? { C: QuestionBank } : b === 'stories' ? { C: StoryBuilder } : b === 'voice' ? { C: VoicePractice } : { C: InterviewHome };
    case 'flashcards':
      return { C: Flashcards };
    case 'plan':
      return { C: StudyPlan };
    case 'spanish':
      return { C: Spanish };
    case 'data':
    case 'settings':
      return { C: Settings };
    case 'more':
      return { C: MorePage };
    default:
      return { C: Dashboard };
  }
}

const TABS = [
  { href: '/', label: 'Home', icon: '◎', match: (r: string) => r === '/' },
  { href: '/learn', label: 'Learn', icon: '📘', match: (r: string) => /^\/(learn|module|lesson)/.test(r) },
  { href: '/practice', label: 'Practice', icon: '🎮', match: (r: string) => /^\/(practice|sim|case|job)/.test(r) },
  { href: '/interview', label: 'Interview', icon: '🎤', match: (r: string) => r.startsWith('/interview') },
  { href: '/more', label: 'More', icon: '☰', match: (r: string) => /^\/(more|flashcards|plan|spanish|settings|data|coverage|writing)/.test(r) },
];

// Screens worth resuming, with a label for the "pick up where you left off" card
function resumeLabel(route: string): string | null {
  const [, a, b] = route.split('/');
  if (a === 'job' && b) {
    const t = jobsim?.tasks.find((x) => x.id === b);
    return t ? `First week, Day ${t.day}: ${t.title}` : null;
  }
  if (a === 'lesson' && b) return findLesson(b)?.title ?? null;
  if (a === 'sim' && b) return { tickets: 'Ticket Queue', sitevisit: 'Site Visit', rfp: 'RFP & Vendor Lab', budget: 'Budget & Invoice Audit', portfolio: 'Host Portfolio' }[b] ?? null;
  if (a === 'case' && b) return `Case study: ${b.charAt(0).toUpperCase() + b.slice(1)}`;
  if (a === 'interview' && b) return b === 'questions' ? 'Interview question bank' : b === 'stories' ? 'STAR stories' : null;
  if (a === 'flashcards') return 'Flashcards';
  if (a === 'spanish') return 'Spanish practice';
  return null;
}

function Shell() {
  const route = useRoute();
  const { sync, update } = useStore();
  const { C, param } = match(route);
  const ready = sync !== 'connecting' || route === '/';
  useEffect(() => {
    const label = resumeLabel(route);
    if (label && ready) update((p) => (p.lastRoute?.route === route ? p : { ...p, lastRoute: { route, label, at: new Date().toISOString() } }));
  }, [route, ready, update]);
  return (
    <div className="min-h-dvh bg-slate-50 lg:pl-56">
      <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading…</div>}>
        {ready ? <C key={route} param={param} /> : <div className="p-8 text-center text-slate-400">Loading your progress…</div>}
      </Suspense>
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur lg:inset-y-0 lg:right-auto lg:w-56 lg:border-r lg:border-t-0">
        <div className="hidden px-5 pb-4 pt-6 lg:block">
          <div className="text-sm font-bold leading-tight">Charging Asset Manager Academy</div>
          <div className="mt-0.5 text-xs text-slate-500">Interview and job readiness</div>
        </div>
        <div className="mx-auto flex max-w-xl lg:mx-0 lg:max-w-none lg:flex-col lg:gap-1 lg:px-3">
          {TABS.map((t) => {
            const active = t.match(route);
            return (
              <a key={t.href} href={link(t.href)} className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] lg:min-h-11 lg:flex-none lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3 lg:text-[15px] ${active ? 'font-semibold text-brand-700 lg:bg-brand-50' : 'text-slate-500 lg:hover:bg-slate-100'}`}>
                <span className="text-lg leading-none">{t.icon}</span>
                {t.label}
              </a>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
