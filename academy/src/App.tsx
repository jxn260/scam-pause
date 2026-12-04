import { lazy, Suspense, type ComponentType } from 'react';
import { StoreProvider, useRoute } from './store';
import Dashboard from './pages/Dashboard';
import { LearnPage, ModulePage } from './pages/Learn';
import LessonPage from './pages/Lesson';
import PracticePage from './pages/Practice';
import MorePage from './pages/More';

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
  { href: '/practice', label: 'Practice', icon: '🎮', match: (r: string) => /^\/(practice|sim|case)/.test(r) },
  { href: '/interview', label: 'Interview', icon: '🎤', match: (r: string) => r.startsWith('/interview') },
  { href: '/more', label: 'More', icon: '☰', match: (r: string) => /^\/(more|flashcards|plan|spanish|settings)/.test(r) },
];

function Shell() {
  const route = useRoute();
  const { C, param } = match(route);
  return (
    <div className="min-h-dvh bg-slate-50">
      <Suspense fallback={<div className="p-8 text-center text-slate-400">Loading…</div>}>
        <C key={route} param={param} />
      </Suspense>
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-xl">
          {TABS.map((t) => {
            const active = t.match(route);
            return (
              <a key={t.href} href={`#${t.href}`} className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${active ? 'font-semibold text-brand-700' : 'text-slate-500'}`}>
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
