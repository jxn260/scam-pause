import { useMemo } from 'react';
import { useStore } from './store';
import { allLessons, competencies, defaultStories, flashcards, questions, sims } from './content';
import { buildActivities } from './lib/activities';
import { computeReadiness } from './lib/readiness';

export function useStories() {
  const { progress } = useStore();
  return progress.stories ?? defaultStories;
}

export function useReadiness() {
  const { progress } = useStore();
  const stories = useStories();
  return useMemo(() => {
    const acts = buildActivities(progress, allLessons, sims, flashcards, questions, stories, competencies.map((c) => c.id));
    return { ...computeReadiness(competencies, acts), activities: acts };
  }, [progress, stories]);
}
