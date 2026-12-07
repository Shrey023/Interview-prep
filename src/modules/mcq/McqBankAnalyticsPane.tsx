import React, { useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Copy,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  MarkdownView,
  Modal,
  ProgressBar,
  useToast,
} from '../../components';
import { getSubjectMeta } from '../../core/subjects';
import { copyToClipboard } from '../../lib/prompts';
import { parseBulkMcqJson } from './geminiMcq';
import { computeTopicAccuracies } from './storage';
import {
  MCQ_SUBJECTS,
  type McqDifficulty,
  type McqQuestion,
  type McqQuestionStat,
  type McqSubject,
} from './types';

export interface McqBankAnalyticsPaneProps {
  questions: McqQuestion[];
  stats: Record<string, McqQuestionStat>;
  onAddQuestion: (q: McqQuestion) => void;
  onUpdateQuestion: (id: string, patch: Partial<McqQuestion>) => void;
  onDeleteQuestion: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  onBulkImport: (imported: McqQuestion[]) => void;
}

const SAMPLE_JSON = JSON.stringify(
  [
    {
      subject: 'JavaScript',
      topic: 'Promises',
      difficulty: 'Medium',
      question: 'Which Promise combinator settles as soon as ANY promise rejects?',
      options: ['Promise.allSettled', 'Promise.all', 'Promise.any', 'Promise.resolve'],
      correctIndex: 1,
      explanation:
        'Promise.all short-circuits and rejects immediately when any input promise rejects.',
    },
  ],
  null,
  2
);

interface QuestionFormState {
  subject: McqSubject;
  topic: string;
  difficulty: McqDifficulty;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

const EMPTY_FORM: QuestionFormState = {
  subject: 'JavaScript',
  topic: '',
  difficulty: 'Medium',
  question: '',
  options: ['', '', '', ''],
  correctIndex: 0,
  explanation: '',
};

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function McqBankAnalyticsPane({
  questions,
  stats,
  onAddQuestion,
  onUpdateQuestion,
  onDeleteQuestion,
  onToggleBookmark,
  onBulkImport,
}: McqBankAnalyticsPaneProps) {
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<QuestionFormState>(EMPTY_FORM);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importDefaultSubject, setImportDefaultSubject] =
    useState<McqSubject>('JavaScript');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<McqQuestion | null>(null);

  const topicAccuracies = useMemo(
    () => computeTopicAccuracies(questions, stats),
    [questions, stats]
  );

  const subjectSummaries = useMemo(() => {
    return MCQ_SUBJECTS.map((subj) => {
      const qs = questions.filter((q) => q.subject === subj);
      let attempts = 0;
      let correct = 0;
      for (const q of qs) {
        const st = stats[q.id];
        if (st) {
          attempts += st.attempts;
          correct += st.correct;
        }
      }
      return {
        subject: subj,
        count: qs.length,
        attempts,
        correct,
      };
    });
  }, [questions, stats]);

