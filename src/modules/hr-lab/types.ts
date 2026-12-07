export type HrCategory =
  | 'Intro & Pitch'
  | 'Strengths & Weaknesses'
  | 'Teamwork & Conflict'
  | 'Failure & Ownership'
  | 'Leadership & Initiative'
  | 'Company & Role Fit'
  | 'Pressure & Curveballs';

export type HrFramework = 'STAR' | 'Present-Past-Future' | 'Direct';

export interface HrAiCoachingFeedback {
  confidenceScore: number; // 1-10
  clarityScore: number; // 1-10
  starCheck: string;
  weakPhrases: string[];
  strongerOpening: string;
  polishedAnswer: string;
  deliveryTip: string;
  generatedAt: string;
}

export interface HrFollowUpProbe {
  question: string;
  guidance: string;
}

export interface HrQuestion {
  id: string;
  category: HrCategory;
  question: string;
  whyInterviewersAsk: string;
  commonPitfall: string;
  framework: HrFramework;
  draftAnswer: string;
  starSituation: string;
  starTask: string;
  starAction: string;
  starResult: string;
  confidenceRating: 0 | 1 | 2 | 3 | 4 | 5;
  practiceCount: number;
  lastPracticedAt: string | null;
  bookmarked: boolean;
  aiFeedback?: HrAiCoachingFeedback;
  followUpProbes?: HrFollowUpProbe[];
}

export interface StarStory {
  id: string;
  title: string;
  projectOrContext: string;
  tags: string[];
  situation: string;
  task: string;
  action: string;
  result: string;
  metrics: string;
  updatedAt: string;
}

export interface PitchScript {
  targetSeconds: 30 | 60 | 90;
  presentHook: string;
  pastHighlights: string;
  projectsProof: string;
  whyThisRole: string;
  fullScript: string;
  polishedMarkdown: string;
  rehearsalCount: number;
  lastRehearsedAt: string | null;
}

export interface HrLabSlice {
  questions: HrQuestion[];
  starStories: StarStory[];
  pitch: PitchScript;
}
