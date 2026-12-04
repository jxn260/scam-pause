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
