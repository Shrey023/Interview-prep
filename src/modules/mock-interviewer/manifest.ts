import type { ModuleManifest } from '../../core/types';
import { MockInterviewerView } from './MockInterviewerView';
import {
  computeSessionAverageScore,
  createInitialMockInterviewerSlice,
} from './storage';
import type { MockInterviewerSlice } from './types';

export const mockInterviewerManifest: ModuleManifest = {
  id: 'mock-interviewer',
  name: 'Mock Interviewer',
  icon: 'MessageSquare',
  route: '/mock-interviewer',
  defaultEnabled: true,
  description:
    'Adaptive Gemini mock interviews for HR, JS, C++, Core CS, DSA, SQL, and Project deep-dives with 0-10 scoring and 3-day plans.',
  component: MockInterviewerView,
  createInitialSlice: createInitialMockInterviewerSlice,
  getDashboardWidget: (slice) => {
    const data = slice as MockInterviewerSlice | undefined;
    const sessions = data?.sessions ?? [];
    const completed = sessions.filter((s) => s.status === 'completed');
    const scored = sessions
      .map((s) => computeSessionAverageScore(s))
      .filter((v) => v > 0);
    const avg =
      scored.length > 0
        ? Math.round((scored.reduce((a, b) => a + b, 0) / scored.length) * 10) / 10
        : null;

    return {
      moduleId: 'mock-interviewer',
      title: 'Mock Interviewer',
      metric: avg !== null ? `${avg}/10` : `${completed.length} done`,
      summary:
        sessions.length === 0
          ? 'Start an HR, JS, C++, or Core CS mock round'
          : `${completed.length} completed · ${sessions.length} total sessions`,
      route: '/mock-interviewer',
    };
  },
  getCopilotSummary: (slice) => {
    const data = slice as MockInterviewerSlice | undefined;
    const sessions = data?.sessions ?? [];
    const recent = sessions.slice(0, 5).map((s) => ({
      type: s.type,
      status: s.status,
      avgScore: computeSessionAverageScore(s),
      weaknesses: s.finalReport?.weaknesses ?? [],
    }));
    return {
      totalSessions: sessions.length,
      completedSessions: sessions.filter((s) => s.status === 'completed').length,
      recentSessions: recent,
    };
  },
};
