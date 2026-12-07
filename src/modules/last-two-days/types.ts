export type SprintDay = 'day1' | 'day2';

export type SprintBlock =
  | 'Day 1 · Morning: Lock features & numbers'
  | 'Day 1 · Afternoon: Break it on purpose'
  | 'Day 1 · Evening: Security, cost, and deployment'
  | 'Day 2 · Morning: Repo & demo assets'
  | 'Day 2 · Midday: Demo video & live demo plan'
  | 'Day 2 · Afternoon: Resume & profiles'
  | 'Day 2 · Last hour: Final verification';

export interface SprintChecklistItem {
  id: string;
  day: SprintDay;
  block: SprintBlock;
  text: string;
  done: boolean;
  note: string;
  isCustom?: boolean;
}

export interface SprintInterviewQa {
  id: string;
  question: string;
  hint: string;
  answer: string;
  ready: boolean;
  aiFeedback?: string;
}

export interface LastTwoDaysSlice {
  items: SprintChecklistItem[];
  pitch60s: string;
  pitchAiFeedback: string;
  walkthrough5m: string;
  knownLimitations: string;
  qaList: SprintInterviewQa[];
  metricsSnapshot: {
    avgCostPerDiagnosis: string;
    p95Latency: string;
    evalSummary: string;
    liveUrl: string;
    repoUrl: string;
  };
}
