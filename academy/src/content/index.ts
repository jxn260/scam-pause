// Central content loader. Content lives in JSON next to this file; code only reads it.
import type { Competency, CompetencyId, Flashcard, InterviewQuestion, JobSim, Module, PlanDay, StarStory, GlossaryTerm, Phrase, Roleplay } from '../types';
import competenciesJson from './competencies.json';

const moduleFiles = import.meta.glob<Module>('./modules/*.json', { eager: true, import: 'default' });
const optional = import.meta.glob('./{flashcards,questions,stories,plan,spanish,jobsim}.json', { eager: true, import: 'default' });
// Extra decks and question sets added alongside later modules (extra/flashcards-m6.json, extra/questions-m6.json, ...)
const extraCards = import.meta.glob<Flashcard[]>('./extra/flashcards-*.json', { eager: true, import: 'default' });
const extraQuestions = import.meta.glob<InterviewQuestion[]>('./extra/questions-*.json', { eager: true, import: 'default' });
const flat = <T,>(files: Record<string, T[]>) => Object.keys(files).sort().flatMap((k) => files[k]);

export const competencies = competenciesJson as Competency[];
export const competencyName = (id: CompetencyId) => competencies.find((c) => c.id === id)?.name ?? id;

export const modules: Module[] = Object.values(moduleFiles).sort((a, b) => a.number - b.number);
export const allLessons = modules.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleId: m.id, moduleTitle: m.title })));
export const findLesson = (id: string) => allLessons.find((l) => l.id === id);

export const flashcards = [...((optional['./flashcards.json'] ?? []) as Flashcard[]), ...flat(extraCards)];
export const questions = [...((optional['./questions.json'] ?? []) as InterviewQuestion[]), ...flat(extraQuestions)];
export const jobsim = (optional['./jobsim.json'] ?? null) as JobSim | null;
export const defaultStories = (optional['./stories.json'] ?? []) as StarStory[];
export const plan = (optional['./plan.json'] ?? []) as PlanDay[];
export const spanish = (optional['./spanish.json'] ?? { glossary: [], phrases: [], roleplays: [] }) as {
  glossary: GlossaryTerm[];
  phrases: Phrase[];
  roleplays: Roleplay[];
};

export interface SimInfo {
  id: string;
  title: string;
  blurb: string;
  route: string;
  competencies: CompetencyId[];
  icon: string;
}

export const sims: SimInfo[] = [
  { id: 'tickets', title: 'Ticket Queue: a day in the submarket', blurb: 'Triage live tickets from customers, hosts and social. Beat the SLA clock.', route: '/sim/tickets', competencies: ['siteIssues', 'customerExperience', 'stakeholderComms'], icon: '🎫' },
  { id: 'sitevisit', title: 'Site Visit Simulator', blurb: 'Walk a site, find planted issues, document them and plan follow-ups.', route: '/sim/sitevisit', competencies: ['propertyMgmt', 'siteIssues', 'customerExperience'], icon: '🔦' },
  { id: 'rfp', title: 'RFP & Vendor Selection Lab', blurb: 'Write a scope, score three bids, pick and defend. Then handle a renewal.', route: '/sim/rfp', competencies: ['vendorMgmt', 'propertyMgmt', 'financials'], icon: '📑' },
  { id: 'budget', title: 'Budget & Invoice Audit', blurb: 'Run a quarter: approve POs, catch invoice errors, land on budget.', route: '/sim/budget', competencies: ['financials', 'vendorMgmt'], icon: '🧾' },
  { id: 'portfolio', title: 'Host Portfolio Manager', blurb: 'Own 10 host sites for 12 months. Keep hosts, drivers and budget happy.', route: '/sim/portfolio', competencies: ['hostRelations', 'propertyMgmt', 'financials', 'dataAnalysis'], icon: '🏢' },
  { id: 'case', title: 'Case Study Studio', blurb: 'Built-in Austin and Houston cases plus a generator. Timed prep, slides, rubric.', route: '/case', competencies: ['interview', 'dataAnalysis', 'financials', 'siteIssues', 'hostRelations'], icon: '🎤' },
];
