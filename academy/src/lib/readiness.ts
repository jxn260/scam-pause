import type { Competency, CompetencyId } from '../types';

export interface Activity {
  id: string;
  kind: 'lesson' | 'sim' | 'flashcards' | 'questions' | 'stories' | 'case' | 'spanish';
  label: string;
  route: string;
  competencies: CompetencyId[];
  /** Importance of this activity inside a competency. */
  weight: number;
  /** 0..100, or null if never attempted. */
  score: number | null;
}

export interface CompetencyScore {
  id: CompetencyId;
  name: string;
  score: number; // 0..100
  attempted: number;
  total: number;
}

export interface Readiness {
  competencies: CompetencyScore[];
  overall: number;
  next: { activity: Activity; competency: CompetencyScore; reason: string } | null;
}

/**
 * A competency's score is the weighted mean of its activities' scores (unattempted = 0),
 * so it only reaches 100 when every mapped activity is done well.
 * The overall score weights competencies by their importance to the role.
 */
export function computeReadiness(competencies: Competency[], activities: Activity[]): Readiness {
  const scores: CompetencyScore[] = competencies.map((c) => {
    const acts = activities.filter((a) => a.competencies.includes(c.id));
    const wsum = acts.reduce((s, a) => s + a.weight, 0);
    const score = wsum ? acts.reduce((s, a) => s + a.weight * (a.score ?? 0), 0) / wsum : 0;
    return { id: c.id, name: c.name, score: Math.round(score), attempted: acts.filter((a) => a.score !== null).length, total: acts.length };
  });
  const wTotal = competencies.reduce((s, c) => s + c.weight, 0);
  const overall = wTotal ? Math.round(competencies.reduce((s, c, i) => s + c.weight * scores[i].score, 0) / wTotal) : 0;
  return { competencies: scores, overall, next: suggestNext(competencies, scores, activities) };
}

/** Pick the competency with the biggest weighted gap, then its highest-impact activity not yet done (or weakest done). */
export function suggestNext(competencies: Competency[], scores: CompetencyScore[], activities: Activity[]): Readiness['next'] {
  const ranked = scores
    .map((s) => ({ s, gap: (100 - s.score) * (competencies.find((c) => c.id === s.id)?.weight ?? 1) }))
    .filter((x) => x.gap > 0)
    .sort((a, b) => b.gap - a.gap);
  for (const { s } of ranked) {
    const acts = activities.filter((a) => a.competencies.includes(s.id));
    const untouched = acts.filter((a) => a.score === null).sort((a, b) => b.weight - a.weight);
    if (untouched.length) return { activity: untouched[0], competency: s, reason: `You haven't started this yet, and ${s.name} is at ${s.score}.` };
    const weak = acts.filter((a) => (a.score ?? 0) < 80).sort((a, b) => (a.score ?? 0) - (b.score ?? 0));
    if (weak.length) return { activity: weak[0], competency: s, reason: `Your best score here is ${weak[0].score}. Push it above 80 to lift ${s.name}.` };
  }
  return null;
}
