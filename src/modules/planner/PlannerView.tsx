import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Flame,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Card,
  EmptyState,
  Modal,
  ProgressBar,
  Timer,
  useToast,
} from '../../components';
import { usePrepOS } from '../../core/store';
import type { ModuleViewProps } from '../../core/types';
import { generateSmartStudyPlan } from './geminiPlanner';
import {
  buildWeakAreaTemplateTasks,
  computeStudyStreak,
  createInitialPlannerSlice,
  getLastSevenDaysProgress,
  getLocalDateKey,
} from './storage';
import {
  PLANNER_CATEGORIES,
  type PlannerCategory,
  type PlannerSlice,
  type PlannerTask,
  type TaskPriority,
} from './types';

const PRIORITY_TEXT: Record<TaskPriority, string> = {
  high: 'text-rose-700 dark:text-rose-400',
  medium: 'text-amber-700 dark:text-amber-400',
  low: 'text-slate-500 dark:text-slate-400',
};

export function PlannerView({ moduleId }: ModuleViewProps) {
  const { getModuleSlice, setModuleSlice } = usePrepOS();
  const { showToast } = useToast();

  const slice = getModuleSlice<PlannerSlice>(moduleId, createInitialPlannerSlice());
  const tasks = slice?.tasks ?? [];
  const dailyLog = slice?.dailyLog ?? {};
  const dailyGoalMinutes = slice?.dailyGoalMinutes ?? 120;

  const today = getLocalDateKey();

  // Add Task Form
  const [title, setTitle] = useState('');
  const [taskDate, setTaskDate] = useState(today);
  const [category, setCategory] = useState<PlannerCategory>('JavaScript');
  const [priority, setPriority] = useState<TaskPriority>('high');
  const [estMins, setEstMins] = useState(25);

  // Focus Timer
  const [focusPresetMins, setFocusPresetMins] = useState<15 | 25 | 45>(25);

  // Gemini Plan Modal
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [planDays, setPlanDays] = useState<1 | 3>(3);
  const [hoursPerDay, setHoursPerDay] = useState(3);
  const [focusNote, setFocusNote] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const streak = useMemo(() => computeStudyStreak(dailyLog), [dailyLog]);
  const weekPoints = useMemo(() => getLastSevenDaysProgress(dailyLog), [dailyLog]);
  const todayLog = dailyLog[today] ?? {
    tasksCompleted: 0,
    minutesStudied: 0,
    checkedIn: false,
  };

  const todayTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.date <= today && (!t.done || t.date === today))
        .sort((a, b) => Number(a.done) - Number(b.done)),
    [tasks, today]
  );

  const upcomingTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.date > today)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [tasks, today]
  );

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const newTask: PlannerTask = {
      id: `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      title: title.trim(),
      date: taskDate || today,
      category,
      priority,
      estimatedMinutes: Math.max(5, Math.min(180, estMins)),
      done: false,
      completedAt: null,
      createdAt: new Date().toISOString(),
    };

    setModuleSlice<PlannerSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialPlannerSlice();
      return { ...base, tasks: [newTask, ...base.tasks] };
    });
    setTitle('');
    showToast('Task added to planner.', { variant: 'success' });
  };

  const handleToggleTask = (task: PlannerTask) => {
    const nextDone = !task.done;
    setModuleSlice<PlannerSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialPlannerSlice();
      const logEntry = base.dailyLog[today] ?? {
        tasksCompleted: 0,
        minutesStudied: 0,
        checkedIn: false,
      };
      const deltaTasks = nextDone ? 1 : -1;
      const deltaMins = nextDone ? task.estimatedMinutes : -task.estimatedMinutes;

      return {
        ...base,
        tasks: base.tasks.map((t) =>
          t.id === task.id
            ? {
                ...t,
                done: nextDone,
                completedAt: nextDone ? new Date().toISOString() : null,
              }
            : t
        ),
        dailyLog: {
          ...base.dailyLog,
          [today]: {
            tasksCompleted: Math.max(0, logEntry.tasksCompleted + deltaTasks),
            minutesStudied: Math.max(0, logEntry.minutesStudied + deltaMins),
            checkedIn: true,
          },
        },
      };
    });
  };

  const handleDeleteTask = (id: string) => {
    setModuleSlice<PlannerSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialPlannerSlice();
      return { ...base, tasks: base.tasks.filter((t) => t.id !== id) };
    });
  };

  const handleLogFocusBlock = (mins: number) => {
    setModuleSlice<PlannerSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialPlannerSlice();
      const logEntry = base.dailyLog[today] ?? {
        tasksCompleted: 0,
        minutesStudied: 0,
        checkedIn: false,
      };
      return {
        ...base,
        dailyLog: {
          ...base.dailyLog,
          [today]: {
            ...logEntry,
            minutesStudied: logEntry.minutesStudied + mins,
            checkedIn: true,
          },
        },
      };
    });
    showToast(`Logged ${mins} focused study minutes toward today's streak!`, {
      variant: 'success',
    });
  };

  const handleLoadWeakAreaTemplate = () => {
    const template = buildWeakAreaTemplateTasks(today);
    setModuleSlice<PlannerSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialPlannerSlice();
      return { ...base, tasks: [...template, ...base.tasks] };
    });
    showToast('Added 5 weak-area priority tasks (JS, C++, Core CS, HR, Revision) for today.', {
      variant: 'success',
    });
  };

  const handleGenerateAiPlan = async () => {
    setAiLoading(true);
    try {
      const generated = await generateSmartStudyPlan({
        hoursPerDay,
        days: planDays,
        focusNote,
      });
      setModuleSlice<PlannerSlice>(moduleId, (prev) => {
        const base = prev ?? createInitialPlannerSlice();
        return { ...base, tasks: [...generated, ...base.tasks] };
      });
      setAiModalOpen(false);
      setFocusNote('');
      showToast(`Added ${generated.length} Gemini-planned tasks to your schedule.`, {
        variant: 'success',
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not generate study plan.';
      showToast(msg, {
        variant: 'error',
        action: { label: 'Retry', onClick: () => void handleGenerateAiPlan() },
      });
    } finally {
      setAiLoading(false);
    }
  };

  const maxWeekMinutes = Math.max(
    dailyGoalMinutes,
    ...weekPoints.map((p) => p.minutesStudied),
    30
  );

  const renderTaskRow = (t: PlannerTask) => (
    <div
      key={t.id}
      className="py-2.5 px-2 flex items-start justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 rounded-lg transition-colors"
    >
      <button
        type="button"
        onClick={() => handleToggleTask(t)}
        className="flex items-start gap-3 text-left flex-1 min-w-0"
      >
        <span
          className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
            t.done
              ? 'bg-emerald-600 border-emerald-600 text-white'
              : 'border-slate-300 dark:border-slate-600'
          }`}
        >
          {t.done && <Check className="w-3 h-3" />}
        </span>
        <div className="min-w-0">
          <p
            className={`text-sm ${
              t.done
                ? 'line-through text-slate-400'
                : 'text-slate-900 dark:text-slate-100 font-medium'
            }`}
          >
            {t.title}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            <span>{t.category}</span>
            <span aria-hidden="true">·</span>
            <span className={`font-medium capitalize ${PRIORITY_TEXT[t.priority]}`}>
              {t.priority}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{t.estimatedMinutes}m</span>
            {t.date !== today && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {t.date < today ? `Overdue (${t.date})` : t.date}
                </span>
              </>
            )}
          </div>
        </div>
      </button>

      <button
        type="button"
        onClick={() => handleDeleteTask(t.id)}
        aria-label={`Delete task ${t.title}`}
        className="p-1 text-slate-400 hover:text-red-600 shrink-0"
      >
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Study Planner
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Daily execution plan, focus blocks, and study streak weighted toward JavaScript, C++, Core CS, and HR speaking confidence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLoadWeakAreaTemplate}
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            + Weak-Area Day Template
          </button>
          <button
            type="button"
            onClick={() => setAiModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Generate Plan with Gemini
          </button>
        </div>
      </div>

      {/* Top Row: Streak + Daily Goal + Focus Timer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card padding="md" className="lg:col-span-7 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2.5">
                <Flame className="w-5 h-5 text-amber-500 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Study Streak</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {streak} day{streak === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Today Studied</p>
                <p className="text-lg font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
                  {todayLog.minutesStudied}m
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Tasks Done</p>
                <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {todayLog.tasksCompleted}
                </p>
              </div>
            </div>

            <select
              value={dailyGoalMinutes}
              aria-label="Daily study goal"
              onChange={(e) =>
                setModuleSlice<PlannerSlice>(moduleId, (prev) => ({
                  ...(prev ?? createInitialPlannerSlice()),
                  dailyGoalMinutes: Number(e.target.value),
                }))
              }
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300"
            >
              <option value={60}>Goal: 60m / day</option>
              <option value={120}>Goal: 120m / day</option>
              <option value={180}>Goal: 180m / day</option>
              <option value={240}>Goal: 240m / day</option>
            </select>
          </div>

          <ProgressBar
            label={`Daily Study Goal (${todayLog.minutesStudied}/${dailyGoalMinutes} mins)`}
            value={Math.min(todayLog.minutesStudied, dailyGoalMinutes)}
            max={dailyGoalMinutes}
            barColorClass="bg-blue-600"
          />

          {/* Compact 7-day bar strip */}
          <div className="grid grid-cols-7 gap-2 pt-2">
            {weekPoints.map((pt) => {
              const pct = Math.max(
                6,
                Math.round((pt.minutesStudied / maxWeekMinutes) * 100)
              );
              return (
                <div key={pt.dateKey} className="flex flex-col items-center gap-1">
                  <div className="w-full h-14 bg-slate-100 dark:bg-slate-800/80 rounded-md flex items-end overflow-hidden p-0.5">
                    <div
                      style={{ height: `${pt.minutesStudied > 0 ? pct : 0}%` }}
                      className={`w-full rounded-xs transition-all ${
                        pt.dateKey === today
                          ? 'bg-blue-600'
                          : 'bg-emerald-500/80 dark:bg-emerald-500/70'
                      }`}
                    />
                  </div>
                  <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {pt.label}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Focus Timer Card */}
        <Card padding="md" className="lg:col-span-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Focus Block Timer
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Stay distraction-free and log minutes to your streak.
              </p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {([15, 25, 45] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setFocusPresetMins(m)}
                  className={`px-2 py-1 text-xs font-mono rounded-md ${
                    focusPresetMins === m
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Timer
              key={focusPresetMins}
              mode="countdown"
              initialSeconds={focusPresetMins * 60}
              label="Focus"
              onComplete={() => handleLogFocusBlock(focusPresetMins)}
            />
            <button
              type="button"
              onClick={() => handleLogFocusBlock(focusPresetMins)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-emerald-600/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Log +{focusPresetMins}m
            </button>
          </div>
        </Card>
      </div>

      {/* Quick Add Task Bar */}
      <Card padding="md">
        <form onSubmit={handleAddTask} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Add a concrete study task (e.g., Practice 15 JS closure MCQs, rehearse conflict STAR story)..."
              className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Task
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as PlannerCategory)}
              aria-label="Task category"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
            >
              {PLANNER_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              aria-label="Task priority"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
            >
              <option value="high">High priority</option>
              <option value="medium">Medium priority</option>
              <option value="low">Low priority</option>
            </select>

            <input
              type="date"
              value={taskDate}
              onChange={(e) => setTaskDate(e.target.value)}
              aria-label="Task date"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
            />

            <select
              value={estMins}
              onChange={(e) => setEstMins(Number(e.target.value))}
              aria-label="Estimated minutes"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
            >
              <option value={15}>15 mins</option>
              <option value={25}>25 mins</option>
              <option value={30}>30 mins</option>
              <option value={45}>45 mins</option>
              <option value={60}>60 mins</option>
            </select>
          </div>
        </form>
      </Card>

      {/* Today & Upcoming Lists */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card padding="md" className="space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Today&apos;s Tasks
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {todayTasks.filter((t) => t.done).length}/{todayTasks.length} done
            </span>
          </div>

          {todayTasks.length === 0 ? (
            <EmptyState
              icon={<Calendar className="w-5 h-5" />}
              title="No tasks scheduled for today"
              description="Add a task above, load the Weak-Area Day Template, or ask Gemini for a tailored schedule."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {todayTasks.map(renderTaskRow)}
            </div>
          )}
        </Card>

        <Card padding="md" className="space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Upcoming Schedule
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {upcomingTasks.length} planned
            </span>
          </div>

          {upcomingTasks.length === 0 ? (
            <EmptyState
              title="No upcoming tasks yet"
              description="Generate a 3-day Gemini study plan or schedule tasks for upcoming days."
            />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingTasks.map(renderTaskRow)}
            </div>
          )}
        </Card>
      </div>

      {/* Gemini Study Plan Modal */}
      <Modal
        open={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        title="Generate Weak-Area Study Plan"
        subtitle="Automatically gives extra weight to JavaScript, C++, Core CS MCQs, and daily HR speaking drills."
        footer={
          <>
            <button
              type="button"
              onClick={() => setAiModalOpen(false)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleGenerateAiPlan()}
              disabled={aiLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
            >
              {aiLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {aiLoading ? 'Building schedule...' : 'Generate & Add Tasks'}
            </button>
          </>
        }
      >
        <div className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Horizon
              </label>
              <select
                value={planDays}
                onChange={(e) => setPlanDays(Number(e.target.value) as 1 | 3)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value={1}>Today only (1 day)</option>
                <option value={3}>Next 3 days</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Study Hours / Day
              </label>
              <select
                value={hoursPerDay}
                onChange={(e) => setHoursPerDay(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value={2}>2 hours / day</option>
                <option value={3}>3 hours / day</option>
                <option value={4}>4 hours / day</option>
                <option value={6}>6 hours / day</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Extra Focus / Upcoming Interview Context (optional)
            </label>
            <textarea
              rows={3}
              value={focusNote}
              onChange={(e) => setFocusNote(e.target.value)}
              placeholder="e.g., OA on Friday with SQL & JS MCQs, HR round next Tuesday..."
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
