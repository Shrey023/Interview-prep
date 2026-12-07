import type { ModuleManifest } from '../../core/types';
import { PlannerView } from './PlannerView';
import {
  computeStudyStreak,
  createInitialPlannerSlice,
  getLocalDateKey,
} from './storage';
import type { PlannerSlice } from './types';

export const plannerManifest: ModuleManifest = {
  id: 'planner',
  name: 'Study Planner',
  icon: 'Calendar',
  route: '/planner',
  defaultEnabled: true,
  description:
    'Daily study tasks, focus timer, study streak, 7-day progress log, and Gemini weak-area scheduling.',
  component: PlannerView,
  createInitialSlice: createInitialPlannerSlice,
  getDashboardWidget: (slice) => {
    const data = slice as PlannerSlice | undefined;
    const today = getLocalDateKey();
    const tasks = (data?.tasks ?? []).filter((t) => t.date === today);
    const done = tasks.filter((t) => t.done).length;
    const streak = computeStudyStreak(data?.dailyLog ?? {});
    return {
      moduleId: 'planner',
      title: 'Study Planner',
      metric: `${done}/${tasks.length} today`,
      summary: `${streak}-day study streak`,
      route: '/planner',
    };
  },
  getCopilotSummary: (slice) => {
    const data = slice as PlannerSlice | undefined;
    const today = getLocalDateKey();
    const todayTasks = (data?.tasks ?? []).filter((t) => t.date <= today);
    return {
      studyStreakDays: computeStudyStreak(data?.dailyLog ?? {}),
      todayPendingTasks: todayTasks.filter((t) => !t.done).map((t) => t.title),
      todayCompletedCount: todayTasks.filter((t) => t.done).length,
      todayMinutesStudied: data?.dailyLog?.[today]?.minutesStudied ?? 0,
    };
  },
};
