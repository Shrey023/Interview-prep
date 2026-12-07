import type { ModuleManifest } from '../../core/types';
import { LastTwoDaysView } from './LastTwoDaysView';
import { createInitialLastTwoDaysSlice } from './storage';
import type { LastTwoDaysSlice } from './types';

export const lastTwoDaysManifest: ModuleManifest = {
  id: 'last-two-days',
  name: 'Last 2-Day Prep',
  icon: 'Target',
  route: '/last-two-days',
  defaultEnabled: true,
  description:
    'Pre-interview 2-day freeze, harden, demo-packaging, pitch rehearsal, and likely Q&A sprint.',
  component: LastTwoDaysView,
  createInitialSlice: createInitialLastTwoDaysSlice,
  getDashboardWidget: (slice) => {
    const data = slice as LastTwoDaysSlice | undefined;
    const items = data?.items ?? [];
    const done = items.filter((i) => i.done).length;
    const qaReady = (data?.qaList ?? []).filter((q) => q.ready).length;
    const qaTotal = (data?.qaList ?? []).length;
    return {
      moduleId: 'last-two-days',
      title: 'Last 2-Day Prep',
      metric: `${done}/${items.length}`,
      summary: `${qaReady}/${qaTotal} project Q&As ready`,
      route: '/last-two-days',
    };
  },
  getCopilotSummary: (slice) => {
    const data = slice as LastTwoDaysSlice | undefined;
    const items = data?.items ?? [];
    const qaList = data?.qaList ?? [];
    return {
      checklistDone: items.filter((i) => i.done).length,
      checklistTotal: items.length,
      remainingDay1Count: items.filter((i) => i.day === 'day1' && !i.done).length,
      remainingDay2Count: items.filter((i) => i.day === 'day2' && !i.done).length,
      interviewQasReady: qaList.filter((q) => q.ready).length,
      interviewQasTotal: qaList.length,
      metricsSnapshot: data?.metricsSnapshot,
    };
  },
};
