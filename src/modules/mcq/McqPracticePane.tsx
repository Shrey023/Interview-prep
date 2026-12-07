import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Shuffle,
  XCircle,
} from 'lucide-react';
import { Card, EmptyState, MarkdownView } from '../../components';
import { getSubjectMeta } from '../../core/subjects';
import { isDueForRevision, shuffleArray } from './storage';
import {
  MCQ_PRIORITY_SUBJECTS,
  MCQ_SUBJECTS,
  type McqDifficulty,
  type McqQuestion,
  type McqQuestionStat,
} from './types';

export interface McqPracticePaneProps {
  mode: 'practice' | 'revise';
  questions: McqQuestion[];
  stats: Record<string, McqQuestionStat>;
  onRecordAnswer: (questionId: string, wasCorrect: boolean) => void;
  onToggleBookmark: (questionId: string) => void;
  onSwitchToPractice?: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function McqPracticePane({
  mode,
  questions,
  stats,
  onRecordAnswer,
  onToggleBookmark,
  onSwitchToPractice,
}: McqPracticePaneProps) {
  const [subjectFilter, setSubjectFilter] = useState<string>(
    mode === 'practice' ? 'priority' : 'all'
  );
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<string>('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);

  const [orderSeed, setOrderSeed] = useState<number>(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [sessionStats, setSessionStats] = useState({ answered: 0, correct: 0 });

  // Snapshot the revision queue when entering revise mode so answering a question doesn't yank it mid-review
  const [revisionQueueIds, setRevisionQueueIds] = useState<string[]>(() =>
    questions.filter((q) => isDueForRevision(stats[q.id])).map((q) => q.id)
  );

  const refreshRevisionQueue = () => {
    const dueIds = questions
      .filter((q) => isDueForRevision(stats[q.id]))
      .map((q) => q.id);
    setRevisionQueueIds(dueIds);
    setCurrentIndex(0);
    setSelectedOption(null);
  };

  useEffect(() => {
    if (mode === 'revise') {
      refreshRevisionQueue();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const prioritySet = useMemo(() => new Set<string>(MCQ_PRIORITY_SUBJECTS), []);

  const availableTopics = useMemo(() => {
    const set = new Set<string>();
    for (const q of questions) {
      if (subjectFilter === 'priority' && !prioritySet.has(q.subject)) continue;
      if (subjectFilter !== 'all' && subjectFilter !== 'priority' && q.subject !== subjectFilter) {
        continue;
      }
      set.add(q.topic);
    }
    return Array.from(set).sort();
  }, [questions, subjectFilter, prioritySet]);

  const activeDeck = useMemo(() => {
    let base: McqQuestion[];
    if (mode === 'revise') {
      const idSet = new Set(revisionQueueIds);
      base = questions.filter((q) => idSet.has(q.id));
    } else {
      base = questions.filter((q) => {
        if (subjectFilter === 'priority' && !prioritySet.has(q.subject)) return false;
        if (subjectFilter !== 'all' && subjectFilter !== 'priority' && q.subject !== subjectFilter) {
          return false;
        }
        if (topicFilter !== 'all' && q.topic !== topicFilter) return false;
        if (difficultyFilter !== 'all' && q.difficulty !== (difficultyFilter as McqDifficulty)) {
          return false;
        }
        if (bookmarkedOnly && !stats[q.id]?.bookmarked) return false;
        return true;
      });
    }

    if (orderSeed > 0) {
      return shuffleArray(base);
    }
    return base;
    // Intentionally exclude `stats` from triggering deck reshuffles when recording answers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    mode,
    questions,
    revisionQueueIds,
    subjectFilter,
    topicFilter,
    difficultyFilter,
    bookmarkedOnly,
    orderSeed,
    prioritySet,
  ]);

  const safeIndex = Math.min(currentIndex, Math.max(0, activeDeck.length - 1));
  const currentQuestion = activeDeck[safeIndex] ?? null;

  const handleSelectOption = (optionIdx: number) => {
    if (!currentQuestion || selectedOption !== null) return;
    setSelectedOption(optionIdx);
    const wasCorrect = optionIdx === currentQuestion.correctIndex;
    onRecordAnswer(currentQuestion.id, wasCorrect);
    setSessionStats((prev) => ({
      answered: prev.answered + 1,
      correct: prev.correct + (wasCorrect ? 1 : 0),
    }));
  };

  const goNext = () => {
    if (safeIndex < activeDeck.length - 1) {
      setCurrentIndex(safeIndex + 1);
      setSelectedOption(null);
    }
  };

  const goPrev = () => {
    if (safeIndex > 0) {
      setCurrentIndex(safeIndex - 1);
      setSelectedOption(null);
    }
  };

  // Keyboard accessibility: keys 1-4 answer, Enter / ArrowRight advances
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (!currentQuestion) return;

      if (selectedOption === null && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        handleSelectOption(Number(e.key) - 1);
      } else if (selectedOption !== null && (e.key === 'ArrowRight' || e.key === 'Enter')) {
        if (safeIndex < activeDeck.length - 1) {
          e.preventDefault();
          goNext();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentQuestion, selectedOption, safeIndex, activeDeck.length]);

  const totalDueNow = useMemo(
    () => questions.filter((q) => isDueForRevision(stats[q.id])).length,
    [questions, stats]
  );

  if (mode === 'revise' && activeDeck.length === 0) {
    return (
      <EmptyState
        icon={<CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />}
        title="No wrong answers due for revision"
        description="Any MCQ you miss in Practice or Timed Quiz automatically enters your spaced-repetition queue (1d, 3d, 7d, 14d). Practice a few questions to build your queue."
        action={
          onSwitchToPractice && (
            <button
              type="button"
              onClick={onSwitchToPractice}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              Start Practice Session
            </button>
          )
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Filter Bar (Practice Mode) or Revision Header */}
      {mode === 'practice' ? (
        <Card padding="sm" className="flex flex-wrap items-center gap-2.5">
          <select
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value);
              setTopicFilter('all');
              setCurrentIndex(0);
              setSelectedOption(null);
            }}
            aria-label="Filter by subject"
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="priority">Priority Weak Subjects (JS, C++, Core CS)</option>
            <option value="all">All Subjects ({questions.length})</option>
            {MCQ_SUBJECTS.map((subj) => (
              <option key={subj} value={subj}>
                {subj} ({questions.filter((q) => q.subject === subj).length})
              </option>
            ))}
          </select>

          <select
            value={topicFilter}
            onChange={(e) => {
              setTopicFilter(e.target.value);
              setCurrentIndex(0);
              setSelectedOption(null);
            }}
            aria-label="Filter by topic"
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">All topics</option>
            {availableTopics.map((topic) => (
              <option key={topic} value={topic}>
                {topic}
              </option>
            ))}
          </select>

          <select
            value={difficultyFilter}
            onChange={(e) => {
              setDifficultyFilter(e.target.value);
              setCurrentIndex(0);
              setSelectedOption(null);
            }}
            aria-label="Filter by difficulty"
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">All difficulties</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setBookmarkedOnly((b) => !b);
              setCurrentIndex(0);
              setSelectedOption(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              bookmarkedOnly
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            Bookmarked
          </button>

          <button
            type="button"
            onClick={() => {
              setOrderSeed((s) => s + 1);
              setCurrentIndex(0);
              setSelectedOption(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap ml-auto"
          >
            <Shuffle className="w-3.5 h-3.5" />
            Shuffle
          </button>
        </Card>
      ) : (
        <Card padding="sm" className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600 dark:text-slate-400">
            <strong className="text-slate-900 dark:text-slate-100">
              Spaced-Repetition Queue:
            </strong>{' '}
            <span className="font-mono tabular-nums">{activeDeck.length}</span> in this review batch ·{' '}
            <span className="font-mono tabular-nums">{totalDueNow}</span> currently due
          </div>
          <button
            type="button"
            onClick={refreshRevisionQueue}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Refresh Due Queue
          </button>
        </Card>
      )}

      {!currentQuestion ? (
        <EmptyState
          title="No questions match these filters"
          description="Widen your subject, topic, or bookmark filter to continue practicing."
          action={
            <button
              type="button"
              onClick={() => {
                setSubjectFilter('all');
                setTopicFilter('all');
                setDifficultyFilter('all');
                setBookmarkedOnly(false);
              }}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <Card padding="lg" className="space-y-5 max-w-4xl">
          {/* Question metadata bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                Question {safeIndex + 1} / {activeDeck.length}
              </span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${getSubjectMeta(currentQuestion.subject).textColor}`}>
                {currentQuestion.subject}
              </span>
              <span aria-hidden="true">·</span>
              <span>{currentQuestion.topic}</span>
              <span aria-hidden="true">·</span>
              <span>{currentQuestion.difficulty}</span>
            </div>

            <div className="flex items-center gap-3">
              {sessionStats.answered > 0 && (
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Session: {sessionStats.correct}/{sessionStats.answered} (
                  {Math.round((sessionStats.correct / sessionStats.answered) * 100)}%)
                </span>
              )}
              <button
                type="button"
                onClick={() => onToggleBookmark(currentQuestion.id)}
                aria-label={
                  stats[currentQuestion.id]?.bookmarked
                    ? 'Remove bookmark'
                    : 'Bookmark question'
                }
                className={`p-1.5 rounded-md border transition-colors ${
                  stats[currentQuestion.id]?.bookmarked
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400'
                    : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <Bookmark
                  className={`w-4 h-4 ${
                    stats[currentQuestion.id]?.bookmarked ? 'fill-current' : ''
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Prompt */}
          {currentQuestion.question.includes('```') ? (
            <MarkdownView content={currentQuestion.question} className="text-base" />
          ) : (
            <div className="text-base font-medium text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
              {currentQuestion.question}
            </div>
          )}

          {/* Options */}
          <div className="space-y-2.5">
            {currentQuestion.options.map((opt, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrectOption = idx === currentQuestion.correctIndex;
              const revealed = selectedOption !== null;

              let styleClass =
                'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-600 text-slate-800 dark:text-slate-200';
              if (revealed) {
                if (isCorrectOption) {
                  styleClass =
                    'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 text-slate-900 dark:text-slate-100';
                } else if (isSelected && !isCorrectOption) {
                  styleClass =
                    'border-red-500 bg-red-50/70 dark:bg-red-950/30 text-slate-900 dark:text-slate-100';
                } else {
                  styleClass =
                    'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 opacity-60 text-slate-600 dark:text-slate-400';
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={revealed}
                  onClick={() => handleSelectOption(idx)}
                  className={`w-full text-left px-4 py-3 rounded-lg border transition-colors flex items-start justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${styleClass}`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5 shrink-0">
                      {OPTION_LETTERS[idx]}.
                    </span>
                    <span
                      className={`text-sm leading-snug whitespace-pre-wrap ${
                        opt.includes('\n') ? 'font-mono text-xs leading-relaxed' : ''
                      }`}
                    >
                      {opt}
                    </span>
                  </div>

                  {revealed && isCorrectOption && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                      Correct
                    </span>
                  )}
                  {revealed && isSelected && !isCorrectOption && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400 shrink-0">
                      <XCircle className="w-4 h-4" />
                      Your pick
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Instant Explanation */}
          {selectedOption !== null && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span
                  className={`font-semibold ${
                    selectedOption === currentQuestion.correctIndex
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {selectedOption === currentQuestion.correctIndex
                    ? 'Correct answer'
                    : 'Not quite — added to your spaced-repetition revision queue'}
                </span>
                {stats[currentQuestion.id]?.nextReviewAt &&
                  selectedOption === currentQuestion.correctIndex && (
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      Next review: {stats[currentQuestion.id].nextReviewAt!.slice(0, 10)}
                    </span>
                  )}
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {currentQuestion.explanation}
              </p>
            </div>
          )}

          {/* Footer navigation */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-400 dark:text-slate-500">
              Keyboard: press 1–4 to answer, Enter or Right Arrow for next
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safeIndex === 0}
                onClick={goPrev}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={safeIndex >= activeDeck.length - 1}
                onClick={goNext}
                className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-40"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
