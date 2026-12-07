import React, { useMemo, useState } from 'react';
import { CheckCircle2, Play, RotateCcw, XCircle } from 'lucide-react';
import { Card, MarkdownView, Timer } from '../../components';
import { getSubjectMeta } from '../../core/subjects';
import { shuffleArray } from './storage';
import {
  MCQ_PRIORITY_SUBJECTS,
  MCQ_SUBJECTS,
  type McqQuestion,
  type McqQuizRecord,
} from './types';

export interface McqTimedQuizPaneProps {
  questions: McqQuestion[];
  quizHistory: McqQuizRecord[];
  onCompleteQuiz: (
    answers: Array<{ questionId: string; wasCorrect: boolean }>,
    record: Omit<McqQuizRecord, 'id'>
  ) => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function McqTimedQuizPane({
  questions,
  quizHistory,
  onCompleteQuiz,
}: McqTimedQuizPaneProps) {
  const [subject, setSubject] = useState<string>('priority');
  const [count, setCount] = useState<number>(10);
  const [minutes, setMinutes] = useState<number>(10);

  const [phase, setPhase] = useState<'setup' | 'active' | 'results'>('setup');
  const [quizQuestions, setQuizQuestions] = useState<McqQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [activeIdx, setActiveIdx] = useState(0);
  const [startedAt, setStartedAt] = useState<number>(0);
  const [finalDurationSec, setFinalDurationSec] = useState<number>(0);

  const prioritySet = useMemo(() => new Set<string>(MCQ_PRIORITY_SUBJECTS), []);

  const eligiblePool = useMemo(() => {
    if (subject === 'all') return questions;
    if (subject === 'priority') {
      return questions.filter((q) => prioritySet.has(q.subject));
    }
    return questions.filter((q) => q.subject === subject);
  }, [questions, subject, prioritySet]);

  const startQuiz = () => {
    if (eligiblePool.length === 0) return;
    const picked = shuffleArray(eligiblePool).slice(0, Math.min(count, eligiblePool.length));
    setQuizQuestions(picked);
    setAnswers({});
    setActiveIdx(0);
    setStartedAt(Date.now());
    setPhase('active');
  };

  const submitQuiz = () => {
    const elapsedSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    setFinalDurationSec(elapsedSec);

    const evaluated = quizQuestions.map((q) => ({
      questionId: q.id,
      wasCorrect: answers[q.id] === q.correctIndex,
    }));
    const correctCount = evaluated.filter((e) => e.wasCorrect).length;

    onCompleteQuiz(evaluated, {
      date: new Date().toISOString(),
      subject:
        subject === 'priority'
          ? 'Priority (JS, C++, Core CS)'
          : subject === 'all'
            ? 'All Subjects'
            : subject,
      total: quizQuestions.length,
      correct: correctCount,
      durationSeconds: elapsedSec,
    });

    setPhase('results');
  };

  if (phase === 'setup') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <Card padding="lg" className="lg:col-span-7 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Configure Timed Quiz
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Simulates campus OA and technical screening rounds. Answers and explanations stay hidden until you submit or time runs out.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Subject Pool
              </label>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="priority">
                  Priority Weak Subjects: JS, C++, OS, DBMS, Networks, OOP (
                  {questions.filter((q) => prioritySet.has(q.subject)).length} available)
                </option>
                <option value="all">All Subjects ({questions.length} available)</option>
                {MCQ_SUBJECTS.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj} ({questions.filter((q) => q.subject === subj).length} available)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Questions
                </label>
                <select
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {[5, 10, 15, 20].map((n) => (
                    <option key={n} value={n}>
                      {n} questions
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Time Limit
                </label>
                <select
                  value={minutes}
                  onChange={(e) => setMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {[3, 5, 10, 15, 20].map((m) => (
                    <option key={m} value={m}>
                      {m} minutes
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={eligiblePool.length === 0}
            onClick={startQuiz}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-40"
          >
            <Play className="w-4 h-4" />
            Start Quiz ({Math.min(count, eligiblePool.length)} questions)
          </button>
        </Card>

        <Card padding="md" className="lg:col-span-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Recent Timed Quizzes
          </h3>
          {quizHistory.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              No timed attempts yet. Complete a timed quiz to benchmark speed and accuracy under pressure.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {quizHistory.slice(0, 6).map((rec) => {
                const pct = Math.round((rec.correct / Math.max(1, rec.total)) * 100);
                return (
                  <div
                    key={rec.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {rec.subject}
                      </p>
                      <p className="text-slate-400 tabular-nums">
                        {rec.date.slice(0, 10)} · {Math.floor(rec.durationSeconds / 60)}m{' '}
                        {rec.durationSeconds % 60}s
                      </p>
                    </div>
                    <span
                      className={`font-mono font-semibold tabular-nums shrink-0 ${
                        pct >= 75
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : pct >= 50
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {rec.correct}/{rec.total} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    );
  }

  if (phase === 'active') {
    const q = quizQuestions[activeIdx];
    const answeredCount = Object.keys(answers).length;

    return (
      <div className="space-y-5 max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Timer
            mode="countdown"
            initialSeconds={minutes * 60}
            autoStart
            label="Time left"
            onComplete={submitQuiz}
          />
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
              Answered {answeredCount}/{quizQuestions.length}
            </span>
            <button
              type="button"
              onClick={submitQuiz}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              Submit Quiz
            </button>
          </div>
        </div>

        {/* Question number selector */}
        <div className="flex flex-wrap gap-1.5">
          {quizQuestions.map((item, idx) => {
            const isCurrent = idx === activeIdx;
            const isAnswered = answers[item.id] !== undefined;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`w-8 h-8 rounded-md text-xs font-mono font-semibold tabular-nums border transition-colors ${
                  isCurrent
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : isAnswered
                      ? 'border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                }`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {q && (
          <Card padding="lg" className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 pb-3 border-b border-slate-100 dark:border-slate-800">
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                Q{activeIdx + 1} of {quizQuestions.length}
              </span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${getSubjectMeta(q.subject).textColor}`}>
                {q.subject}
              </span>
              <span aria-hidden="true">·</span>
              <span>{q.topic}</span>
              <span aria-hidden="true">·</span>
              <span>{q.difficulty}</span>
            </div>

            {q.question.includes('```') ? (
              <MarkdownView content={q.question} className="text-base" />
            ) : (
              <div className="text-base font-medium text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap">
                {q.question}
              </div>
            )}

            <div className="space-y-2.5">
              {q.options.map((opt, idx) => {
                const selected = answers[q.id] === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: idx }))}
                    className={`w-full text-left px-4 py-3 rounded-lg border transition-colors flex items-start gap-3 ${
                      selected
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-slate-900 dark:text-slate-100'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span className="font-mono text-xs font-semibold text-slate-500 mt-0.5 shrink-0">
                      {OPTION_LETTERS[idx]}.
                    </span>
                    <span
                      className={`text-sm whitespace-pre-wrap ${
                        opt.includes('\n') ? 'font-mono text-xs leading-relaxed' : ''
                      }`}
                    >
                      {opt}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pt-2 flex items-center justify-between">
              <button
                type="button"
                disabled={activeIdx === 0}
                onClick={() => setActiveIdx((i) => i - 1)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40"
              >
                Previous
              </button>
              {activeIdx < quizQuestions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setActiveIdx((i) => i + 1)}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Next Question
                </button>
              ) : (
                <button
                  type="button"
                  onClick={submitQuiz}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  Finish & Grade
                </button>
              )}
            </div>
          </Card>
        )}
      </div>
    );
  }

  // Results & Detailed Review Phase
  const correctCount = quizQuestions.filter((q) => answers[q.id] === q.correctIndex).length;
  const pct = Math.round((correctCount / Math.max(1, quizQuestions.length)) * 100);

  return (
    <div className="space-y-5 max-w-4xl">
      <Card padding="lg" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Timed Quiz Complete
          </p>
          <h2 className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {correctCount} / {quizQuestions.length} ({pct}%)
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Time taken: {Math.floor(finalDurationSec / 60)}m {finalDurationSec % 60}s · Missed
            questions were added to your spaced-repetition revision queue.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPhase('setup')}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          New Timed Quiz
        </button>
      </Card>

      <div className="space-y-3">
        {quizQuestions.map((q, idx) => {
          const picked = answers[q.id];
          const isCorrect = picked === q.correctIndex;
          return (
            <Card key={q.id} padding="md" className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    Q{idx + 1}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-semibold ${getSubjectMeta(q.subject).textColor}`}>
                    {q.subject}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{q.topic}</span>
                </div>
                {isCorrect ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Correct
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-red-700 dark:text-red-400">
                    <XCircle className="w-3.5 h-3.5" />
                    {picked === undefined ? 'Unanswered' : 'Incorrect'}
                  </span>
                )}
              </div>

              {q.question.includes('```') ? (
                <MarkdownView content={q.question} />
              ) : (
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 whitespace-pre-wrap">
                  {q.question}
                </p>
              )}

              <div className="text-xs space-y-1">
                {picked !== undefined && !isCorrect && (
                  <p className="text-red-700 dark:text-red-400 whitespace-pre-wrap">
                    Your answer: {OPTION_LETTERS[picked]}. {q.options[picked].replace(/\n/g, ' / ')}
                  </p>
                )}
                <p className="text-emerald-700 dark:text-emerald-400 font-medium whitespace-pre-wrap">
                  Correct answer: {OPTION_LETTERS[q.correctIndex]}.{' '}
                  {q.options[q.correctIndex].replace(/\n/g, ' / ')}
                </p>
                <p className="text-slate-600 dark:text-slate-400 pt-1 leading-relaxed">
                  {q.explanation}
                </p>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
