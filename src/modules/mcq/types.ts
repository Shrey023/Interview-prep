export const MCQ_SUBJECTS = [
  'JavaScript',
  'C++',
  'OS',
  'DBMS',
  'Networks',
  'OOP',
  'DSA',
  'SQL',
  'Aptitude',
] as const;

export type McqSubject = (typeof MCQ_SUBJECTS)[number];

export const MCQ_PRIORITY_SUBJECTS: readonly McqSubject[] = [
  'JavaScript',
  'C++',
  'OS',
  'DBMS',
  'Networks',
  'OOP',
];

export type McqDifficulty = 'Easy' | 'Medium' | 'Hard';

export interface McqQuestion {
  id: string;
  subject: McqSubject;
  topic: string;
  difficulty: McqDifficulty;
  questionType?: 'output' | 'concept';
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  tags?: string[];
  isUserCreated?: boolean;
  source?: 'seed' | 'user' | 'gemini' | 'import';
  createdAt: string;
}

export interface McqQuestionStat {
  attempts: number;
  correct: number;
  correctStreak: number;
  lastWasWrong: boolean;
  lastAnsweredAt: string | null;
  nextReviewAt: string | null;
  bookmarked: boolean;
}

export interface McqQuizRecord {
  id: string;
  date: string;
  subject: string;
  total: number;
  correct: number;
  durationSeconds: number;
}

export interface McqSlice {
  questions: McqQuestion[];
  stats: Record<string, McqQuestionStat>;
  quizHistory: McqQuizRecord[];
  appliedSeedPacks?: string[];
}
