import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { Card, MarkdownView, useToast } from '../../components';
import { copyToClipboard } from '../../lib/prompts';
import {
  draftsToClassicQueries,
  generateFiveSqlQuestions,
  reviewSqlQueryWithGemini,
  type GeneratedSqlQuestionDraft,
} from './geminiSql';
import type { SqlClassicQuery } from './types';

interface SqlAiLabPaneProps {
  sampleSchema: string;
  initialReviewContext?: string;
  onSaveGeneratedQueries: (queries: SqlClassicQuery[]) => void;
}

const TOPIC_PRESETS = [
  'Window Functions & Ranking',
  'Gaps and Islands',
  'Self Joins & Anti-Joins',
  'Running Totals & LAG/LEAD',
  'CTEs & NULL Edge Cases',
  'Top-N per Group & Ties',
];

export function SqlAiLabPane({
  sampleSchema,
  initialReviewContext = '',
  onSaveGeneratedQueries,
}: SqlAiLabPaneProps) {
  const { showToast } = useToast();

  // Generator state
  const [topic, setTopic] = useState('Window Functions & Ranking');
  const [genLoading, setGenLoading] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<GeneratedSqlQuestionDraft[]>([]);
  const [selectedIndexes, setSelectedIndexes] = useState<number[]>([]);

  // Query Reviewer state
  const [problemContext, setProblemContext] = useState(initialReviewContext);
  const [userQuery, setUserQuery] = useState('');
  const [showSchema, setShowSchema] = useState(false);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewMarkdown, setReviewMarkdown] = useState('');

  useEffect(() => {
    if (initialReviewContext) {
      setProblemContext(initialReviewContext);
    }
  }, [initialReviewContext]);

  const handleGenerateQuestions = async () => {
    const cleanTopic = topic.trim();
    if (!cleanTopic) {
      showToast('Enter a SQL topic first.', { variant: 'error' });
      return;
    }

    setGenLoading(true);
    setGenError(null);
    try {
      const results = await generateFiveSqlQuestions({
        topic: cleanTopic,
        sampleSchema,
      });
      setDrafts(results);
      setSelectedIndexes(results.map((_, i) => i));
      showToast(`Generated ${results.length} SQL interview questions. Review and save to Classic Queries.`, {
        variant: 'success',
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not generate SQL questions.';
      setGenError(msg);
      showToast(msg, {
        variant: 'error',
        action: { label: 'Retry', onClick: () => void handleGenerateQuestions() },
      });
    } finally {
      setGenLoading(false);
    }
  };

  const toggleDraft = (idx: number) => {
    setSelectedIndexes((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleSaveSelected = () => {
    const picked = drafts.filter((_, idx) => selectedIndexes.includes(idx));
    if (picked.length === 0) {
      showToast('Select at least one generated question to save.', { variant: 'info' });
      return;
    }
    const items = draftsToClassicQueries(picked);
    onSaveGeneratedQueries(items);
    setDrafts([]);
    setSelectedIndexes([]);
    showToast(`Saved ${items.length} SQL questions into Classic Queries.`, {
      variant: 'success',
    });
  };

  const handleReviewQuery = async () => {
    if (!userQuery.trim()) {
      showToast('Paste your SQL query to review.', { variant: 'error' });
      return;
    }

    setReviewLoading(true);
    setReviewError(null);
    try {
      const feedback = await reviewSqlQueryWithGemini({
        query: userQuery,
        problemContext,
        sampleSchema,
      });
      setReviewMarkdown(feedback);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not review your SQL query.';
      setReviewError(msg);
      showToast(msg, {
        variant: 'error',
        action: { label: 'Retry', onClick: () => void handleReviewQuery() },
      });
    } finally {
      setReviewLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Review My Query */}
      <Card padding="md" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Review My SQL Query
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Check correctness, NULL/tie edge cases, and indexing/optimisation opportunities with Gemini.
            </p>
          </div>

          {sampleSchema && (
            <button
              type="button"
              onClick={() => setShowSchema((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline self-start sm:self-auto"
            >
              {showSchema ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  Hide Sample Schema
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  View Sample Schema
                </>
              )}
            </button>
          )}
        </div>

        {showSchema && sampleSchema && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Sample Schema Reference
              </span>
              <button
                type="button"
                onClick={async () => {
                  await copyToClipboard(sampleSchema);
                  showToast('Sample schema copied to clipboard.', { variant: 'success' });
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600"
              >
                <Copy className="w-3 h-3" />
                Copy Schema
              </button>
            </div>
            <pre className="text-xs font-mono text-slate-800 dark:text-slate-200 overflow-x-auto whitespace-pre-wrap">
              {sampleSchema}
            </pre>
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Problem Statement (optional)
            </label>
            <input
              type="text"
              value={problemContext}
              onChange={(e) => setProblemContext(e.target.value)}
              placeholder="e.g., Find the 2nd highest salary per department handling ties and NULLs..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Your SQL Query
            </label>
            <textarea
              rows={7}
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder={`SELECT d.name, e.name, e.salary\nFROM employees e\nJOIN departments d ON e.dept_id = d.id\n...`}
              className="w-full p-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleReviewQuery()}
              disabled={reviewLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
            >
              {reviewLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {reviewLoading ? 'Reviewing query...' : 'Review My Query'}
            </button>

            {reviewError && (
              <button
                type="button"
                onClick={() => void handleReviewQuery()}
                className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry
              </button>
            )}
          </div>
        </div>

        {reviewMarkdown && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <MarkdownView content={reviewMarkdown} />
          </div>
        )}
      </Card>

      {/* Generate 5 New SQL Interview Questions */}
      <Card padding="md" className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Generate 5 New SQL Interview Questions
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Creates 5 structured SQL interview problems with solutions and edge-case notes using your sample schema.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Enter SQL topic (e.g., Window Functions, Self Joins, Retention Cohorts)"
            className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="button"
            onClick={() => void handleGenerateQuestions()}
            disabled={genLoading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60 whitespace-nowrap"
          >
            {genLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {genLoading ? 'Generating 5 questions...' : 'Generate 5 Questions'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {TOPIC_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setTopic(preset)}
              className="px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
            >
              {preset}
            </button>
          ))}
        </div>

        {genError && (
          <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 flex items-center justify-between gap-3">
            <p className="text-xs text-red-700 dark:text-red-300">{genError}</p>
            <button
              type="button"
              onClick={() => void handleGenerateQuestions()}
              className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-300 hover:underline shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry
            </button>
          </div>
        )}

        {drafts.length > 0 && (
          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Preview ({selectedIndexes.length} of {drafts.length} selected)
              </p>
              <button
                type="button"
                onClick={handleSaveSelected}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Selected to Classic Queries
              </button>
            </div>

            <div className="space-y-3">
              {drafts.map((d, idx) => {
                const checked = selectedIndexes.includes(idx);
                return (
                  <div
                    key={`${d.title}-${idx}`}
                    className={`p-3.5 rounded-lg border transition-colors space-y-2 ${
                      checked
                        ? 'border-blue-500/60 bg-blue-50/30 dark:bg-blue-950/20'
                        : 'border-slate-200 dark:border-slate-800 opacity-70'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleDraft(idx)}
                        aria-label={`Select ${d.title}`}
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </button>
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {d.title}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="font-medium text-slate-600 dark:text-slate-400">
                            {d.difficulty}
                          </span>
                          {d.concepts.length > 0 && (
                            <>
                              <span className="text-slate-400">·</span>
                              <span className="text-slate-500 dark:text-slate-400">
                                {d.concepts.join(', ')}
                              </span>
                            </>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300">
                          {d.question}
                        </p>
                        <pre className="p-2.5 rounded-md bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto whitespace-pre-wrap">
                          {d.solution}
                        </pre>
                        {d.note && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Note: {d.note}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
