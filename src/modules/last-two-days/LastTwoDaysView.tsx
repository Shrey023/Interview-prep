import React, { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageSquare,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Card,
  ConfirmDialog,
  MarkdownView,
  Modal,
  ProgressBar,
  Tabs,
  Timer,
  useToast,
} from '../../components';
import { usePrepOS } from '../../core/store';
import type { ModuleViewProps } from '../../core/types';
import { generateGeminiText } from '../../lib/gemini';
import {
  createInitialLastTwoDaysSlice,
  DAY_1_BLOCKS,
  DAY_2_BLOCKS,
  DO_NOT_DO_RULES,
} from './storage';
import type {
  LastTwoDaysSlice,
  SprintBlock,
  SprintChecklistItem,
  SprintDay,
  SprintInterviewQa,
} from './types';

function estimateSeconds(text: string): number {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return Math.round((words / 130) * 60);
}

export function LastTwoDaysView({ moduleId }: ModuleViewProps) {
  const { getModuleSlice, setModuleSlice } = usePrepOS();
  const { showToast } = useToast();

  const slice = getModuleSlice<LastTwoDaysSlice>(
    moduleId,
    createInitialLastTwoDaysSlice()
  );
  const items = slice?.items ?? [];
  const qaList = slice?.qaList ?? [];
  const metrics =
    slice?.metricsSnapshot ?? createInitialLastTwoDaysSlice().metricsSnapshot;

  const [activeTab, setActiveTab] = useState<'day1' | 'day2' | 'pitch' | 'qa'>('day1');
  const [expandedNoteIds, setExpandedNoteIds] = useState<Record<string, boolean>>({});
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  // Add custom checklist item modal
  const [addItemBlock, setAddItemBlock] = useState<SprintBlock | null>(null);
  const [newItemText, setNewItemText] = useState('');

  // Add custom Q&A modal
  const [addQaOpen, setAddQaOpen] = useState(false);
  const [newQaQuestion, setNewQaQuestion] = useState('');
  const [newQaHint, setNewQaHint] = useState('');

  // AI coaching loading states
  const [pitchLoading, setPitchLoading] = useState(false);
  const [qaLoadingId, setQaLoadingId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const day1 = items.filter((i) => i.day === 'day1');
    const day2 = items.filter((i) => i.day === 'day2');
    const day1Done = day1.filter((i) => i.done).length;
    const day2Done = day2.filter((i) => i.done).length;
    const qaReady = qaList.filter((q) => q.ready).length;
    return {
      total: items.length,
      done: day1Done + day2Done,
      day1Total: day1.length,
      day1Done,
      day2Total: day2.length,
      day2Done,
      qaReady,
      qaTotal: qaList.length,
    };
  }, [items, qaList]);

  const updateSlice = (updater: (prev: LastTwoDaysSlice) => LastTwoDaysSlice) => {
    setModuleSlice<LastTwoDaysSlice>(moduleId, (prev) =>
      updater(prev ?? createInitialLastTwoDaysSlice())
    );
  };

  const toggleItem = (id: string) => {
    updateSlice((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      ),
    }));
  };

  const updateItemNote = (id: string, note: string) => {
    updateSlice((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? { ...item, note } : item)),
    }));
  };

  const deleteCustomItem = (id: string) => {
    updateSlice((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== id),
    }));
  };

  const handleAddChecklistItem = () => {
    if (!addItemBlock || !newItemText.trim()) return;
    const day: SprintDay = addItemBlock.startsWith('Day 1') ? 'day1' : 'day2';
    const created: SprintChecklistItem = {
      id: `custom-${Date.now().toString(36)}`,
      day,
      block: addItemBlock,
      text: newItemText.trim(),
      done: false,
      note: '',
      isCustom: true,
    };
    updateSlice((prev) => ({
      ...prev,
      items: [...prev.items, created],
    }));
    setNewItemText('');
    setAddItemBlock(null);
    showToast('Added checklist item.', { variant: 'success' });
  };

  const handleResetProgress = () => {
    updateSlice((prev) => ({
      ...prev,
      items: prev.items.map((i) => ({ ...i, done: false })),
      qaList: prev.qaList.map((q) => ({ ...q, ready: false })),
    }));
    setResetConfirmOpen(false);
    showToast('Checklist progress reset (your notes and drafted answers were kept).', {
      variant: 'info',
    });
  };

  const handlePolishPitch = async () => {
    if (!slice.pitch60s.trim()) {
      showToast('Write a rough 60-second pitch draft first.', { variant: 'info' });
      return;
    }
    setPitchLoading(true);
    try {
      const md = await generateGeminiText({
        prompt: [
          `Polish this 60-second technical project pitch (~125–140 words) covering: problem, approach, real result, and what I'd improve.`,
          metrics.evalSummary ? `Measured eval notes: ${metrics.evalSummary}` : '',
          metrics.avgCostPerDiagnosis
            ? `Avg cost/diagnosis: ${metrics.avgCostPerDiagnosis}`
            : '',
          metrics.p95Latency ? `p95 latency: ${metrics.p95Latency}` : '',
          ``,
          `Draft Pitch:\n${slice.pitch60s.trim()}`,
          ``,
          `Return concise Markdown with:`,
          `## Crisp 60-Second Spoken Pitch`,
          `## Strongest Metric / Credibility Hook`,
          `## What to Trim (Keep it Natural, Not Overclaimed)`,
        ]
          .filter(Boolean)
          .join('\n'),
        systemInstruction:
          'You are a pragmatic staff engineer coaching a candidate to deliver a calm, honest, high-signal 60-second project pitch. Never invent or round up metrics.',
      });
      updateSlice((prev) => ({ ...prev, pitchAiFeedback: md }));
      showToast('60-second pitch feedback ready.', { variant: 'success' });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not polish pitch right now.';
      showToast(msg, {
        variant: 'error',
        action: { label: 'Retry', onClick: () => void handlePolishPitch() },
      });
    } finally {
      setPitchLoading(false);
    }
  };

  const handleCoachQa = async (qa: SprintInterviewQa) => {
    if (!qa.answer.trim()) {
      showToast('Draft your answer in your own words first so Gemini can tighten it.', {
        variant: 'info',
      });
      return;
    }
    setQaLoadingId(qa.id);
    try {
      const md = await generateGeminiText({
        prompt: [
          `Review this candidate's answer to a likely project deep-dive interview question.`,
          `Question: "${qa.question}"`,
          `Key signal expected: ${qa.hint}`,
          `Candidate Draft Answer:\n${qa.answer.trim()}`,
          ``,
          `Respond in concise Markdown with:`,
          `## Verdict & Missing Technical/Tradeoff Points`,
          `## Sharper 45-Second Spoken Version`,
        ].join('\n'),
        systemInstruction:
          'You are a senior systems & AI interviewer. Keep answers grounded, honest about tradeoffs/limitations, and crisp to speak aloud.',
      });
      updateSlice((prev) => ({
        ...prev,
        qaList: prev.qaList.map((item) =>
          item.id === qa.id ? { ...item, aiFeedback: md } : item
        ),
      }));
      showToast('Interview answer feedback ready.', { variant: 'success' });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not coach this answer.';
      showToast(msg, {
        variant: 'error',
        action: { label: 'Retry', onClick: () => void handleCoachQa(qa) },
      });
    } finally {
      setQaLoadingId(null);
    }
  };

  const handleAddCustomQa = () => {
    if (!newQaQuestion.trim()) {
      showToast('Enter a question.', { variant: 'error' });
      return;
    }
    const created: SprintInterviewQa = {
      id: `qa-custom-${Date.now().toString(36)}`,
      question: newQaQuestion.trim(),
      hint: newQaHint.trim() || 'Answer concisely with real tradeoffs and numbers.',
      answer: '',
      ready: false,
    };
    updateSlice((prev) => ({
      ...prev,
      qaList: [...prev.qaList, created],
    }));
    setNewQaQuestion('');
    setNewQaHint('');
    setAddQaOpen(false);
    showToast('Added interview question.', { variant: 'success' });
  };

  const renderBlocks = (blocks: SprintBlock[]) => (
    <div className="space-y-5">
      {blocks.map((block) => {
        const blockItems = items.filter((i) => i.block === block);
        const blockDone = blockItems.filter((i) => i.done).length;
        return (
          <Card key={block} padding="md" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {block}
              </h2>
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {blockDone}/{blockItems.length}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAddItemBlock(block);
                    setNewItemText('');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {blockItems.map((item) => {
                const noteOpen = Boolean(expandedNoteIds[item.id] || item.note);
                return (
                  <div key={item.id} className="py-3 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => toggleItem(item.id)}
                        className="flex items-start gap-3 text-left flex-1 min-w-0"
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                            item.done
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {item.done && <Check className="w-3 h-3" />}
                        </span>
                        <span
                          className={`text-sm leading-relaxed ${
                            item.done
                              ? 'line-through text-slate-400'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {item.text}
                        </span>
                      </button>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedNoteIds((prev) => ({
                              ...prev,
                              [item.id]: !noteOpen,
                            }))
                          }
                          className="text-xs text-slate-400 hover:text-blue-600 dark:hover:text-blue-400"
                        >
                          {noteOpen ? 'Hide note' : 'Note'}
                        </button>
                        {item.isCustom && (
                          <button
                            type="button"
                            onClick={() => deleteCustomItem(item.id)}
                            aria-label="Delete custom checklist item"
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {noteOpen && (
                      <div className="pl-7">
                        <input
                          type="text"
                          value={item.note}
                          onChange={(e) => updateItemNote(item.id, e.target.value)}
                          placeholder="Record results, file path, URL, or edge cases verified..."
                          className="w-full px-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Last 2-Day Interview Prep
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Day 1 makes it solid (freeze, harden, secure, deploy) and Day 2 makes it presentable (README, demo, resume, and rehearsal). No new features.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setResetConfirmOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Checks
        </button>
      </div>

      {/* Progress + Feature Freeze Guardrails */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card padding="md" className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ProgressBar
              label="Day 1 · Freeze & Harden"
              value={stats.day1Done}
              max={stats.day1Total}
              barColorClass="bg-blue-600"
            />
            <ProgressBar
              label="Day 2 · Package & Rehearse"
              value={stats.day2Done}
              max={stats.day2Total}
              barColorClass="bg-emerald-600"
            />
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                Avg Cost / Diagnosis
              </label>
              <input
                type="text"
                value={metrics.avgCostPerDiagnosis}
                onChange={(e) =>
                  updateSlice((prev) => ({
                    ...prev,
                    metricsSnapshot: {
                      ...prev.metricsSnapshot,
                      avgCostPerDiagnosis: e.target.value,
                    },
                  }))
                }
                placeholder="e.g., $0.0042 / run"
                className="w-full px-2.5 py-1.5 font-mono rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                p95 Latency
              </label>
              <input
                type="text"
                value={metrics.p95Latency}
                onChange={(e) =>
                  updateSlice((prev) => ({
                    ...prev,
                    metricsSnapshot: {
                      ...prev.metricsSnapshot,
                      p95Latency: e.target.value,
                    },
                  }))
                }
                placeholder="e.g., 3.4s"
                className="w-full px-2.5 py-1.5 font-mono rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                Locked Eval Summary (unrounded)
              </label>
              <input
                type="text"
                value={metrics.evalSummary}
                onChange={(e) =>
                  updateSlice((prev) => ({
                    ...prev,
                    metricsSnapshot: {
                      ...prev.metricsSnapshot,
                      evalSummary: e.target.value,
                    },
                  }))
                }
                placeholder="LLM 62% → +Tools 78% → +RAG 86%"
                className="w-full px-2.5 py-1.5 font-mono rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="flex items-center gap-2">
              <input
                type="url"
                value={metrics.liveUrl}
                onChange={(e) =>
                  updateSlice((prev) => ({
                    ...prev,
                    metricsSnapshot: {
                      ...prev.metricsSnapshot,
                      liveUrl: e.target.value,
                    },
                  }))
                }
                placeholder="Live demo URL (verify in last hour)"
                className="flex-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              {metrics.liveUrl && /^https?:\/\//i.test(metrics.liveUrl) && (
                <a
                  href={metrics.liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open live demo link"
                  className="p-1.5 text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="url"
                value={metrics.repoUrl}
                onChange={(e) =>
                  updateSlice((prev) => ({
                    ...prev,
                    metricsSnapshot: {
                      ...prev.metricsSnapshot,
                      repoUrl: e.target.value,
                    },
                  }))
                }
                placeholder="GitHub repo URL (verify public + no secrets)"
                className="flex-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              {metrics.repoUrl && /^https?:\/\//i.test(metrics.repoUrl) && (
                <a
                  href={metrics.repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open GitHub repo link"
                  className="p-1.5 text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </div>
        </Card>

        {/* Strict Do-Not-Do Guardrails */}
        <Card
          padding="md"
          className="lg:col-span-5 border-rose-200/80 dark:border-rose-900/50 bg-rose-50/30 dark:bg-rose-950/15 space-y-3"
        >
          <div className="flex items-center gap-2">
            <Ban className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            <h2 className="text-sm font-semibold text-rose-800 dark:text-rose-300">
              Don&apos;t Do in These 2 Days
            </h2>
          </div>
          <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
            {DO_NOT_DO_RULES.map((rule) => (
              <li key={rule} className="flex items-start gap-2">
                <span className="text-rose-500 font-bold" aria-hidden="true">
                  ×
                </span>
                <span>{rule}</span>
              </li>
            ))}
          </ul>
          <p className="pt-2 border-t border-rose-200/60 dark:border-rose-900/40 text-[11px] text-slate-500 dark:text-slate-400">
            Reminder: Anything unfinished goes cleanly under <strong>Future work</strong> in the README.
          </p>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs
        variant="underline"
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as 'day1' | 'day2' | 'pitch' | 'qa')}
        tabs={[
          { id: 'day1', label: 'Day 1: Freeze & Harden', count: stats.day1Total },
          { id: 'day2', label: 'Day 2: Package & Rehearse', count: stats.day2Total },
          { id: 'pitch', label: 'Pitch & 5-Min Walkthrough' },
          {
            id: 'qa',
            label: 'Likely Interview Q&As',
            count: stats.qaTotal,
          },
        ]}
      />

      {/* TAB 1: DAY 1 */}
      {activeTab === 'day1' && renderBlocks(DAY_1_BLOCKS)}

      {/* TAB 2: DAY 2 */}
      {activeTab === 'day2' && renderBlocks(DAY_2_BLOCKS)}

      {/* TAB 3: PITCH & WALKTHROUGH */}
      {activeTab === 'pitch' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 60-Second Pitch */}
            <Card padding="md" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    60-Second Pitch
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Problem → Approach → Real Result → What you&apos;d improve.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  ~{estimateSeconds(slice.pitch60s)}s aloud
                </span>
              </div>

              <Timer mode="countdown" initialSeconds={60} label="60s Pitch" />

              <textarea
                rows={7}
                value={slice.pitch60s}
                onChange={(e) =>
                  updateSlice((prev) => ({ ...prev, pitch60s: e.target.value }))
                }
                placeholder="Write your 60-second pitch in your own words: the problem, your Express + agent + Roboflow + RAG + safety approach, your real eval numbers, and what you'd improve next..."
                className="w-full p-3 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600"
              />

              <button
                type="button"
                onClick={() => void handlePolishPitch()}
                disabled={pitchLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
              >
                {pitchLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {pitchLoading ? 'Polishing pitch...' : 'Polish 60s Pitch with Gemini'}
              </button>

              {slice.pitchAiFeedback && (
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                  <MarkdownView content={slice.pitchAiFeedback} />
                </div>
              )}
            </Card>

            {/* 5-Minute Walkthrough */}
            <Card padding="md" className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  5-Minute Architecture Walkthrough
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Practice drawing the diagram from memory: Client → Express → Agent Loop → Tools (Roboflow, RAG, APIs) → LLM → Safety Layer.
                </p>
              </div>

              <Timer mode="countdown" initialSeconds={300} label="5m Walkthrough" />

              <textarea
                rows={7}
                value={slice.walkthrough5m}
                onChange={(e) =>
                  updateSlice((prev) => ({
                    ...prev,
                    walkthrough5m: e.target.value,
                  }))
                }
                placeholder="Outline your 5-minute narration step-by-step: request flow, tool routing, safety guardrails, fallback on Roboflow/LLM outage, and latency/cost numbers..."
                className="w-full p-3 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-600"
              />

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Known Limitations (Know These Cold)
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Saying &ldquo;it&apos;s weak on leaks and fine cracks, and here&apos;s how I&apos;d fix it&rdquo; lands much better than overclaiming.
                </p>
                <textarea
                  rows={3}
                  value={slice.knownLimitations}
                  onChange={(e) =>
                    updateSlice((prev) => ({
                      ...prev,
                      knownLimitations: e.target.value,
                    }))
                  }
                  className="w-full p-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 4: LIKELY INTERVIEW Q&As */}
      {activeTab === 'qa' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Prepared:{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                {stats.qaReady}/{stats.qaTotal}
              </strong>{' '}
              questions ready in your own words.
            </p>
            <button
              type="button"
              onClick={() => setAddQaOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Question
            </button>
          </div>

          <div className="space-y-4">
            {qaList.map((qa, idx) => (
              <Card key={qa.id} padding="md" className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <MessageSquare className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span className="font-mono">Q{idx + 1}</span>
                      {qa.ready && (
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          · Ready
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {qa.question}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {qa.hint}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      updateSlice((prev) => ({
                        ...prev,
                        qaList: prev.qaList.map((item) =>
                          item.id === qa.id
                            ? { ...item, ready: !item.ready }
                            : item
                        ),
                      }))
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors shrink-0 ${
                      qa.ready
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-500'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {qa.ready ? 'Confident' : 'Mark Ready'}
                  </button>
                </div>

                <textarea
                  rows={3}
                  value={qa.answer}
                  onChange={(e) =>
                    updateSlice((prev) => ({
                      ...prev,
                      qaList: prev.qaList.map((item) =>
                        item.id === qa.id
                          ? { ...item, answer: e.target.value }
                          : item
                      ),
                    }))
                  }
                  placeholder="Write your concise spoken answer in your own words..."
                  className="w-full p-3 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    ~{estimateSeconds(qa.answer)}s aloud
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCoachQa(qa)}
                    disabled={qaLoadingId === qa.id}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-60"
                  >
                    {qaLoadingId === qa.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {qaLoadingId === qa.id
                      ? 'Coaching answer...'
                      : 'Tighten Answer with Gemini'}
                  </button>
                </div>

                {qa.aiFeedback && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                    <MarkdownView content={qa.aiFeedback} />
                  </div>
                )}
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Add Checklist Item Modal */}
      <Modal
        open={Boolean(addItemBlock)}
        onClose={() => setAddItemBlock(null)}
        title="Add Checklist Item"
        subtitle={addItemBlock ?? undefined}
        footer={
          <>
            <button
              type="button"
              onClick={() => setAddItemBlock(null)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAddChecklistItem}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              Add Item
            </button>
          </>
        }
      >
        <textarea
          rows={3}
          value={newItemText}
          onChange={(e) => setNewItemText(e.target.value)}
          placeholder="Describe the verification or rehearsal step..."
          className="w-full p-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
        />
      </Modal>

      {/* Add Custom Q&A Modal */}
      <Modal
        open={addQaOpen}
        onClose={() => setAddQaOpen(false)}
        title="Add Likely Interview Question"
        footer={
          <>
            <button
              type="button"
              onClick={() => setAddQaOpen(false)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAddCustomQa}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              Add Question
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Question *
            </label>
            <input
              type="text"
              value={newQaQuestion}
              onChange={(e) => setNewQaQuestion(e.target.value)}
              placeholder="e.g., How would you scale this to 10,000 daily diagnoses?"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Key Point / Hint (optional)
            </label>
            <input
              type="text"
              value={newQaHint}
              onChange={(e) => setNewQaHint(e.target.value)}
              placeholder="e.g., Caching, async queues, model routing, cost guardrails"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset all checklist checkboxes?"
        description="This unchecks Day 1, Day 2, and Q&A readiness toggles so you can reuse the sprint. Your notes, metrics, and drafted answers are preserved."
        confirmLabel="Reset Checks"
        onConfirm={handleResetProgress}
        onClose={() => setResetConfirmOpen(false)}
      />
    </div>
  );
}
