import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Copy,
  ExternalLink,
  Lightbulb,
  Loader2,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import { MarkdownView, Modal, Tabs, useToast } from '../../components';
import { buildChatGptUrl, copyToClipboard } from '../../lib/prompts';
import {
  buildDsaInterviewerPrompt,
  explainDsaOptimalApproach,
  generateDsaHintLadder,
} from './geminiDsa';
import { getDefaultDsaProgress } from './storage';
import type { DsaProblem, DsaProblemProgress, DsaStatus } from './types';

export interface DsaDetailModalProps {
  problem: DsaProblem | null;
  progress: DsaProblemProgress | undefined;
  onClose: () => void;
  onStatusChange: (problemId: string, nextStatus: DsaStatus) => void;
  onUpdateProgress: (
    problemId: string,
    patch: Partial<DsaProblemProgress>
  ) => void;
  onMarkRevised: (problemId: string) => void;
}

export function DsaDetailModal({
  problem,
  progress,
  onClose,
  onStatusChange,
  onUpdateProgress,
  onMarkRevised,
}: DsaDetailModalProps) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<'notes' | 'hints' | 'explain'>('notes');
  const [editingNotes, setEditingNotes] = useState(true);

  // Hint ladder state (per open problem)
  const [hints, setHints] = useState<[string, string, string] | null>(null);
  const [revealedHints, setRevealedHints] = useState(0);
  const [loadingHints, setLoadingHints] = useState(false);

  // Optimal explanation state
  const [language, setLanguage] = useState<'JavaScript' | 'C++'>('JavaScript');
  const [explanations, setExplanations] = useState<Partial<Record<'JavaScript' | 'C++', string>>>({});
  const [loadingExplain, setLoadingExplain] = useState(false);

  useEffect(() => {
    setHints(null);
    setRevealedHints(0);
    setExplanations({});
    setActiveTab('notes');
  }, [problem?.id]);

  if (!problem) return null;
  const prog = progress ?? getDefaultDsaProgress();
  const interviewerPrompt = buildDsaInterviewerPrompt(problem);
  const chatGpt = buildChatGptUrl(interviewerPrompt);

  const handleLoadHints = async () => {
    setLoadingHints(true);
    try {
      const res = await generateDsaHintLadder(problem);
      setHints(res.hints);
      setRevealedHints(1);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch hint ladder.';
      showToast(msg, {
        variant: 'error',
        action: { label: 'Retry', onClick: () => void handleLoadHints() },
      });
    } finally {
      setLoadingHints(false);
    }
  };

  const handleExplain = async (lang: 'JavaScript' | 'C++') => {
    setLanguage(lang);
    setLoadingExplain(true);
    try {
      const md = await explainDsaOptimalApproach(problem, lang);
      setExplanations((prev) => ({ ...prev, [lang]: md }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate explanation.';
      showToast(msg, {
        variant: 'error',
        action: { label: 'Retry', onClick: () => void handleExplain(lang) },
      });
    } finally {
      setLoadingExplain(false);
    }
  };

  const currentExplanation = explanations[language];

  return (
    <Modal
      open={Boolean(problem)}
      onClose={onClose}
      title={`${problem.lc ? `#${problem.lc} ` : ''}${problem.title}`}
      subtitle={`${problem.topic} · ${problem.difficulty} · ${problem.list}${problem.family ? ` · Family: ${problem.family}` : ''}`}
      size="xl"
    >
      <div className="space-y-5">
        {/* Pattern + quick actions */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="space-y-1 text-xs">
            {problem.pattern && (
              <p className="text-slate-700 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Pattern:{' '}
                </span>
                {problem.pattern}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 text-slate-500 dark:text-slate-400 tabular-nums">
              <span>Attempts: {prog.attempts}</span>
              <span aria-hidden="true">·</span>
              <span>
                Last solved: {prog.lastSolved ? prog.lastSolved.slice(0, 10) : 'Never'}
              </span>
              {prog.nextRevisionAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Next revision: {prog.nextRevisionAt.slice(0, 10)}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={problem.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open on LeetCode
            </a>

            {chatGpt.url ? (
              <a
                href={chatGpt.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Practice with AI interviewer
              </a>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  await copyToClipboard(interviewerPrompt);
                  showToast('Interviewer prompt copied to clipboard for ChatGPT.', {
                    variant: 'info',
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Copy className="w-3.5 h-3.5" />
                Practice with AI interviewer
              </button>
            )}
          </div>
        </div>

        {/* Status, Attempts, Bookmark, Revision controls */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Status
            </label>
            <select
              value={prog.status}
              onChange={(e) => onStatusChange(problem.id, e.target.value as DsaStatus)}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="todo">To-do</option>
              <option value="attempted">Attempted</option>
              <option value="solved">Solved</option>
              <option value="revisit">Revisit</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-600 dark:text-slate-400">Attempts:</span>
            <button
              type="button"
              onClick={() =>
                onUpdateProgress(problem.id, {
                  attempts: Math.max(0, prog.attempts - 1),
                })
              }
              className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              -
            </button>
            <span className="font-mono tabular-nums w-6 text-center text-slate-900 dark:text-slate-100">
              {prog.attempts}
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateProgress(problem.id, { attempts: prog.attempts + 1 })
              }
              className="w-6 h-6 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              +
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              onUpdateProgress(problem.id, { bookmarked: !prog.bookmarked })
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
              prog.bookmarked
                ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${prog.bookmarked ? 'fill-current' : ''}`} />
            {prog.bookmarked ? 'Bookmarked' : 'Bookmark'}
          </button>

          {(prog.status === 'solved' || prog.status === 'revisit') && (
            <button
              type="button"
              onClick={() => {
                onMarkRevised(problem.id);
                showToast('Marked revised — scheduled next spaced-revision interval.', {
                  variant: 'success',
                });
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-emerald-600/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Mark Revised Today
            </button>
          )}
        </div>

        {/* Detail Tabs */}
        <Tabs
          variant="underline"
          activeTab={activeTab}
          onChange={(id) => setActiveTab(id as 'notes' | 'hints' | 'explain')}
          tabs={[
            { id: 'notes', label: 'My Notes' },
            { id: 'hints', label: 'Gemini Hint Ladder' },
            { id: 'explain', label: 'Optimal Approach (JS / C++)' },
          ]}
        />

        {activeTab === 'notes' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Record your approach, mistakes, edge cases, and complexity notes in Markdown.
              </span>
              <button
                type="button"
                onClick={() => setEditingNotes((v) => !v)}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                {editingNotes ? 'Preview' : 'Edit'}
              </button>
            </div>
            {editingNotes ? (
              <textarea
                rows={8}
                value={prog.notes}
                onChange={(e) => onUpdateProgress(problem.id, { notes: e.target.value })}
                placeholder="Key insight, bug I hit, time/space complexity..."
                className="w-full p-3 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            ) : (
              <div className="min-h-[160px] p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50">
                <MarkdownView
                  content={prog.notes}
                  emptyText="No notes yet. Click Edit to write down your intuition."
                />
              </div>
            )}
          </div>
        )}

        {activeTab === 'hints' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Get 3 progressive hints without spoilers — reveal one hint at a time when you feel stuck.
            </p>

            {!hints ? (
              <button
                type="button"
                disabled={loadingHints}
                onClick={() => void handleLoadHints()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
              >
                {loadingHints ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Lightbulb className="w-3.5 h-3.5" />
                )}
                {loadingHints ? 'Building Hint Ladder...' : 'Generate 3-Step Hint Ladder'}
              </button>
            ) : (
              <div className="space-y-3">
                {hints.slice(0, revealedHints).map((hint, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5"
                  >
                    <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 mb-1">
                      Hint {idx + 1} of 3
                    </p>
                    <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                      {hint}
                    </p>
                  </div>
                ))}

                {revealedHints < 3 && (
                  <button
                    type="button"
                    onClick={() => setRevealedHints((r) => Math.min(3, r + 1))}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Reveal Hint {revealedHints + 1} of 3
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'explain' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(['JavaScript', 'C++'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      language === lang
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={loadingExplain}
                onClick={() => void handleExplain(language)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
              >
                {loadingExplain ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {loadingExplain
                  ? `Explaining in ${language}...`
                  : currentExplanation
                    ? `Regenerate ${language} Explanation`
                    : `Explain Optimal Approach in ${language}`}
              </button>
            </div>

            {currentExplanation ? (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 p-4 max-h-[380px] overflow-y-auto">
                <MarkdownView content={currentExplanation} />
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose JavaScript or C++ above and click Explain to get the optimal intuition, clean code, complexity analysis, and language-specific pitfalls.
              </p>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
