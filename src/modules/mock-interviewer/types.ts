export type MockInterviewType =
  | 'HR / Behavioral'
  | 'JavaScript'
  | 'C++'
  | 'Core CS (OS / DBMS / CN / OOP)'
  | 'DSA / Problem Solving'
  | 'SQL & Database Design'
  | 'Project Deep-Dive'
  | 'Mixed Full Loop';

export type MockDifficulty =
  | 'Entry-level / Placement'
  | 'Mid-level'
  | 'Strict / Bar-Raiser';

export interface MockSessionTurn {
  id: string;
  questionNumber: number;
  focusArea?: string;
  question: string;
  userAnswer?: string;
  score?: number; // 0-10
  whatWasGood?: string;
  whatWasMissing?: string;
  idealShortAnswer?: string;
  hrCoachingTip?: string;
  answeredAt?: string;
}

export interface MockFinalReport {
  averageScore: number;
  overallSummary: string;
  strengths: string[];
  weaknesses: string[];
  threeDayPlan: string[];
  generatedAt: string;
}

export interface MockInterviewSession {
  id: string;
  title: string;
  type: MockInterviewType;
  difficulty: MockDifficulty;
  role: string;
  company: string;
  topics: string;
  projectId?: string;
  projectName?: string;
  maxQuestions: number;
  status: 'active' | 'completed';
  turns: MockSessionTurn[];
  finalReport?: MockFinalReport;
  createdAt: string;
  updatedAt: string;
}

export interface MockInterviewerSlice {
  sessions: MockInterviewSession[];
}
