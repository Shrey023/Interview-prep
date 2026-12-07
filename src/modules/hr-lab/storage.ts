import { createSeededHrQuestions, createSeededStarStories } from './seedHrData';
import type { HrLabSlice, HrQuestion } from './types';

export function createInitialHrLabSlice(): HrLabSlice {
  return {
    questions: createSeededHrQuestions(),
    starStories: createSeededStarStories(),
    pitch: {
      targetSeconds: 60,
      presentHook: '',
      pastHighlights: '',
      projectsProof: '',
      whyThisRole: '',
      fullScript: '',
      polishedMarkdown: '',
      rehearsalCount: 0,
      lastRehearsedAt: null,
    },
  };
}

export function estimateSpeakingSeconds(text: string): number {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  // Calm interview speaking pace ~130 words per minute
  return Math.round((words / 130) * 60);
}

export function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

export function getCombinedAnswerText(q: HrQuestion): string {
  if (q.draftAnswer.trim()) return q.draftAnswer.trim();
  const parts = [
    q.starSituation.trim() ? `Situation: ${q.starSituation.trim()}` : '',
    q.starTask.trim() ? `Task: ${q.starTask.trim()}` : '',
    q.starAction.trim() ? `Action: ${q.starAction.trim()}` : '',
    q.starResult.trim() ? `Result: ${q.starResult.trim()}` : '',
  ].filter(Boolean);
  return parts.join('\n');
}

export function isQuestionPrepared(q: HrQuestion): boolean {
  return getCombinedAnswerText(q).length >= 30;
}
