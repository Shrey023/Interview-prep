export type SqlDifficulty = 'Easy' | 'Medium' | 'Hard';
export type SqlStatus = 'todo' | 'attempted' | 'solved' | 'revisit';
export type ClassicSelfRating = 'got-it' | 'needed-hints' | 'missed';
export type TheoryMastery = 'unseen' | 'know-it' | 'review-again';

export interface SqlLeetCodeItem {
  id: string;
  lc: number;
  title: string;
  slug: string;
  difficulty: SqlDifficulty;
  group: string;
  url: string;
}

export interface SqlClassicQuery {
  id: string;
  title: string;
  difficulty: SqlDifficulty;
  concepts: string[];
  question: string;
  solution: string;
  note: string;
}

export interface SqlTheoryCard {
  id: string;
  question: string;
  answer: string;
}

export interface SqlItemProgress {
  status: SqlStatus;
  attempts: number;
  lastSolved: string | null;
  revisionStage: number; // 0 = 3d, 1 = 7d, 2 = 21d, 3 = mastered
  nextRevisionAt: string | null;
  notes: string;
  bookmarked: boolean;
  selfRating?: ClassicSelfRating;
}

export interface SqlTheoryProgress {
  mastery: TheoryMastery;
  lastReviewedAt: string | null;
}

export interface SqlSlice {
  seeded: boolean;
  sampleSchema: string;
  leetcodeSql50: SqlLeetCodeItem[];
  classicQueries: SqlClassicQuery[];
  theory: SqlTheoryCard[];
  progress: Record<string, SqlItemProgress>;
  theoryProgress: Record<string, SqlTheoryProgress>;
}
