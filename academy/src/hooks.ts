import { useMemo } from 'react';
import { useStore } from './store';
import { allLessons, competencies, defaultStories, flashcards, jobsim, questions, sims } from './content';
import { buildActivities, jobActivities } from './lib/activities';
import { scorecard } from './lib/jobsim';
import { computeReadiness } from './lib/readiness';

export function useStories() {
  const { progress } = useStore();
  return progress.stories ?? defaultStories;
}

export function useReadiness() {
  const { progress } = useStore();
  const stories = useStories();
  return useMemo(() => {
    const job = jobsim ? scorecard(jobsim.tasks, progress.job ?? {}) : null;
    const acts = [...buildActivities(progress, allLessons, sims, flashcards, questions, stories, competencies.map((c) => c.id)), ...(job ? jobActivities(job.byCompetency) : [])];
    return { ...computeReadiness(competencies, acts), activities: acts, job };
  }, [progress, stories]);
}
