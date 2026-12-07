import type { ModuleManifest } from '../../core/types';
import { McqModuleView } from './McqModuleView';
import {
  computeTopicAccuracies,
  createInitialMcqSlice,
  isDueForRevision,
} from './storage';
import type { McqSlice } from './types';

export const mcqManifest: ModuleManifest = {
  id: 'mcq',
  name: 'MCQ Practice',
  icon: 'HelpCircle',
  route: '/mcq',
  defaultEnabled: true,
  description:
    'Practice, timed quizzes, spaced repetition, and Gemini MCQ generation across JS, C++, Core CS, DSA, SQL, and Aptitude.',
  component: McqModuleView,
  createInitialSlice: createInitialMcqSlice,
  getDashboardWidget: (slice) => {
    const data = slice as McqSlice | undefined;
    const questions = data?.questions ?? [];
    const stats = data?.stats ?? {};
    const due = questions.filter((q) => isDueForRevision(stats[q.id])).length;
    let attempts = 0;
    let correct = 0;
    for (const st of Object.values(stats)) {
      attempts += st.attempts;
      correct += st.correct;
    }
    const accuracy = attempts > 0 ? `${Math.round((correct / attempts) * 100)}%` : 'New';
    return {
      moduleId: 'mcq',
      title: 'MCQ Practice',
      metric: accuracy,
      summary: `${due} due for revision · ${questions.length} in bank`,
      route: '/mcq',
    };
  },
  getCopilotSummary: (slice) => {
    const data = slice as McqSlice | undefined;
    const questions = data?.questions ?? [];
    const stats = data?.stats ?? {};
    const due = questions.filter((q) => isDueForRevision(stats[q.id])).length;
    const weakest = computeTopicAccuracies(questions, stats)
      .filter((t) => t.attempts > 0)
      .slice(0, 5)
      .map((t) => ({
        subject: t.subject,
        topic: t.topic,
        accuracyPct: t.accuracyPct,
        attempts: t.attempts,
      }));
    return {
      totalQuestions: questions.length,
      dueForRevision: due,
      weakestTopics: weakest,
    };
  },
};