  const filteredQuestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return questions.filter((item) => {
      if (subjectFilter !== 'all' && item.subject !== subjectFilter) return false;
      if (bookmarkedOnly && !stats[item.id]?.bookmarked) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.explanation.toLowerCase().includes(q) ||
        (item.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [questions, stats, search, subjectFilter, bookmarkedOnly]);

  const openAddModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (item: McqQuestion) => {
    setEditingId(item.id);
    setForm({
      subject: item.subject,
      topic: item.topic,
      difficulty: item.difficulty,
      question: item.question,
      options: [...item.options] as [string, string, string, string],
      correctIndex: item.correctIndex,
      explanation: item.explanation,
    });
    setModalOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.question.trim() || form.options.some((o) => !o.trim())) {
      showToast('Fill in the question and all 4 options.', { variant: 'error' });
      return;
    }

    if (editingId) {
      onUpdateQuestion(editingId, {
        subject: form.subject,
        topic: form.topic.trim() || 'General',
        difficulty: form.difficulty,
        question: form.question.trim(),
        options: form.options.map((o) => o.trim()) as [string, string, string, string],
        correctIndex: form.correctIndex,
        explanation: form.explanation.trim() || 'No explanation provided.',
      });
      showToast('Question updated.', { variant: 'success' });
    } else {
      onAddQuestion({
        id: `mcq-user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        subject: form.subject,
        topic: form.topic.trim() || 'General',
        difficulty: form.difficulty,
        question: form.question.trim(),
        options: form.options.map((o) => o.trim()) as [string, string, string, string],
        correctIndex: form.correctIndex,
        explanation: form.explanation.trim() || 'No explanation provided.',
        isUserCreated: true,
        source: 'user',
        createdAt: new Date().toISOString(),
      });
      showToast('Added your question to the bank.', { variant: 'success' });
    }
    setModalOpen(false);
  };

  const handleRunBulkImport = () => {
    const res = parseBulkMcqJson(importText, importDefaultSubject);
    if (res.error) {
      showToast(res.error, { variant: 'error' });
      return;
    }
    onBulkImport(res.valid);
    setImportModalOpen(false);
    setImportText('');
    showToast(
      `Imported ${res.valid.length} MCQs${res.skipped ? ` (${res.skipped} invalid entries skipped)` : ''}.`,
      { variant: 'success' }
    );
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImportText(reader.result);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const attemptedTopics = topicAccuracies.filter((t) => t.attempts > 0);

  return (
    <div className="space-y-6">
      {/* Subject & Topic Accuracy Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card padding="md" className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Accuracy by Subject
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Priority weak subjects listed first
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
            {subjectSummaries.map((s) => {
              const meta = getSubjectMeta(s.subject);
              return (
                <ProgressBar
                  key={s.subject}
                  label={`${s.subject} (${s.count} Qs)`}
                  value={s.correct}
                  max={Math.max(s.attempts, 1)}
                  barColorClass={meta.barColor}
                  highlightNote={meta.isPriorityWeakArea ? 'Priority' : undefined}
                  showCount={s.attempts > 0}
                />
              );
            })}
          </div>
        </Card>

        <Card padding="md" className="lg:col-span-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Weakest Topics (Lowest Accuracy)
          </h2>
          {attemptedTopics.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Answer a few MCQs in Practice or Timed Quiz to see per-topic accuracy and weakest areas ranked here.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
              {attemptedTopics.slice(0, 8).map((t) => {
                const meta = getSubjectMeta(t.subject);
                return (
                  <div
                    key={`${t.subject}-${t.topic}`}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {t.topic}
                      </p>
                      <p className={`text-[11px] ${meta.textColor}`}>{t.subject}</p>
                    </div>
                    <span
                      className={`font-mono font-semibold tabular-nums shrink-0 ${
                        t.accuracyPct < 60
                          ? 'text-red-700 dark:text-red-400'
                          : t.accuracyPct < 80
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {t.correct}/{t.attempts} ({t.accuracyPct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Bank Actions & Filters */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search question bank..."
              aria-label="Search question bank"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filter bank by subject"
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
          >
            <option value="all">All subjects ({questions.length})</option>
            {MCQ_SUBJECTS.map((subj) => (
              <option key={subj} value={subj}>
                {subj} ({questions.filter((q) => q.subject === subj).length})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setBookmarkedOnly((b) => !b)}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              bookmarkedOnly
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            Bookmarked
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Bulk JSON Import
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Question
          </button>
        </div>
      </div>

      {/* Bank List */}
      {filteredQuestions.length === 0 ? (
        <EmptyState
          title="No questions found"
          description="Try clearing your filters, adding your own question, or generating 10 new MCQs with Gemini."
        />
      ) : (
        <Card padding="none" className="divide-y divide-slate-100 dark:divide-slate-800">
          {filteredQuestions.map((item) => {
            const st = stats[item.id];
            const meta = getSubjectMeta(item.subject);
            return (
              <div key={item.id} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className={`font-semibold ${meta.textColor}`}>
                        {item.subject}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.topic}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.difficulty}</span>
                      {st && st.attempts > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {st.correct}/{st.attempts} right
                          </span>
                        </>
                      )}
                    </div>
                    {item.question.includes('```') ? (
                      <MarkdownView content={item.question} />
                    ) : (
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 whitespace-pre-wrap">
                        {item.question}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleBookmark(item.id)}
                      aria-label="Toggle bookmark"
                      className={`p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 ${
                        st?.bookmarked
                          ? 'text-blue-600 dark:text-blue-400'
                          : 'text-slate-400'
                      }`}
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${st?.bookmarked ? 'fill-current' : ''}`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      aria-label="Edit question"
                      className="p-1.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label="Delete question"
                      className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium whitespace-pre-wrap">
                  Answer: {OPTION_LETTERS[item.correctIndex]}.{' '}
                  {item.options[item.correctIndex].replace(/\n/g, ' / ')}
                </p>
              </div>
            );
          })}
        </Card>
      )}

      {/* Add / Edit Question Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit MCQ' : 'Add Custom MCQ'}
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="mcq-edit-form"
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              {editingId ? 'Save Changes' : 'Add Question'}
            </button>
          </>
        }
      >
        <form id="mcq-edit-form" onSubmit={handleSaveForm} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Subject
              </label>
              <select
                value={form.subject}
                onChange={(e) =>
                  setForm((f) => ({ ...f, subject: e.target.value as McqSubject }))
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {MCQ_SUBJECTS.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Topic
              </label>
              <input
                type="text"
                value={form.topic}
                onChange={(e) => setForm((f) => ({ ...f, topic: e.target.value }))}
                placeholder="e.g., Closures, Pointers"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Difficulty
              </label>
              <select
                value={form.difficulty}
                onChange={(e) =>
                  setForm((f) => ({ ...f, difficulty: e.target.value as McqDifficulty }))
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Question *
            </label>
            <textarea
              rows={3}
              required
              value={form.question}
              onChange={(e) => setForm((f) => ({ ...f, question: e.target.value }))}
              placeholder="Write the question (code snippets allowed)..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="space-y-2.5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Options (select the radio button next to the correct answer) *
            </label>
            {([0, 1, 2, 3] as const).map((idx) => (
              <div key={idx} className="flex items-center gap-2.5">
                <input
                  type="radio"
                  name="correctOption"
                  checked={form.correctIndex === idx}
                  onChange={() => setForm((f) => ({ ...f, correctIndex: idx }))}
                  aria-label={`Mark option ${OPTION_LETTERS[idx]} as correct`}
                  className="text-blue-600 focus:ring-blue-600"
                />
                <span className="font-mono text-xs font-semibold text-slate-500 w-4">
                  {OPTION_LETTERS[idx]}.
                </span>
                <input
                  type="text"
                  required
                  value={form.options[idx]}
                  onChange={(e) =>
                    setForm((f) => {
                      const next = [...f.options] as [string, string, string, string];
                      next[idx] = e.target.value;
                      return { ...f, options: next };
                    })
                  }
                  placeholder={`Option ${OPTION_LETTERS[idx]}`}
                  className="flex-1 px-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Explanation
            </label>
            <textarea
              rows={2}
              value={form.explanation}
              onChange={(e) => setForm((f) => ({ ...f, explanation: e.target.value }))}
              placeholder="Why is this option right? Mention any common trap."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </form>
      </Modal>

      {/* Bulk JSON Import Modal */}
      <Modal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Bulk JSON Import"
        subtitle="Paste a JSON array of questions or upload a .json file."
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setImportModalOpen(false)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleRunBulkImport}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              Validate & Import
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-600 dark:text-slate-400">Fallback subject:</span>
              <select
                value={importDefaultSubject}
                onChange={(e) => setImportDefaultSubject(e.target.value as McqSubject)}
                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {MCQ_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await copyToClipboard(SAMPLE_JSON);
                  showToast('Sample JSON format copied.', { variant: 'info' });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                <Copy className="w-3 h-3" />
                Copy Sample Format
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                <Upload className="w-3 h-3" />
                Load .json File
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>
          </div>

          <textarea
            rows={10}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder={SAMPLE_JSON}
            className="w-full p-3 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteQuestion(deleteTarget.id);
            showToast('Question removed from bank.', { variant: 'info' });
          }
        }}
        title="Delete MCQ"
        description="Remove this question from your MCQ bank?"
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
