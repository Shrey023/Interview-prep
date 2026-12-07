import {
  JS_PACK_30_ID,
  JS_PACK_30_QUESTIONS,
  SEED_MCQ_QUESTIONS,
} from './seedQuestions';
import {
  CPP_PACK_60_ID,
  CPP_PACK_60_QUESTIONS,
  JS_PACK_31_60_ID,
  JS_PACK_31_60_QUESTIONS,
} from './seedPackBatch2';
import type {
  McqQuestion,
  McqQuestionStat,
  McqSlice,
  McqSubject,
} from './types';

interface McqSeedPack {
  id: string;
  questions: McqQuestion[];
}

const MCQ_SEED_PACKS: McqSeedPack[] = [
  { id: JS_PACK_30_ID, questions: JS_PACK_30_QUESTIONS },
  { id: JS_PACK_31_60_ID, questions: JS_PACK_31_60_QUESTIONS },
  { id: CPP_PACK_60_ID, questions: CPP_PACK_60_QUESTIONS },
];

export function createInitialMcqSlice(): McqSlice {
  return {
    questions: SEED_MCQ_QUESTIONS.map((q) => ({
      ...q,
      options: [...q.options] as [string, string, string, string],
      tags: q.tags ? [...q.tags] : undefined,
    })),
    stats: {},
    quizHistory: [],
    appliedSeedPacks: MCQ_SEED_PACKS.map((p) => p.id),
  };
}

export function hasPendingMcqSeedPacks(slice: McqSlice | undefined): boolean {
  if (!slice) return false;
  const applied = new Set(slice.appliedSeedPacks ?? []);
  return MCQ_SEED_PACKS.some((pack) => !applied.has(pack.id));
}

/**
 * Merges any newly added built-in MCQ seed packs into an existing user's saved slice
 * without wiping their stats, bookmarks, quiz history, or custom questions.
 */
export function mergePendingMcqSeedPacks(slice: McqSlice): McqSlice {
  const applied = new Set(slice.appliedSeedPacks ?? []);
  const existingIds = new Set((slice.questions ?? []).map((q) => q.id));
  const additions: McqQuestion[] = [];

  for (const pack of MCQ_SEED_PACKS) {
    if (applied.has(pack.id)) continue;
    for (const q of pack.questions) {
      if (!existingIds.has(q.id)) {
        additions.push({
          ...q,
          options: [...q.options] as [string, string, string, string],
          tags: q.tags ? [...q.tags] : undefined,
        });
        existingIds.add(q.id);
      }
    }
    applied.add(pack.id);
  }

  return {
    ...slice,
    questions: [...additions, ...(slice.questions ?? [])],
    appliedSeedPacks: Array.from(applied),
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
