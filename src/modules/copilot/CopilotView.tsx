import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Card,
  ConfirmDialog,
  MarkdownView,
  useToast,
} from '../../components';
import { usePrepOS } from '../../core/store';
import type { ModuleViewProps } from '../../core/types';
import type { NotesSlice } from '../notes/types';
import {
  addDaysToDateKey,
  createInitialPlannerSlice,
  getLocalDateKey,
} from '../planner/storage';
import type { PlannerSlice, PlannerTask } from '../planner/types';
import type { ResourcesSlice } from '../resources/types';
import { askPrepOsCopilot } from './geminiCopilot';
import {
  buildLiveCopilotContext,
  COPILOT_QUICK_PROMPTS,
  createInitialCopilotSlice,
} from './storage';
import type {
  CopilotMessage,
  CopilotSlice,
  CopilotSuggestedAction,
} from './types';

export function CopilotView({ moduleId }: ModuleViewProps) {
  const {
    state,
    enabledModules,
    navigate,
    getModuleSlice,
    setModuleSlice,
    addFeatureIdea,
    createCustomTracker,
  } = usePrepOS();
  const { showToast } = useToast();

  const slice = getModuleSlice<CopilotSlice>(moduleId, createInitialCopilotSlice());
  const messages = slice?.messages ?? [];

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [showContext, setShowContext] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const liveContext = useMemo(
    () => buildLiveCopilotContext(enabledModules, state),
    [enabledModules, state]
  );

  const enabledRoutes = useMemo(
    () => new Set(enabledModules.map((m) => m.route)),
    [enabledModules]
  );

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    const userMsg: CopilotMessage = {
      id: `msg-u-${Date.now().toString(36)}`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setModuleSlice<CopilotSlice>(moduleId, { messages: nextHistory });
    setInput('');
    setLoading(true);
    setLastFailedPrompt(null);

    try {
      const response = await askPrepOsCopilot({
        userMessage: trimmed,
        history: messages,
        contextSnapshot: liveContext,
        enabledRoutes,
      });

      const assistantMsg: CopilotMessage = {
        id: `msg-a-${Date.now().toString(36)}`,
        role: 'assistant',
        text: response.replyMarkdown,
        actions: response.actions,
        createdAt: new Date().toISOString(),
      };

      setModuleSlice<CopilotSlice>(moduleId, (prev) => ({
        messages: [...(prev?.messages ?? nextHistory), assistantMsg],
      }));

      setTimeout(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Copilot could not respond right now.';
      setLastFailedPrompt(trimmed);
      showToast(msg, {
        variant: 'error',
        action: { label: 'Retry', onClick: () => void sendPrompt(trimmed) },
      });
    } finally {
      setLoading(false);
    }
  };

  const markActionApplied = (messageId: string, actionId: string) => {
    setModuleSlice<CopilotSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialCopilotSlice();
      return {
        messages: base.messages.map((m) =>
          m.id === messageId
            ? {
                ...m,
                actions: m.actions?.map((a) =>
                  a.id === actionId ? { ...a, applied: true } : a
                ),
              }
            : m
        ),
      };
    });
  };

  const handleApplyAction = (messageId: string, action: CopilotSuggestedAction) => {
    if (action.applied && action.type !== 'navigate') return;

    const now = new Date().toISOString();

    if (action.type === 'navigate' && action.route) {
      navigate(action.route);
      return;
    }

    if (action.type === 'add_planner_tasks' && action.tasks?.length) {
      const today = getLocalDateKey();
      const newTasks: PlannerTask[] = action.tasks.map((t, idx) => ({
        id: `cop-task-${Date.now().toString(36)}-${idx}`,
        title: t.title,
        date: addDaysToDateKey(today, t.dayOffset),
        category: t.category,
        priority: t.priority,
        estimatedMinutes: t.estimatedMinutes,
        done: false,
        completedAt: null,
        createdAt: now,
      }));
      setModuleSlice<PlannerSlice>('planner', (prev) => {
        const base = prev ?? createInitialPlannerSlice();
        return { ...base, tasks: [...newTasks, ...base.tasks] };
      });
      markActionApplied(messageId, action.id);
      showToast(`Added ${newTasks.length} task(s) to Study Planner.`, {
        variant: 'success',
      });
      return;
    }

    if (action.type === 'add_note' && action.noteTitle && action.noteContent) {
      setModuleSlice<NotesSlice>('notes', (prev) => {
        const items = prev?.items ?? [];
        return {
          items: [
            {
              id: `cop-note-${Date.now().toString(36)}`,
              title: action.noteTitle!,
              content: action.noteContent!,
              subject: action.noteSubject ?? 'General',
              tags: ['copilot'],
              pinned: false,
              isCheatSheet: Boolean(action.noteIsCheatSheet ?? true),
              createdAt: now,
              updatedAt: now,
            },
            ...items,
          ],
        };
      });
      markActionApplied(messageId, action.id);
      showToast(`Saved "${action.noteTitle}" in Notes & Cheat Sheets.`, {
        variant: 'success',
      });
      return;
    }

    if (action.type === 'add_resource' && action.resourceTitle && action.resourceUrl) {
      setModuleSlice<ResourcesSlice>('resources', (prev) => {
        const items = prev?.items ?? [];
        return {
          items: [
            {
              id: `cop-res-${Date.now().toString(36)}`,
              title: action.resourceTitle!,
              url: action.resourceUrl!,
              category: action.resourceCategory ?? 'Core CS (OS, DBMS, CN, OOP)',
              tags: ['copilot'],
              status: 'todo',
              notes: action.resourceNotes ?? '',
              createdAt: now,
              updatedAt: now,
            },
            ...items,
          ],
        };
      });
      markActionApplied(messageId, action.id);
      showToast(`Added "${action.resourceTitle}" to Resource Hub.`, {
        variant: 'success',
      });
      return;
    }

    if (action.type === 'add_feature_idea' && action.ideaTitle) {
      addFeatureIdea({
        title: action.ideaTitle,
        description: action.ideaDescription ?? '',
        priority: action.ideaPriority ?? 'medium',
        status: 'idea',
        source: 'copilot',
      });
      markActionApplied(messageId, action.id);
      showToast(`Logged "${action.ideaTitle}" into Feature Ideas.`, {
        variant: 'success',
      });
      return;
    }

    if (action.type === 'create_custom_tracker' && action.trackerName) {
      const tracker = createCustomTracker({
        name: action.trackerName,
        description: action.trackerDescription ?? 'Created via PrepOS Copilot',
        icon: action.trackerIcon ?? 'Table2',
        defaultView: action.trackerView ?? 'table',
        fields: (action.trackerFields ?? []).map((f, idx) => ({
          id: `fld-${Date.now().toString(36)}-${idx}`,
          name: f.name,
          type: f.type,
          options: f.options,
          required: f.required,
        })),
      });
      markActionApplied(messageId, action.id);
      showToast(`Created Custom Tracker "${tracker.name}" and added it to your sidebar.`, {
        variant: 'success',
      });
    }
  };

  const handleClearHistory = () => {
    setModuleSlice<CopilotSlice>(moduleId, { messages: [] });
    setClearConfirmOpen(false);
    showToast('Copilot conversation cleared.', { variant: 'info' });
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            PrepOS Copilot
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Context-aware interview strategist grounded in your enabled modules — suggests plans, cheat sheets, trackers, and next steps with one-click apply.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowContext((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {showContext ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
            What Copilot Sees ({enabledModules.filter((m) => !m.isCoreSettings).length})
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setClearConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-red-600 hover:border-red-300 dark:hover:border-red-900 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Chat
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Context Inspector */}
      {showContext && (
        <Card padding="md" className="space-y-2">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Live Registry Context Snapshot (disabled modules are automatically excluded)
          </p>
          <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-60">
            {JSON.stringify(liveContext, null, 2)}
          </pre>
        </Card>
      )}

      {/* Quick Prompts */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {COPILOT_QUICK_PROMPTS.map((qp) => (
          <button
            key={qp.label}
            type="button"
            disabled={loading}
            onClick={() => void sendPrompt(qp.prompt)}
            className="text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-500/70 transition-colors disabled:opacity-50"
          >
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {qp.label}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
              {qp.prompt}
            </p>
          </button>
        ))}
      </div>

      {/* Conversation Stream */}
      <div className="space-y-4">
        {messages.length === 0 && (
          <Card padding="lg" className="text-center space-y-2">
            <Sparkles className="w-5 h-5 text-blue-600 dark:text-blue-400 mx-auto" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Ask PrepOS Copilot anything about your prep
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Pick one of the quick commands above or ask below. Copilot reads your live enabled-module stats and only modifies PrepOS when you click Apply on a proposed action.
            </p>
          </Card>
        )}

        {messages.map((msg) => (
          <Card
            key={msg.id}
            padding="md"
            className={
              msg.role === 'user'
                ? 'bg-blue-50/40 dark:bg-blue-950/20 border-blue-200/70 dark:border-blue-900/50'
                : ''
            }
          >
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-2">
              <span className="font-semibold uppercase tracking-wider">
                {msg.role === 'user' ? 'You' : 'PrepOS Copilot'}
              </span>
              <span className="font-mono tabular-nums">
                {msg.createdAt.slice(11, 16)}
              </span>
            </div>

            {msg.role === 'user' ? (
              <p className="text-sm text-slate-900 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                {msg.text}
              </p>
            ) : (
              <div className="space-y-4">
                <MarkdownView content={msg.text} />

                {msg.actions && msg.actions.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Proposed Workspace Actions (Review & Apply)
                    </p>
                    <div className="space-y-2">
                      {msg.actions.map((action) => (
                        <div
                          key={action.id}
                          className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {action.label}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {action.summary}
                            </p>
                            {action.type === 'add_planner_tasks' && action.tasks && (
                              <ul className="pt-1 space-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                                {action.tasks.map((t, i) => (
                                  <li key={i}>
                                    • {t.title} ({t.category}, {t.estimatedMinutes}m)
                                  </li>
                                ))}
                              </ul>
                            )}
                            {action.type === 'create_custom_tracker' &&
                              action.trackerFields && (
                                <p className="pt-1 text-[11px] text-slate-500">
                                  Fields:{' '}
                                  {action.trackerFields.map((f) => f.name).join(' · ')}
                                </p>
                              )}
                          </div>

                          <button
                            type="button"
                            disabled={Boolean(action.applied && action.type !== 'navigate')}
                            onClick={() => handleApplyAction(msg.id, action)}
                            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg shrink-0 whitespace-nowrap transition-colors ${
                              action.applied && action.type !== 'navigate'
                                ? 'border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400'
                                : 'bg-blue-600 hover:bg-blue-700 text-white'
                            }`}
                          >
                            {action.applied && action.type !== 'navigate' ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Applied
                              </>
                            ) : action.type === 'navigate' ? (
                              <>
                                Open
                                <ArrowRight className="w-3.5 h-3.5" />
                              </>
                            ) : (
                              'Apply Action'
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>
        ))}

        {loading && (
          <Card padding="md" className="flex items-center gap-2.5 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            Reading your PrepOS workspace and preparing recommendations...
          </Card>
        )}

        {lastFailedPrompt && !loading && (
          <Card
            padding="sm"
            className="border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 flex items-center justify-between gap-3"
          >
            <span className="text-xs text-red-700 dark:text-red-300">
              Last request failed. Retry without retyping?
            </span>
            <button
              type="button"
              onClick={() => void sendPrompt(lastFailedPrompt)}
              className="inline-flex items-center gap-1 text-xs font-medium text-red-700 dark:text-red-300 hover:underline"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Retry
            </button>
          </Card>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Prompt Composer */}
      <Card padding="md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(input);
          }}
          className="space-y-2.5"
        >
          <textarea
            rows={3}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void sendPrompt(input);
              }
            }}
            placeholder="Ask PrepOS Copilot to plan your week, analyze your weak spots, draft a JS/C++ cheat sheet, or design a new custom tracker..."
            className="w-full p-3 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-400">
              Ctrl+Enter to send · Actions require your click before changing data
            </span>
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              Send to Copilot
            </button>
          </div>
        </form>
      </Card>

      <ConfirmDialog
        open={clearConfirmOpen}
        title="Clear Copilot chat history?"
        description="This clears your conversation log with Copilot. Already-applied tasks, notes, and trackers remain untouched."
        confirmLabel="Clear Chat"
        destructive
        onConfirm={handleClearHistory}
        onClose={() => setClearConfirmOpen(false)}
      />
    </div>
  );
}
