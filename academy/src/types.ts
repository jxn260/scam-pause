// Shared content + progress types. Content files under src/content/ must match these shapes.

export type CompetencyId =
  | 'chargingFundamentals'
  | 'siteIssues'
  | 'propertyMgmt'
  | 'hostRelations'
  | 'vendorMgmt'
  | 'financials'
  | 'dataAnalysis'
  | 'customerExperience'
  | 'stakeholderComms'
  | 'spanish'
  | 'interview';

export interface Competency {
  id: CompetencyId;
  name: string;
  description: string;
  /** Relative weight in the overall readiness score. */
  weight: number;
  /** Where this comes from: "Job posting" or "Insider insight". */
  source: string;
}

// ---------- Lessons ----------

export interface LessonSection {
  heading: string;
  /** Lightweight markdown: paragraphs, "- " bullets, "1. " numbered lists, **bold**, *italic*, and "[verify]" tags. */
  body: string;
}

export type CheckQuestion =
  | {
      type: 'mc';
      prompt: string;
      options: string[];
      answer: number; // index into options
      explanation: string;
    }
  | {
      type: 'order';
      prompt: string;
      /** Items listed in the CORRECT order. The UI shuffles them. */
      items: string[];
      explanation: string;
    }
  | {
      type: 'scenario';
      prompt: string; // a short situation
      options: string[];
      answer: number;
      explanation: string;
    };

export interface Lesson {
  id: string; // e.g. "m1-l1"
  title: string;
  minutes: number; // 5 to 10
  competencies: CompetencyId[];
  summary: string; // one sentence
  sections: LessonSection[];
  /** "How my experience maps" box. Required for Module 2 lessons, optional elsewhere. */
  experienceMap?: string;
  check: CheckQuestion[]; // 2 to 4 questions
  interviewNote: string; // "How this shows up in the interview"
}

export interface Module {
  id: string; // "m1" ... "m6"
  number: number;
  title: string;
  description: string;
  lessons: Lesson[];
}

// ---------- Flashcards ----------
export interface Flashcard {
  id: string;
  front: string;
  back: string;
  competency: CompetencyId;
  tag: 'term' | 'metric' | 'formula' | 'spanish';
}

// ---------- Interview ----------
export interface InterviewQuestion {
  id: string;
  type: 'behavioral' | 'situational' | 'technical' | 'property';
  question: string;
  competencies: CompetencyId[];
  /** A strong model answer, 80 to 200 words. */
  strongAnswer: string;
  /** 2 to 4 short bullets: what the interviewer listens for. */
  lookFor: string[];
}

export interface StarStory {
  id: string;
  title: string;
  situation: string;
  task: string;
  action: string;
  result: string;
  competencies: CompetencyId[];
  /** Which part of the background it comes from. */
  source: string;
}

// ---------- Spanish ----------
export interface GlossaryTerm {
  en: string;
  es: string;
  note?: string;
  category: 'charging' | 'facilities' | 'vendor' | 'money' | 'safety' | 'customer';
}
export interface Phrase {
  en: string;
  es: string;
  context: string;
}
export interface RoleplayTurn {
  speaker: 'them' | 'you';
  /** For "them": what they say (es) with an English gloss. For "you": options to choose from. */
  es?: string;
  en?: string;
  options?: { es: string; en: string; correct: boolean; feedback: string }[];
}
export interface Roleplay {
  id: string;
  title: string;
  setting: string;
  turns: RoleplayTurn[];
}

// ---------- Study plan ----------
export interface PlanTask {
  kind: 'lesson' | 'sim' | 'case' | 'flashcards' | 'interview' | 'spanish';
  ref: string; // lesson id, sim id, case id, or route
  label: string;
  minutes: number;
}
export interface PlanDay {
  day: number;
  theme: string;
  tasks: PlanTask[];
}

// ---------- Job Simulation ("First Week on the Job") ----------

export interface JobFact {
  label: string;
  value: string;
}

interface JobTaskBase {
  id: string; // "d1-t1"
  day: number; // 1..5
  title: string;
  channel: 'email' | 'ticket' | 'call' | 'text' | 'report' | 'meeting' | 'site';
  from?: string; // fictional sender, e.g. "Dana Ruiz, GM, Westlake Grand Hotel (host)"
  /** The situation, lightweight markdown. */
  brief: string;
  /** Optional structured facts shown as cards (no wide tables). */
  facts?: JobFact[];
  competencies: CompetencyId[];
  /** Relative importance, default 1. */
  weight?: number;
  /** How long a strong performer would take, minutes. */
  targetMinutes?: number;
}

export interface WriteRubricItem {
  criterion: string;
  points: number;
  lookFor: string; // what full credit looks like
}
export interface LocalCheck {
  label: string;
  /** Case-insensitive substrings or /regex/ strings; any match earns the points. */
  anyOf: string[];
  points: number;
}

export type JobTask =
  | (JobTaskBase & { kind: 'decision'; question: string; options: { text: string; points: number; feedback: string }[] })
  | (JobTaskBase & { kind: 'multi'; question: string; options: { text: string; correct: boolean; feedback: string }[] })
  | (JobTaskBase & { kind: 'rank'; question: string; items: string[]; explanation: string })
  | (JobTaskBase & { kind: 'calc'; question: string; answer: number; unit: string; tolerance: number; workings: string })
  | (JobTaskBase & {
      kind: 'write';
      prompt: string;
      deliverable: 'work_order' | 'host_email' | 'escalation' | 'weekly_report' | 'bug_report' | 'spanish_message' | 'internal_update' | 'budget_request' | 'vendor_email';
      language?: 'en' | 'es';
      minWords: number;
      maxWords: number;
      rubric: WriteRubricItem[];
      localChecks: LocalCheck[];
      modelAnswer: string;
    });

export interface JobDay {
  day: number;
  title: string;
  intro: string;
}

export interface JobSim {
  disclaimer: string;
  role: string;
  market: string;
  days: JobDay[];
  tasks: JobTask[];
}
