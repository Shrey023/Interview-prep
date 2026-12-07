export type DsaDifficulty = 'Easy' | 'Medium' | 'Hard';
export type DsaStatus = 'todo' | 'attempted' | 'solved' | 'revisit';

export interface DsaProblem {
  id: string;
  lc: number;
  title: string;
  slug: string;
  difficulty: DsaDifficulty;
  topic: string;
  pattern: string;
  list: 'Blind 75' | 'Extended' | string;
  premium: boolean;
  family: string | null;
  url: string;
}

export interface DsaProblemProgress {
  status: DsaStatus;
  attempts: number;
  lastSolved: string | null;
  revisionStage: number; // 0 = first solve (3d), 1 = 7d, 2 = 21d, 3 = mastered
  nextRevisionAt: string | null;
  notes: string;
  bookmarked: boolean;
}

export interface DsaSlice {
  seeded: boolean;
  problems: DsaProblem[];
  progress: Record<string, DsaProblemProgress>;
}
