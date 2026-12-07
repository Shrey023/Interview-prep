import type { ModuleManifest } from '../../core/types';
import { HrLabView } from './HrLabView';
import { createInitialHrLabSlice, isQuestionPrepared } from './storage';
import type { HrLabSlice } from './types';

export const hrLabManifest: ModuleManifest = {
  id: 'hr-lab',
  name: 'HR Confidence Lab',
  icon: 'Mic',
  route: '/hr-lab',
  defaultEnabled: true,
  description:
    'HR & behavioral confidence workspace with 18 seeded questions, STAR Story Bank, 60-second pitch studio, timed speaking drills, and Gemini coaching.',
  component: HrLabView,
  createInitialSlice: createInitialHrLabSlice,
  getDashboardWidget: (slice) => {
    const data = slice as HrLabSlice | undefined;
    const questions = data?.questions ?? [];
    const confident = questions.filter((q) => q.confidenceRating >= 4).length;
    const prepared = questions.filter(isQuestionPrepared).length;
    return {
      moduleId: 'hr-lab',
      title: 'HR Confidence Lab',
      metric: `${confident}/${questions.length} confident`,
      summary: `${prepared} drafted · ${(data?.starStories ?? []).length} STAR stories`,
      route: '/hr-lab',
    };
  },
  getCopilotSummary: (slice) => {
    const data = slice as HrLabSlice | undefined;
    const questions = data?.questions ?? [];
    const rated = questions.filter((q) => q.confidenceRating > 0);
    const avgConfidence =
      rated.length > 0
        ? Math.round(
            (rated.reduce((s, q) => s + q.confidenceRating, 0) / rated.length) * 10
          ) / 10
        : null;
    const lowestConfidence = questions
      .filter((q) => q.confidenceRating <= 2)
      .slice(0, 4)
      .map((q) => q.question);

    return {
      totalQuestions: questions.length,
      preparedCount: questions.filter(isQuestionPrepared).length,
      confidentCount: questions.filter((q) => q.confidenceRating >= 4).length,
      avgConfidence,
      starStoryCount: (data?.starStories ?? []).length,
      pitchRehearsals: data?.pitch?.rehearsalCount ?? 0,
      lowestConfidenceQuestions: lowestConfidence,
    };
  },
};
