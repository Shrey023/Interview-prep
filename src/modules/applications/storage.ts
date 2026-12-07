import type { ApplicationsSlice, JobApplication } from './types';

export function createInitialApplicationsSlice(): ApplicationsSlice {
  return {
    items: [],
  };
}

export interface UpcomingInterviewItem {
  application: JobApplication;
  daysRemaining: number;
}

export function getUpcomingInterviews(
  items: JobApplication[],
  nowDate = new Date()
): UpcomingInterviewItem[] {
  const todayStart = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate()
  ).getTime();

  const upcoming: UpcomingInterviewItem[] = [];
  for (const app of items) {
    if (app.stage === 'Rejected' || app.stage === 'Offer') continue;
    if (!app.nextInterviewDate) continue;
    const parts = app.nextInterviewDate.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) continue;
    const targetMs = new Date(parts[0], parts[1] - 1, parts[2]).getTime();
    const daysRemaining = Math.round(
      (targetMs - todayStart) / (24 * 60 * 60 * 1000)
    );
    if (daysRemaining >= 0) {
      upcoming.push({ application: app, daysRemaining });
    }
  }

  return upcoming.sort((a, b) => a.daysRemaining - b.daysRemaining);
}
