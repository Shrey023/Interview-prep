import React, { useState } from 'react';
import { Check, Loader2, Save, Sparkles } from 'lucide-react';
import { Card, useToast } from '../../components';
import { getSubjectMeta } from '../../core/subjects';
import { generateTenMcqsWithGemini, type GeneratedMcqDraft } from './geminiMcq';
import {
  MCQ_SUBJECTS,
  type McqDifficulty,
  type McqQuestion,
  type McqSubject,
} from './types';

export interface McqGeminiGeneratorPaneProps {
  onSaveQuestions: (newQuestions: McqQuestion[]) => void;
}

const TOPIC_SUGGESTIONS: Record<McqSubject, string[]> = {
  JavaScript: [
    'Event Loop & Microtasks',
    'Closures, Hoisting & TDZ',
    'Prototypes & this Binding',
    'Promises, Async/Await & Coercion',
  ],
  'C++': [
    'Pointers, References & Memory',
    'Virtual Functions & Polymorphism',
    'Smart Pointers & RAII',
    'STL Containers & Move Semantics',
  ],
  OS: [
    'Deadlocks & Synchronization',
    'Virtual Memory, Paging & Thrashing',
    'CPU Scheduling Algorithms',
    'Processes, Threads & IPC',
  ],
  DBMS: [
    'ACID & Transaction Isolation Levels',
    'Normalization (1NF to BCNF)',
    'B+ Trees & Indexing',
    'Concurrency Control & Locking',
  ],
  Networks: [
    'TCP Handshake, Flow & Congestion Control',
    'HTTP, HTTPS & TLS',
    'DNS, ARP & Routing',
    'OSI vs TCP/IP Model',
  ],
  OOP: [
    'SOLID Principles',
    'Polymorphism & Abstract Classes',
    'Inheritance, Diamond Problem & Composition',
    'Design Patterns (Singleton, Factory, Observer)',
  ],
  DSA: [
    'Trees, BST & Heaps',
    'Graph Traversals & Shortest Paths',
    'Time & Space Complexity Analysis',
    'Dynamic Programming & Greedy',
  ],
  SQL: [
    'Window Functions (RANK, ROW_NUMBER, LAG)',
    'JOINs & Anti-Joins',
    'GROUP BY, HAVING & NULL Pitfalls',
    'CTEs & Correlated Subqueries',
  ],
  Aptitude: [
    'Probability & Combinatorics',
    'Time, Speed & Work',
    'Percentages, Ratios & Profit/Loss',
    'Logical Puzzles & Number Series',
  ],
};

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function McqGeminiGeneratorPane({ onSaveQuestions }: McqGeminiGeneratorPaneProps) {
  const { showToast } = useToast();

  const [subject, setSubject] = useState<McqSubject>('JavaScript');
  const [topic, setTopic] = useState('Event Loop & Microtasks');
  const [difficulty, setDifficulty] = useState<'Mixed' | McqDifficulty>('Mixed');

  const [loading, setLoading] = useState(false);
  const [drafts, setDrafts] = useState<GeneratedMcqDraft[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!topic.trim()) {
      showToast('Enter a topic to generate MCQs on.', { variant: 'error' });
      return;
    }

    setLoading(true);
    try {
      const results = await generateTenMcqsWithGemini({
        subject,
        topic: topic.trim(),
        difficulty,
      });
      setDrafts(results);
      setSelectedIndices(new Set(results.map((_, i) => i)));
      showToast(`Generated ${results.length} MCQs on ${topic.trim()}. Review and save below.`, {
        variant: 'success',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate MCQs.';
      showToast(msg, {
        variant: 'error',
        action: {
          label: 'Retry',
          onClick: () => void handleGenerate(),
        },
      });
    } finally {
      setLoading(false);
    }
  };

  const toggleIndex = (idx: number) => {
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleSaveSelected = () => {
    const now = new Date().toISOString();
    const toSave: McqQuestion[] = drafts
      .filter((_, idx) => selectedIndices.has(idx))
      .map((d, idx) => ({
        id: `mcq-ai-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        subject,
        topic: d.topic || topic.trim(),
        difficulty: d.difficulty,
        question: d.question,
        options: d.options,
        correctIndex: d.correctIndex,
        explanation: d.explanation,
        isUserCreated: true,
        source: 'gemini',
        createdAt: now,
      }));

    if (toSave.length === 0) {
      showToast('Select at least one question to save.', { variant: 'error' });
      return;
    }

    onSaveQuestions(toSave);
    setDrafts([]);
    setSelectedIndices(new Set());
    showToast(`Saved ${toSave.length} generated MCQs to your ${subject} bank.`, {
      variant: 'success',
    });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <Card padding="lg" className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Generate 10 MCQs with Gemini
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Target your weak topics in JavaScript, C++, or Core CS. Every batch returns strict schema-validated JSON so you can preview before saving.
          </p>
        </div>

        <form onSubmit={(e) => void handleGenerate(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Subject
              </label>
              <select
                value={subject}
                onChange={(e) => {
                  const nextSubj = e.target.value as McqSubject;
                  setSubject(nextSubj);
                  setTopic(TOPIC_SUGGESTIONS[nextSubj][0] ?? '');
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {MCQ_SUBJECTS.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                    {getSubjectMeta(subj).isPriorityWeakArea ? ' (Priority)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Topic *
              </label>
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g., Closures & Event Loop"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Difficulty
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as 'Mixed' | McqDifficulty)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="Mixed">Mixed (Interview realistic)</option>
                <option value="Easy">Easy</option>
                <option value="Medium">Medium</option>
                <option value="Hard">Hard</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">
              Quick topics:
            </span>
            {TOPIC_SUGGESTIONS[subject].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setTopic(preset)}
                className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                  topic === preset
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {loading ? `Generating 10 ${subject} MCQs...` : `Generate 10 MCQs on "${topic || subject}"`}
          </button>
        </form>
      </Card>

      {/* Preview Generated Batch */}
      {drafts.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Preview Generated Questions ({selectedIndices.size}/{drafts.length} selected)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Uncheck any question you want to skip before saving to your bank.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelectedIndices(
                    selectedIndices.size === drafts.length
                      ? new Set()
                      : new Set(drafts.map((_, i) => i))
                  )
                }
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                {selectedIndices.size === drafts.length ? 'Deselect All' : 'Select All'}
              </button>
              <button
                type="button"
                onClick={handleSaveSelected}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <Save className="w-3.5 h-3.5" />
                Save to My Bank ({selectedIndices.size})
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {drafts.map((d, idx) => {
              const checked = selectedIndices.has(idx);
              return (
                <Card
                  key={idx}
                  padding="md"
                  className={checked ? '' : 'opacity-50'}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => toggleIndex(idx)}
                      aria-label={`Select question ${idx + 1}`}
                      className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5" />}
                    </button>

                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          #{idx + 1}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{d.topic}</span>
                        <span aria-hidden="true">·</span>
                        <span>{d.difficulty}</span>
                      </div>

                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 whitespace-pre-wrap">
                        {d.question}
                      </p>

                      <ul className="space-y-1 text-xs">
                        {d.options.map((opt, oIdx) => (
                          <li
                            key={oIdx}
                            className={
                              oIdx === d.correctIndex
                                ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-600 dark:text-slate-400'
                            }
                          >
                            {OPTION_LETTERS[oIdx]}. {opt}
                            {oIdx === d.correctIndex ? ' (Correct)' : ''}
                          </li>
                        ))}
                      </ul>

                      <p className="text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800 leading-relaxed">
                        {d.explanation}
                      </p>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
