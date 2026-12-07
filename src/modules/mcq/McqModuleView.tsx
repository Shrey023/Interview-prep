import React, { useEffect, useMemo, useState } from 'react';
import { Tabs } from '../../components';
import { usePrepOS } from '../../core/store';
import type { ModuleViewProps } from '../../core/types';
import { McqBankAnalyticsPane } from './McqBankAnalyticsPane';
import { McqGeminiGeneratorPane } from './McqGeminiGeneratorPane';
import { McqPracticePane } from './McqPracticePane';
import { McqTimedQuizPane } from './McqTimedQuizPane';
import {
  computeUpdatedStat,
  createInitialMcqSlice,
  getDefaultStat,
  hasPendingMcqSeedPacks,
  isDueForRevision,
  mergePendingMcqSeedPacks,
} from './storage';
import type { McqQuestion, McqQuizRecord, McqSlice } from './types';

type McqTab = 'practice' | 'quiz' | 'revise' | 'bank' | 'generate';

export function McqModuleView({ moduleId }: ModuleViewProps) {
  const { getModuleSlice, setModuleSlice } = usePrepOS();
  const [activeTab, setActiveTab] = useState<McqTab>('practice');

  const slice = getModuleSlice<McqSlice>(moduleId, createInitialMcqSlice());

  useEffect(() => {
    if (hasPendingMcqSeedPacks(slice)) {
      setModuleSlice<McqSlice>(moduleId, (prev) =>
        mergePendingMcqSeedPacks(prev ?? createInitialMcqSlice())
      );
    }
  }, [moduleId, slice, setModuleSlice]);

  const questions = slice?.questions ?? [];
  const stats = slice?.stats ?? {};
  const quizHistory = slice?.quizHistory ?? [];

  const dueCount = useMemo(
    () => questions.filter((q) => isDueForRevision(stats[q.id])).length,
    [questions, stats]
  );

  const overallStats = useMemo(() => {
    let attempts = 0;
    let correct = 0;
    for (const st of Object.values(stats)) {
      attempts += st.attempts;
      correct += st.correct;
    }
    return {
      attempts,
      correct,
      accuracyPct: attempts > 0 ? Math.round((correct / attempts) * 100) : null,
    };
  }, [stats]);

  const handleRecordAnswer = (questionId: string, wasCorrect: boolean) => {
    setModuleSlice<McqSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialMcqSlice();
      return {
        ...base,
        stats: {
          ...base.stats,
          [questionId]: computeUpdatedStat(base.stats[questionId], wasCorrect),
        },
      };
    });
  };

  const handleToggleBookmark = (questionId: string) => {
    setModuleSlice<McqSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialMcqSlice();
      const current = base.stats[questionId] ?? getDefaultStat();
      return {
        ...base,
        stats: {
          ...base.stats,
          [questionId]: {
            ...current,
            bookmarked: !current.bookmarked,
          },
        },
      };
    });
  };

  const handleCompleteQuiz = (
    evaluated: Array<{ questionId: string; wasCorrect: boolean }>,
    record: Omit<McqQuizRecord, 'id'>
  ) => {
    setModuleSlice<McqSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialMcqSlice();
      const nextStats = { ...base.stats };
      const nowIso = new Date().toISOString();
      for (const item of evaluated) {
        nextStats[item.questionId] = computeUpdatedStat(
          nextStats[item.questionId],
          item.wasCorrect,
          nowIso
        );
      }
      const nextRecord: McqQuizRecord = {
        ...record,
        id: `quiz-${Date.now().toString(36)}`,
      };
      return {
        ...base,
        stats: nextStats,
        quizHistory: [nextRecord, ...(base.quizHistory ?? [])].slice(0, 30),
      };
    });
  };

  const handleAddQuestions = (newItems: McqQuestion[]) => {
    setModuleSlice<McqSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialMcqSlice();
      return {
        ...base,
        questions: [...newItems, ...(base.questions ?? [])],
      };
    });
  };

  const handleUpdateQuestion = (id: string, patch: Partial<McqQuestion>) => {
    setModuleSlice<McqSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialMcqSlice();
      return {
        ...base,
        questions: (base.questions ?? []).map((q) =>
          q.id === id ? { ...q, ...patch } : q
        ),
      };
    });
  };

  const handleDeleteQuestion = (id: string) => {
    setModuleSlice<McqSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialMcqSlice();
      const nextStats = { ...base.stats };
      delete nextStats[id];
      return {
        ...base,
        questions: (base.questions ?? []).filter((q) => q.id !== id),
        stats: nextStats,
      };
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            MCQ Practice
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Drill JavaScript, C++, and Core CS fundamentals with instant explanations, timed quizzes, and spaced repetition.
          </p>
        </div>

        <div className="flex items-center gap-5 text-xs text-slate-500 dark:text-slate-400 shrink-0">
          <div>
            <span>Bank</span>
            <p className="text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {questions.length} Qs
            </p>
          </div>
          <div>
            <span>Accuracy</span>
            <p className="text-sm font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {overallStats.accuracyPct !== null ? `${overallStats.accuracyPct}%` : '—'}
            </p>
          </div>
          <div>
            <span>Due Revision</span>
            <p
              className={`text-sm font-mono font-semibold tabular-nums ${
                dueCount > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {dueCount}
            </p>
          </div>
        </div>
      </div>

      <Tabs
        variant="underline"
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as McqTab)}
        tabs={[
          { id: 'practice', label: 'Practice' },
          { id: 'quiz', label: 'Timed Quiz' },
          { id: 'revise', label: 'Revise Wrong Answers', count: dueCount },
          { id: 'bank', label: 'Accuracy & Bank', count: questions.length },
          { id: 'generate', label: 'Generate with Gemini' },
        ]}
      />

      {activeTab === 'practice' && (
        <McqPracticePane
          mode="practice"
          questions={questions}
          stats={stats}
          onRecordAnswer={handleRecordAnswer}
          onToggleBookmark={handleToggleBookmark}
        />
      )}

      {activeTab === 'quiz' && (
        <McqTimedQuizPane
          questions={questions}
          quizHistory={quizHistory}
          onCompleteQuiz={handleCompleteQuiz}
        />
      )}

      {activeTab === 'revise' && (
        <McqPracticePane
          mode="revise"
          questions={questions}
          stats={stats}
          onRecordAnswer={handleRecordAnswer}
          onToggleBookmark={handleToggleBookmark}
          onSwitchToPractice={() => setActiveTab('practice')}
        />
      )}

      {activeTab === 'bank' && (
        <McqBankAnalyticsPane
          questions={questions}
          stats={stats}
          onAddQuestion={(q) => handleAddQuestions([q])}
          onUpdateQuestion={handleUpdateQuestion}
          onDeleteQuestion={handleDeleteQuestion}
          onToggleBookmark={handleToggleBookmark}
          onBulkImport={handleAddQuestions}
        />
      )}

      {activeTab === 'generate' && (
        <McqGeminiGeneratorPane onSaveQuestions={handleAddQuestions} />
      )}
    </div>
  );
}
