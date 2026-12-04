import type { CompetencyId, Flashcard, InterviewQuestion, StarStory } from '../types';
import type { Activity } from './readiness';
import type { Progress } from './progress';
import { mastery } from './flashcards';

interface LessonLike {
  id: string;
  title: string;
  competencies: CompetencyId[];
}
interface SimLike {
  id: string;
  title: string;
  route: string;
  competencies: CompetencyId[];
}

/** Which competencies have at least one STAR story mapped to them. */
export function storyCoverage(stories: StarStory[], all: CompetencyId[]): { covered: CompetencyId[]; missing: CompetencyId[] } {
  const covered = all.filter((c) => stories.some((s) => s.competencies.includes(c) && s.action.trim().length > 0));
  return { covered, missing: all.filter((c) => !covered.includes(c)) };
}

/** Turn content + progress into scored activities for the readiness model. */
export function buildActivities(
  p: Progress,
  lessons: LessonLike[],
  sims: SimLike[],
  cards: Flashcard[],
  questions: InterviewQuestion[],
  stories: StarStory[],
  competencyIds: CompetencyId[],
): Activity[] {
  const acts: Activity[] = [];
  for (const l of lessons) {
    const r = p.lessons[l.id];
    acts.push({ id: `lesson:${l.id}`, kind: 'lesson', label: l.title, route: `/lesson/${l.id}`, competencies: l.competencies, weight: 1, score: r ? r.checkScore : null });
  }
  for (const s of sims) {
    const r = p.sims[s.id];
    acts.push({ id: `sim:${s.id}`, kind: s.id === 'case' ? 'case' : 'sim', label: s.title, route: s.route, competencies: s.competencies, weight: 2.5, score: r ? r.best : null });
  }
  const sp = p.sims['spanish'];
  acts.push({ id: 'spanish:roleplays', kind: 'spanish', label: 'Spanish role-plays', route: '/spanish', competencies: ['spanish', 'stakeholderComms'], weight: 2, score: sp ? sp.best : null });
  // Flashcards per competency
  for (const c of competencyIds) {
    const ids = cards.filter((f) => f.competency === c).map((f) => f.id);
    if (!ids.length) continue;
    const seen = ids.some((id) => p.cards[id]);
    acts.push({ id: `cards:${c}`, kind: 'flashcards', label: 'Flashcards', route: '/flashcards', competencies: [c], weight: 0.5, score: seen ? Math.round(mastery(ids, p.cards) * 100) : null });
  }
  // Question practice: per competency, mean self-rating x coverage
  for (const c of competencyIds) {
    const qs = questions.filter((q) => q.competencies.includes(c));
    if (!qs.length) continue;
    const rated = qs.filter((q) => p.questions[q.id]);
    const score = rated.length ? Math.round((rated.reduce((s, q) => s + p.questions[q.id].rating, 0) / rated.length / 5) * (rated.length / qs.length) * 100) : null;
    acts.push({ id: `questions:${c}`, kind: 'questions', label: 'Interview question drills', route: '/interview/questions', competencies: [c, 'interview'], weight: 1, score });
  }
  // STAR stories: each competency with a story counts toward interview readiness
  const { covered } = storyCoverage(stories, competencyIds.filter((c) => c !== 'interview'));
  const storyScore = Math.round((covered.length / Math.max(1, competencyIds.length - 1)) * 100);
  acts.push({ id: 'stories', kind: 'stories', label: 'STAR story bank', route: '/interview/stories', competencies: ['interview'], weight: 1.5, score: p.stories ? storyScore : null });
  return acts;
}

/** The job simulation: each competency it tests becomes a heavy activity (the closest thing to doing the real job). */
export function jobActivities(byCompetency: { id: CompetencyId; score: number; done: number }[]): Activity[] {
  return byCompetency.map((c) => ({ id: `job:${c.id}`, kind: 'sim' as const, label: 'First week on the job', route: '/job', competencies: [c.id], weight: 4, score: c.done ? c.score : null }));
}
