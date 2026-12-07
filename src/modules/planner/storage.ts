import type {
  DailyStudyLog,
  PlannerCategory,
  PlannerSlice,
  PlannerTask,
} from './types';

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return getLocalDateKey(dt);
}

export function createInitialPlannerSlice(): PlannerSlice {
  const today = getLocalDateKey();
  const now = new Date().toISOString();
  return {
    tasks: [
      {
        id: 'seed-task-1',
        title: 'Drill 10 JavaScript & C++ MCQs in Practice Mode',
        date: today,
        category: 'JavaScript',
        priority: 'high',
        estimatedMinutes: 25,
        done: false,
        completedAt: null,
        createdAt: now,
      },
      {
        id: 'seed-task-2',
        title: 'Rehearse 60-second "Tell Me About Yourself" pitch aloud twice',
        date: today,
        category: 'HR / Behavioral',
        priority: 'high',
        estimatedMinutes: 15,
        done: false,
        completedAt: null,
        createdAt: now,
      },
      {
        id: 'seed-task-3',
        title: 'Solve 2 Blind 75 DSA problems + 2 LeetCode SQL 50 queries',
        date: today,
        category: 'DSA',
        priority: 'medium',
        estimatedMinutes: 45,
        done: false,
        completedAt: null,
        createdAt: now,
      },
    ],
    dailyLog: {},
    dailyGoalMinutes: 120,
  };
}

export function computeStudyStreak(dailyLog: Record<string, DailyStudyLog>): number {
  const today = getLocalDateKey();
  let streak = 0;
  let cursor = today;

  // Allow streak to continue from yesterday if today hasn't had activity yet
  const todayEntry = dailyLog[today];
  const todayActive =
    Boolean(todayEntry?.checkedIn) ||
    (todayEntry?.tasksCompleted ?? 0) > 0 ||
    (todayEntry?.minutesStudied ?? 0) > 0;

  if (!todayActive) {
    cursor = addDaysToDateKey(today, -1);
  }

  for (let i = 0; i < 365; i++) {
    const entry = dailyLog[cursor];
    const active =
      Boolean(entry?.checkedIn) ||
      (entry?.tasksCompleted ?? 0) > 0 ||
      (entry?.minutesStudied ?? 0) > 0;
    if (!active) break;
    streak += 1;
    cursor = addDaysToDateKey(cursor, -1);
  }

  return streak;
}

export interface DayChartPoint {
  dateKey: string;
  label: string;
  tasksCompleted: number;
  minutesStudied: number;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function getLastSevenDaysProgress(
  dailyLog: Record<string, DailyStudyLog>
): DayChartPoint[] {
  const today = getLocalDateKey();
  const points: DayChartPoint[] = [];

  for (let offset = -6; offset <= 0; offset++) {
    const key = addDaysToDateKey(today, offset);
    const [y, m, d] = key.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const entry = dailyLog[key];
    points.push({
      dateKey: key,
      label: offset === 0 ? 'Today' : WEEKDAYS[dt.getDay()],
      tasksCompleted: entry?.tasksCompleted ?? 0,
      minutesStudied: entry?.minutesStudied ?? 0,
    });
  }

  return points;
}

export function buildWeakAreaTemplateTasks(dateKey: string): PlannerTask[] {
  const now = new Date().toISOString();
  const make = (
    idx: number,
    title: string,
    category: PlannerCategory,
    priority: PlannerTask['priority'],
    estimatedMinutes: number
  ): PlannerTask => ({
    id: `tpl-${Date.now().toString(36)}-${idx}`,
    title,
    date: dateKey,
    category,
    priority,
    estimatedMinutes,
    done: false,
    completedAt: null,
    createdAt: now,
  });

  return [
    make(1, 'Review JavaScript closures, event loop & promises (10 MCQs)', 'JavaScript', 'high', 25),
    make(2, 'Practice C++ pointers, RAII & OOP virtual functions (10 MCQs)', 'C++', 'high', 25),
    make(3, 'Core CS rapid drill: OS deadlocks / DBMS ACID / Networks TCP', 'Core CS', 'high', 20),
    make(4, 'HR Lab: Run 3 timed 90-second Rapid-Fire speaking prompts', 'HR / Behavioral', 'high', 20),
    make(5, 'Clear Revise Today queue (DSA + SQL spaced revisions)', 'DSA', 'medium', 35),
  ];
}
