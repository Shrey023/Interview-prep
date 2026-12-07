import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Flame,
  Plus,
  RotateCcw,
  Target,
} from 'lucide-react';
import { Card, IconRenderer, ProgressBar, useToast } from '../../components';
import { usePrepOS } from '../../core/store';
import type { DashboardWidgetData, ModuleViewProps } from '../../core/types';
import { getUpcomingInterviews } from '../applications/storage';
import type { ApplicationsSlice } from '../applications/types';
import { isDsaDueForRevision } from '../dsa/storage';
import type { DsaSlice } from '../dsa/types';
import type { HrLabSlice } from '../hr-lab/types';
import {
  computeTopicAccuracies,
  isDueForRevision as isMcqDueForRevision,
} from '../mcq/storage';
import type { McqSlice } from '../mcq/types';
import {
  computeStudyStreak,
  createInitialPlannerSlice,
  getLastSevenDaysProgress,
  getLocalDateKey,
} from '../planner/storage';
import type { PlannerSlice, PlannerTask } from '../planner/types';
import { getResumeReminderStatus } from '../resume/storage';
import type { ResumeSlice } from '../resume/types';
import { isSqlDueForRevision } from '../sql/storage';
import type { SqlSlice } from '../sql/types';

interface WeakTopicSignal {
  id: string;
  label: string;
  source: 'MCQ' | 'DSA' | 'SQL' | 'HR';
  metricText: string;
  priority: boolean;
  route: string;
}

