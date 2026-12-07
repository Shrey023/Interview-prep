import { SEED_MCQ_QUESTIONS } from './seedQuestions';
import type {
  McqQuestion,
  McqQuestionStat,
  McqSlice,
  McqSubject,
} from './types';

export function createInitialMcqSlice(): McqSlice {
  return {
    questions: SEED_MCQ_QUESTIONS.map((q) => ({
      ...q,
      options: [...q.options] as [string, string, string, string],
    })),
    stats: {},
    quizHistory: [],
  };
}

export function getDefaultStat(): McqQuestionStat {
  return {
    attempts: 0,
    correct: 0,
    correctStreak: 0,
    lastWasWrong: false,
    lastAnsweredAt: null,
    nextReviewAt: null,
    bookmarked: false,
  };
}

/**
 * Simple spaced repetition schedule for wrong/revised MCQs:
 * - Wrong answer: resurface immediately in revision queue (nextReviewAt = now)
 * - Correct answer on a previously wrong/tracked item: 1d -> 3d -> 7d -> 14d
 */
const SPACED_INTERVAL_DAYS = [1, 3, 7, 14];

export function computeUpdatedStat(
  prev: McqQuestionStat | undefined,
  wasCorrect: boolean,
  nowIso = new Date().toISOString()
): McqQuestionStat {
  const base = prev ?? getDefaultStat();
  const nowMs = new Date(nowIso).getTime();

  if (!wasCorrect) {
    return {
      ...base,
      attempts: base.attempts + 1,
      correctStreak: 0,
      lastWasWrong: true,
      lastAnsweredAt: nowIso,
      nextReviewAt: nowIso,
    };
  }

  const nextStreak = base.correctStreak + 1;
  // If this question was ever missed before, schedule spaced review; otherwise clear review queue
  const hadPreviousMiss = base.attempts > base.correct || base.lastWasWrong;
  let nextReviewAt: string | null = null;
  if (hadPreviousMiss) {
    const idx = Math.min(nextStreak - 1, SPACED_INTERVAL_DAYS.length - 1);
    const days = SPACED_INTERVAL_DAYS[idx];
    nextReviewAt = new Date(nowMs + days * 24 * 60 * 60 * 1000).toISOString();
  }

  return {
    ...base,
    attempts: base.attempts + 1,
    correct: base.correct + 1,
    correctStreak: nextStreak,
    lastWasWrong: false,
    lastAnsweredAt: nowIso,
    nextReviewAt,
  };
}

export function isDueForRevision(
  stat: McqQuestionStat | undefined,
  nowMs = Date.now()
): boolean {
  if (!stat) return false;
  if (stat.lastWasWrong) return true;
  if (stat.nextReviewAt && new Date(stat.nextReviewAt).getTime() <= nowMs) {
    return true;
  }
  return false;
}

export interface TopicAccuracySummary {
  subject: McqSubject;
  topic: string;
  questionCount: number;
  attempts: number;
  correct: number;
  accuracyPct: number;
}

export function computeTopicAccuracies(
  questions: McqQuestion[],
  stats: Record<string, McqQuestionStat>
): TopicAccuracySummary[] {
  const map = new Map<string, TopicAccuracySummary>();

  for (const q of questions) {
    const key = `${q.subject}::${q.topic}`;
    let entry = map.get(key);
    if (!entry) {
      entry = {
        subject: q.subject,
        topic: q.topic,
        questionCount: 0,
        attempts: 0,
        correct: 0,
        accuracyPct: 0,
      };
      map.set(key, entry);
    }
    entry.questionCount += 1;
    const st = stats[q.id];
    if (st) {
      entry.attempts += st.attempts;
      entry.correct += st.correct;
    }
  }

  const list = Array.from(map.values()).map((entry) => ({
    ...entry,
    accuracyPct:
      entry.attempts > 0 ? Math.round((entry.correct / entry.attempts) * 100) : 0,
  }));

  return list.sort((a, b) => {
    // Attempted weakest topics first
    if (a.attempts > 0 && b.attempts === 0) return -1;
    if (a.attempts === 0 && b.attempts > 0) return 1;
    if (a.accuracyPct !== b.accuracyPct) return a.accuracyPct - b.accuracyPct;
    return a.subject.localeCompare(b.subject);
  });
}

export function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
