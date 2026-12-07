export const PLANNER_CATEGORIES = [
  'JavaScript',
  'C++',
  'Core CS',
  'HR / Behavioral',
  'DSA',
  'SQL',
  'Resume / Applications',
  'Projects',
  'General',
] as const;

export type PlannerCategory = (typeof PLANNER_CATEGORIES)[number];

export type TaskPriority = 'high' | 'medium' | 'low';

export interface PlannerTask {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  category: PlannerCategory;
  priority: TaskPriority;
  estimatedMinutes: number;
  done: boolean;
  completedAt: string | null;
  createdAt: string;
}

export interface DailyStudyLog {
  tasksCompleted: number;
  minutesStudied: number;
  checkedIn: boolean;
}

export interface PlannerSlice {
  tasks: PlannerTask[];
  dailyLog: Record<string, DailyStudyLog>; // key: YYYY-MM-DD
  dailyGoalMinutes: number;
}