export function DashboardView(_props: ModuleViewProps) {
  const { state, enabledModules, navigate, getModuleSlice, setModuleSlice } =
    usePrepOS();
  const { showToast } = useToast();

  const [quickTaskTitle, setQuickTaskTitle] = useState('');

  const enabledIds = useMemo(
    () => new Set(enabledModules.map((m) => m.id)),
    [enabledModules]
  );

  const today = getLocalDateKey();

  // Planner data (if enabled)
  const plannerEnabled = enabledIds.has('planner');
  const plannerSlice = getModuleSlice<PlannerSlice>(
    'planner',
    createInitialPlannerSlice()
  );
  const studyStreak = useMemo(
    () => computeStudyStreak(plannerSlice?.dailyLog ?? {}),
    [plannerSlice?.dailyLog]
  );
  const weekPoints = useMemo(
    () => getLastSevenDaysProgress(plannerSlice?.dailyLog ?? {}),
    [plannerSlice?.dailyLog]
  );
  const todayTasks = useMemo(
    () =>
      (plannerSlice?.tasks ?? [])
        .filter((t) => t.date <= today && (!t.done || t.date === today))
        .sort((a, b) => Number(a.done) - Number(b.done)),
    [plannerSlice?.tasks, today]
  );
  const todayLog = plannerSlice?.dailyLog?.[today] ?? {
    tasksCompleted: 0,
    minutesStudied: 0,
    checkedIn: false,
  };
  const dailyGoalMinutes = plannerSlice?.dailyGoalMinutes ?? 120;

  // Applications upcoming interviews (if enabled)
  const appsEnabled = enabledIds.has('applications');
  const appsSlice = getModuleSlice<ApplicationsSlice>('applications', { items: [] });
  const upcomingInterviews = useMemo(
    () => (appsEnabled ? getUpcomingInterviews(appsSlice?.items ?? []) : []),
    [appsEnabled, appsSlice?.items]
  );

  // Resume freshness status (if enabled)
  const resumeEnabled = enabledIds.has('resume');
  const resumeSlice = getModuleSlice<ResumeSlice | undefined>('resume', undefined);
  const resumeReminder = useMemo(
    () => (resumeEnabled ? getResumeReminderStatus(resumeSlice) : null),
    [resumeEnabled, resumeSlice]
  );

  // Revise Today queue (DSA + SQL + MCQ — respecting enabled modules)
  const dsaEnabled = enabledIds.has('dsa');
  const sqlEnabled = enabledIds.has('sql');
  const mcqEnabled = enabledIds.has('mcq');
  const hrEnabled = enabledIds.has('hr-lab');

  const dsaSlice = getModuleSlice<DsaSlice | undefined>('dsa', undefined);
  const sqlSlice = getModuleSlice<SqlSlice | undefined>('sql', undefined);
  const mcqSlice = getModuleSlice<McqSlice | undefined>('mcq', undefined);
  const hrSlice = getModuleSlice<HrLabSlice | undefined>('hr-lab', undefined);

  const revisionQueue = useMemo(() => {
    const dueDsa = dsaEnabled
      ? (dsaSlice?.problems ?? []).filter((p) =>
          isDsaDueForRevision(dsaSlice?.progress?.[p.id])
        )
      : [];

    const dueSql50 = sqlEnabled
      ? (sqlSlice?.leetcodeSql50 ?? []).filter((i) =>
          isSqlDueForRevision(sqlSlice?.progress?.[i.id])
        )
      : [];
    const dueSqlClassic = sqlEnabled
      ? (sqlSlice?.classicQueries ?? []).filter((q) =>
          isSqlDueForRevision(sqlSlice?.progress?.[q.id])
        )
      : [];
    const dueSqlTotal = dueSql50.length + dueSqlClassic.length;

    const dueMcq = mcqEnabled
      ? (mcqSlice?.questions ?? []).filter((q) =>
          isMcqDueForRevision(mcqSlice?.stats?.[q.id])
        )
      : [];

    return {
      dueDsa,
      dueSql50,
      dueSqlClassic,
      dueSqlTotal,
      dueMcq,
      total: dueDsa.length + dueSqlTotal + dueMcq.length,
    };
  }, [dsaEnabled, sqlEnabled, mcqEnabled, dsaSlice, sqlSlice, mcqSlice]);

  // Weakest Topics Panel (MCQ accuracy + DSA progress + SQL progress + HR confidence)
  const weakestTopics = useMemo<WeakTopicSignal[]>(() => {
    const signals: WeakTopicSignal[] = [];

    // 1. HR confidence gap (extra weight!)
    if (hrEnabled && hrSlice) {
      const lowConf = hrSlice.questions.filter((q) => q.confidenceRating <= 2).length;
      if (lowConf > 0) {
        signals.push({
          id: 'weak-hr',
          label: 'HR & Behavioral Speaking Confidence',
          source: 'HR',
          metricText: `${lowConf} questions low/unrated`,
          priority: true,
          route: '/hr-lab',
        });
      }
    }

    // 2. MCQ weakest topics (prioritizing JS, C++, Core CS)
    if (mcqEnabled && mcqSlice) {
      const topicSummaries = computeTopicAccuracies(
        mcqSlice.questions,
        mcqSlice.stats
      );
      const prioritySubjects = new Set(['JavaScript', 'C++', 'OS', 'DBMS', 'Networks', 'OOP']);
      const attemptedWeak = topicSummaries
        .filter((t) => t.attempts > 0 && t.accuracyPct < 80)
        .slice(0, 3);

      if (attemptedWeak.length > 0) {
        for (const t of attemptedWeak) {
          signals.push({
            id: `mcq-${t.subject}-${t.topic}`,
            label: `${t.subject} — ${t.topic}`,
            source: 'MCQ',
            metricText: `${t.accuracyPct}% acc (${t.correct}/${t.attempts})`,
            priority: prioritySubjects.has(t.subject),
            route: '/mcq',
          });
        }
      } else {
        // Highlight unattempted priority subjects so user knows where to start
        for (const subj of ['JavaScript', 'C++', 'OS', 'DBMS']) {
          const count = mcqSlice.questions.filter((q) => q.subject === subj).length;
          if (count > 0) {
            signals.push({
              id: `mcq-unstarted-${subj}`,
              label: `${subj} MCQs (untested yet)`,
              source: 'MCQ',
              metricText: `0 attempted · ${count} ready`,
              priority: true,
              route: '/mcq',
            });
          }
        }
      }
    }

    // 3. DSA lowest-completion topics
    if (dsaEnabled && dsaSlice && dsaSlice.problems.length > 0) {
      const topicMap = new Map<string, { total: number; solved: number }>();
      for (const p of dsaSlice.problems) {
        const cur = topicMap.get(p.topic) ?? { total: 0, solved: 0 };
        cur.total += 1;
        if (dsaSlice.progress?.[p.id]?.status === 'solved') cur.solved += 1;
        topicMap.set(p.topic, cur);
      }
      const lowestDsa = Array.from(topicMap.entries())
        .map(([topic, c]) => ({
          topic,
          solved: c.solved,
          total: c.total,
          pct: Math.round((c.solved / Math.max(1, c.total)) * 100),
        }))
        .sort((a, b) => a.pct - b.pct)
        .slice(0, 2);

      for (const d of lowestDsa) {
        signals.push({
          id: `dsa-${d.topic}`,
          label: `DSA — ${d.topic}`,
          source: 'DSA',
          metricText: `${d.solved}/${d.total} solved (${d.pct}%)`,
          priority: false,
          route: '/dsa',
        });
      }
    }

    // 4. SQL lowest-completion group
    if (sqlEnabled && sqlSlice && sqlSlice.leetcodeSql50.length > 0) {
      const groupMap = new Map<string, { total: number; solved: number }>();
      for (const item of sqlSlice.leetcodeSql50) {
        const cur = groupMap.get(item.group) ?? { total: 0, solved: 0 };
        cur.total += 1;
        if (sqlSlice.progress?.[item.id]?.status === 'solved') cur.solved += 1;
        groupMap.set(item.group, cur);
      }
      const lowestSql = Array.from(groupMap.entries())
        .map(([group, c]) => ({
          group,
          solved: c.solved,
          total: c.total,
          pct: Math.round((c.solved / Math.max(1, c.total)) * 100),
        }))
        .sort((a, b) => a.pct - b.pct)[0];

      if (lowestSql) {
        signals.push({
          id: `sql-${lowestSql.group}`,
          label: `SQL — ${lowestSql.group}`,
          source: 'SQL',
          metricText: `${lowestSql.solved}/${lowestSql.total} solved (${lowestSql.pct}%)`,
          priority: false,
          route: '/sql',
        });
      }
    }

    return signals.slice(0, 7);
  }, [hrEnabled, hrSlice, mcqEnabled, mcqSlice, dsaEnabled, dsaSlice, sqlEnabled, sqlSlice]);

  // Registry-driven Dashboard widgets from all enabled modules (including Custom Trackers!)
  const registryWidgets = useMemo(() => {
    const items: Array<DashboardWidgetData & { icon: string }> = [];
    for (const mod of enabledModules) {
      if (mod.id === 'dashboard' || mod.isCoreSettings || !mod.getDashboardWidget) {
        continue;
      }
      const w = mod.getDashboardWidget(state.moduleSlices[mod.id], state);
      if (w) {
        items.push({ ...w, title: mod.displayName, icon: mod.icon });
      }
    }
    return items;
  }, [enabledModules, state]);

  const handleToggleTodayTask = (task: PlannerTask) => {
    const nextDone = !task.done;
    setModuleSlice<PlannerSlice>('planner', (prev) => {
      const base = prev ?? createInitialPlannerSlice();
      const logEntry = base.dailyLog[today] ?? {
        tasksCompleted: 0,
        minutesStudied: 0,
        checkedIn: false,
      };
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
            tasksCompleted: Math.max(0, logEntry.tasksCompleted + (nextDone ? 1 : -1)),
            minutesStudied: Math.max(
              0,
              logEntry.minutesStudied +
                (nextDone ? task.estimatedMinutes : -task.estimatedMinutes)
            ),
            checkedIn: true,
          },
        },
      };
    });
  };

  const handleQuickAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTaskTitle.trim()) return;
    const task: PlannerTask = {
      id: `dash-task-${Date.now().toString(36)}`,
      title: quickTaskTitle.trim(),
      date: today,
      category: 'JavaScript',
      priority: 'high',
      estimatedMinutes: 25,
      done: false,
      completedAt: null,
      createdAt: new Date().toISOString(),
    };
    setModuleSlice<PlannerSlice>('planner', (prev) => {
      const base = prev ?? createInitialPlannerSlice();
      return { ...base, tasks: [task, ...base.tasks] };
    });
    setQuickTaskTitle('');
    showToast('Added to today’s study plan.', { variant: 'success' });
  };

  const maxWeekMinutes = Math.max(
    dailyGoalMinutes,
    ...weekPoints.map((p) => p.minutesStudied),
    30
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Command Center
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Priority focus: JavaScript, C++, Core CS MCQs, and calm HR round confidence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hrEnabled && (
            <button
              type="button"
              onClick={() => navigate('/hr-lab')}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              HR 90s Drill
            </button>
          )}
          {mcqEnabled && (
            <button
              type="button"
              onClick={() => navigate('/mcq')}
              className="px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap"
            >
              Practice Weak MCQs
            </button>
          )}
        </div>
      </div>

      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {plannerEnabled && (
          <Card
            padding="md"
            interactive
            onClick={() => navigate('/planner')}
            className="space-y-1"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Study Streak</span>
              <Flame className="w-4 h-4 text-amber-500" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {studyStreak}d
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {todayLog.minutesStudied}m / {dailyGoalMinutes}m today
            </p>
          </Card>
        )}

        <Card
          padding="md"
          interactive
          onClick={() =>
            navigate(
              revisionQueue.dueMcq.length > 0
                ? '/mcq'
                : revisionQueue.dueDsa.length > 0
                ? '/dsa'
                : '/sql'
            )
          }
          className="space-y-1"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Revise Today</span>
            <RotateCcw className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {revisionQueue.total}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            DSA {revisionQueue.dueDsa.length} · SQL {revisionQueue.dueSqlTotal} · MCQ{' '}
            {revisionQueue.dueMcq.length}
          </p>
        </Card>

        {appsEnabled && (
          <Card
            padding="md"
            interactive
            onClick={() => navigate('/applications')}
            className="space-y-1"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Next Interview</span>
              <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {upcomingInterviews.length > 0
                ? upcomingInterviews[0].daysRemaining === 0
                  ? 'Today'
                  : `${upcomingInterviews[0].daysRemaining}d`
                : 'None'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {upcomingInterviews.length > 0
                ? `${upcomingInterviews[0].application.company} (${upcomingInterviews[0].application.stage})`
                : 'Set a date in Applications'}
            </p>
          </Card>
        )}

        {resumeEnabled && resumeReminder && (
          <Card
            padding="md"
            interactive
            onClick={() => navigate('/resume')}
            className="space-y-1"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Resume Status</span>
              {resumeReminder.status === 'fresh' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-600" />
              )}
            </div>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {resumeReminder.status === 'missing'
                ? 'Add PDF'
                : resumeReminder.status === 'due'
                ? 'Update Due'
                : 'Up to Date'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {resumeReminder.daysSinceUpdate !== null
                ? `Edited ${resumeReminder.daysSinceUpdate}d ago · ${resumeReminder.checklistDone}/${resumeReminder.checklistTotal} ATS`
                : `${resumeReminder.checklistDone}/${resumeReminder.checklistTotal} ATS checks`}
            </p>
          </Card>
        )}
      </div>

      {/* Main 2-Column Command Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Today's Tasks + Weekly Chart + Revise Today */}
        <div className="lg:col-span-7 space-y-6">
          {/* Today's Tasks */}
          {plannerEnabled && (
            <Card padding="md" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Today&apos;s Tasks
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/planner')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Open Planner
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              <form onSubmit={handleQuickAddTask} className="flex gap-2">
                <input
                  type="text"
                  value={quickTaskTitle}
                  onChange={(e) => setQuickTaskTitle(e.target.value)}
                  placeholder="Quick add a task for today..."
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="submit"
                  aria-label="Add task"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </form>

              {todayTasks.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                  No tasks scheduled for today. Open Study Planner to load your weak-area template or generate a Gemini plan.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {todayTasks.slice(0, 6).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleToggleTodayTask(t)}
                      className="w-full py-2.5 flex items-start gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 px-1.5 rounded transition-colors"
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
                      <div className="flex-1 min-w-0">
                        <p
                          className={`text-xs sm:text-sm ${
                            t.done
                              ? 'line-through text-slate-400'
                              : 'text-slate-900 dark:text-slate-100 font-medium'
                          }`}
                        >
                          {t.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {t.category} · {t.estimatedMinutes}m
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* Weekly Progress Chart */}
          {plannerEnabled && (
            <Card padding="md" className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Weekly Progress
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Minutes studied & tasks completed over the last 7 days
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {weekPoints.reduce((s, p) => s + p.minutesStudied, 0)}m total
                </span>
              </div>

              <div className="grid grid-cols-7 gap-3 pt-1">
                {weekPoints.map((pt) => {
                  const pct =
                    pt.minutesStudied > 0
                      ? Math.max(8, Math.round((pt.minutesStudied / maxWeekMinutes) * 100))
                      : 0;
                  return (
                    <div key={pt.dateKey} className="flex flex-col items-center gap-1.5">
                      <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {pt.minutesStudied > 0 ? `${pt.minutesStudied}m` : '—'}
                      </span>
                      <div className="w-full h-24 rounded-lg bg-slate-100 dark:bg-slate-800/80 flex items-end p-1 overflow-hidden">
                        <div
                          style={{ height: `${pct}%` }}
                          className={`w-full rounded transition-all ${
                            pt.dateKey === today
                              ? 'bg-blue-600'
                              : 'bg-emerald-600/80 dark:bg-emerald-500/75'
                          }`}
                        />
                      </div>
                      <span
                        className={`text-[11px] font-medium ${
                          pt.dateKey === today
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {pt.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Revise Today Queue */}
          {(dsaEnabled || sqlEnabled || mcqEnabled) && (
            <Card padding="md" className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Revise Today Queue
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Spaced-repetition resurfaced items across DSA, SQL, and wrong MCQs
                  </p>
                </div>
                <span className="text-xs font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                  {revisionQueue.total} due
                </span>
              </div>

              {revisionQueue.total === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                  All caught up! Solved DSA & SQL problems resurface after 3, 7, and 21 days, and missed MCQs appear here immediately.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {mcqEnabled && revisionQueue.dueMcq.length > 0 && (
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          MCQ Wrong-Answer Review ({revisionQueue.dueMcq.length})
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 truncate">
                          {revisionQueue.dueMcq
                            .slice(0, 2)
                            .map((q) => `${q.subject}: ${q.topic}`)
                            .join(' · ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('/mcq')}
                        className="text-blue-600 dark:text-blue-400 font-medium hover:underline shrink-0"
                      >
                        Revise →
                      </button>
                    </div>
                  )}

                  {dsaEnabled && revisionQueue.dueDsa.length > 0 && (
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          DSA Spaced Revision ({revisionQueue.dueDsa.length})
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 truncate">
                          {revisionQueue.dueDsa
                            .slice(0, 2)
                            .map((p) => `#${p.lc} ${p.title}`)
                            .join(' · ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('/dsa')}
                        className="text-blue-600 dark:text-blue-400 font-medium hover:underline shrink-0"
                      >
                        Open DSA →
                      </button>
                    </div>
                  )}

                  {sqlEnabled && revisionQueue.dueSqlTotal > 0 && (
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          SQL Spaced Revision ({revisionQueue.dueSqlTotal})
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 truncate">
                          {[
                            ...revisionQueue.dueSql50.map((s) => s.title),
                            ...revisionQueue.dueSqlClassic.map((c) => c.title),
                          ]
                            .slice(0, 2)
                            .join(' · ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('/sql')}
                        className="text-blue-600 dark:text-blue-400 font-medium hover:underline shrink-0"
                      >
                        Open SQL →
                      </button>
                    </div>
                  )}
                </div>
              )}
            </Card>
          )}
        </div>

        {/* Right Column: Interview Countdowns + Weakest Topics + Resume Status */}
        <div className="lg:col-span-5 space-y-6">
          {/* Upcoming Interview Countdowns */}
          {appsEnabled && (
            <Card padding="md" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Upcoming Interviews
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/applications')}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Pipeline →
                </button>
              </div>

              {upcomingInterviews.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No upcoming interview dates scheduled. Add a company and set a Next Interview Date in Application Tracker to start a countdown.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {upcomingInterviews.slice(0, 4).map(({ application, daysRemaining }) => (
                    <button
                      key={application.id}
                      type="button"
                      onClick={() => navigate('/applications')}
                      className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 px-1.5 rounded transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {application.company} — {application.role}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {application.nextInterviewLabel || application.stage} ·{' '}
                          {application.nextInterviewDate}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-mono font-bold tabular-nums shrink-0 ${
                          daysRemaining <= 2
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-blue-600 dark:text-blue-400'
                        }`}
                      >
                        {daysRemaining === 0
                          ? 'TODAY'
                          : daysRemaining === 1
                          ? '1 day'
                          : `${daysRemaining} days`}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* Weakest Topics Panel */}
          <Card padding="md" className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Weakest Topics to Focus On
                </h2>
              </div>
            </div>

            {weakestTopics.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Complete a few MCQs, DSA/SQL problems, or HR confidence ratings to surface your biggest improvement areas here.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {weakestTopics.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.route)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 px-1.5 rounded transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {item.source}
                        {item.priority ? ' · Priority weak area' : ''}
                      </p>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-amber-700 dark:text-amber-400 shrink-0">
                      {item.metricText}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>

          {/* Resume Reminder Card */}
          {resumeEnabled && resumeReminder && (
            <Card padding="md" className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Resume Reminder
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/resume')}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Open Resume →
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {resumeReminder.status === 'missing'
                  ? 'Add your primary resume link and text to track freshness and run ATS JD checks.'
                  : resumeReminder.status === 'due'
                  ? `Your resume (${resumeReminder.primaryLabel}) hasn’t been updated in ${resumeReminder.daysSinceUpdate} days. Refresh recent projects & metrics before your next application.`
                  : `Primary resume (${resumeReminder.primaryLabel}) was updated ${resumeReminder.daysSinceUpdate} day(s) ago. Next check-in every ${resumeReminder.intervalDays} days.`}
              </p>
              <ProgressBar
                label="ATS Hygiene Checklist"
                value={resumeReminder.checklistDone}
                max={resumeReminder.checklistTotal}
                barColorClass="bg-emerald-600"
              />
            </Card>
          )}
        </div>
      </div>

      {/* Registry-Driven Module Widgets */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Active Modules Overview
          </h2>
          <button
            type="button"
            onClick={() => navigate('/settings')}
            className="text-xs font-medium text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400"
          >
            Manage Modules →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {registryWidgets.map((w) => (
            <Card
              key={w.moduleId}
              padding="md"
              interactive
              onClick={() => navigate(w.route)}
              className="flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <IconRenderer
                    name={w.icon}
                    className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0"
                  />
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {w.title}
                  </span>
                </div>
                {w.metric && (
                  <span className="text-xs font-mono font-bold tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
                    {w.metric}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                {w.summary}
              </p>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
