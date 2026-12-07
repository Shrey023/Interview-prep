import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Code2,
  ExternalLink,
  Layers,
  LayoutGrid,
  List,
  MessageSquare,
  RotateCcw,
  Search,
  Upload,
} from 'lucide-react';
import {
  Card,
  EmptyState,
  Modal,
  ProgressBar,
  Table,
  useToast,
  type TableColumn,
} from '../../components';
import { usePrepOS } from '../../core/store';
import type { ModuleViewProps } from '../../core/types';
import { buildChatGptUrl, copyToClipboard } from '../../lib/prompts';
import { DsaDetailModal } from './DsaDetailModal';
import { buildDsaInterviewerPrompt } from './geminiDsa';
import {
  createInitialDsaSlice,
  getDefaultDsaProgress,
  isDsaDueForRevision,
  markDsaRevised,
  mergeDsaProblems,
  parseDsaProblemsJson,
  updateDsaStatus,
} from './storage';
import type {
  DsaDifficulty,
  DsaProblem,
  DsaProblemProgress,
  DsaSlice,
  DsaStatus,
} from './types';

const DIFFICULTY_TEXT: Record<DsaDifficulty, string> = {
  Easy: 'text-emerald-700 dark:text-emerald-400',
  Medium: 'text-amber-700 dark:text-amber-400',
  Hard: 'text-red-700 dark:text-red-400',
};

const STATUS_TEXT: Record<DsaStatus, string> = {
  todo: 'text-slate-500 dark:text-slate-400',
  attempted: 'text-amber-700 dark:text-amber-400',
  solved: 'text-emerald-700 dark:text-emerald-400',
  revisit: 'text-rose-700 dark:text-rose-400',
};

const TOPIC_BAR_COLORS = [
  'bg-emerald-600',
  'bg-blue-600',
  'bg-indigo-600',
  'bg-cyan-600',
  'bg-teal-600',
  'bg-amber-500',
  'bg-violet-600',
  'bg-rose-600',
];

export function DsaModuleView({ moduleId }: ModuleViewProps) {
  const { getModuleSlice, setModuleSlice } = usePrepOS();
  const { showToast } = useToast();

  const slice = getModuleSlice<DsaSlice>(moduleId, createInitialDsaSlice());
  const problems = slice?.problems ?? [];
  const progress = slice?.progress ?? {};

  const [seeding, setSeeding] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [groupByFamily, setGroupByFamily] = useState(false);
  const [showTopicProgress, setShowTopicProgress] = useState(true);

  const [search, setSearch] = useState('');
  const [topicFilter, setTopicFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [listFilter, setListFilter] = useState('all');
  const [premiumFilter, setPremiumFilter] = useState<'all' | 'free' | 'premium'>('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [reviseTodayOnly, setReviseTodayOnly] = useState(false);

  const [activeProblemId, setActiveProblemId] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Seed from /data/prepos_dsa_problems.json on FIRST LOAD ONLY (when slice is empty & not seeded)
  useEffect(() => {
    if (slice?.seeded || problems.length > 0) return;
    let cancelled = false;
    setSeeding(true);
    fetch('/data/prepos_dsa_problems.json')
      .then((res) => {
        if (!res.ok) throw new Error('Seed file unavailable');
        return res.json();
      })
      .then((json: unknown) => {
        if (cancelled) return;
        const parsed = parseDsaProblemsJson(json);
        if (parsed.problems.length > 0) {
          setModuleSlice<DsaSlice>(moduleId, (prev) => {
            const base = prev ?? createInitialDsaSlice();
            if (base.seeded || base.problems.length > 0) return base;
            return {
              ...base,
              seeded: true,
              problems: parsed.problems,
            };
          });
        }
      })
      .catch(() => {
        // Leave empty state with Import JSON button if data file is unavailable
      })
      .finally(() => {
        if (!cancelled) setSeeding(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slice?.seeded, problems.length, moduleId, setModuleSlice]);

  const activeProblem = useMemo(
    () => problems.find((p) => p.id === activeProblemId) ?? null,
    [problems, activeProblemId]
  );

  const topics = useMemo(() => {
    const set = new Set<string>();
    for (const p of problems) set.add(p.topic);
    return Array.from(set);
  }, [problems]);

  const lists = useMemo(() => {
    const set = new Set<string>();
    for (const p of problems) set.add(p.list);
    return Array.from(set);
  }, [problems]);

  const dueRevisionProblems = useMemo(
    () => problems.filter((p) => isDsaDueForRevision(progress[p.id])),
    [problems, progress]
  );

  const topicStats = useMemo(() => {
    return topics.map((topic, idx) => {
      const list = problems.filter((p) => p.topic === topic);
      const solved = list.filter((p) => progress[p.id]?.status === 'solved').length;
      return {
        topic,
        total: list.length,
        solved,
        barColor: TOPIC_BAR_COLORS[idx % TOPIC_BAR_COLORS.length],
      };
    });
  }, [topics, problems, progress]);

  const overallStats = useMemo(() => {
    const total = problems.length;
    const solved = problems.filter((p) => progress[p.id]?.status === 'solved').length;
    const blind75 = problems.filter((p) => p.list === 'Blind 75');
    const blind75Solved = blind75.filter(
      (p) => progress[p.id]?.status === 'solved'
    ).length;
    return {
      total,
      solved,
      blind75Total: blind75.length,
      blind75Solved,
    };
  }, [problems, progress]);

  const filteredProblems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return problems.filter((p) => {
      const prog = progress[p.id] ?? getDefaultDsaProgress();
      if (reviseTodayOnly && !isDsaDueForRevision(prog)) return false;
      if (topicFilter !== 'all' && p.topic !== topicFilter) return false;
      if (difficultyFilter !== 'all' && p.difficulty !== difficultyFilter) return false;
      if (listFilter !== 'all' && p.list !== listFilter) return false;
      if (premiumFilter === 'free' && p.premium) return false;
      if (premiumFilter === 'premium' && !p.premium) return false;
      if (statusFilter !== 'all' && prog.status !== statusFilter) return false;
      if (bookmarkedOnly && !prog.bookmarked) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        String(p.lc).includes(q) ||
        p.topic.toLowerCase().includes(q) ||
        p.pattern.toLowerCase().includes(q) ||
        (p.family ?? '').toLowerCase().includes(q)
      );
    });
  }, [
    problems,
    progress,
    search,
    topicFilter,
    difficultyFilter,
    listFilter,
    premiumFilter,
    statusFilter,
    bookmarkedOnly,
    reviseTodayOnly,
  ]);

  const familyGroups = useMemo(() => {
    if (!groupByFamily) return [];
    const map = new Map<string, DsaProblem[]>();
    const standalone: DsaProblem[] = [];

    for (const p of filteredProblems) {
      if (p.family) {
        const arr = map.get(p.family) ?? [];
        arr.push(p);
        map.set(p.family, arr);
      } else {
        standalone.push(p);
      }
    }

    const groups = Array.from(map.entries())
      .map(([name, items]) => ({ name, items, isFamily: true }))
      .sort((a, b) => a.name.localeCompare(b.name));

    if (standalone.length > 0) {
      groups.push({
        name: 'Standalone Problems',
        items: standalone,
        isFamily: false,
      });
    }
    return groups;
  }, [filteredProblems, groupByFamily]);

  const handleStatusChange = (problemId: string, nextStatus: DsaStatus) => {
    setModuleSlice<DsaSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialDsaSlice();
      return {
        ...base,
        progress: {
          ...base.progress,
          [problemId]: updateDsaStatus(base.progress[problemId], nextStatus),
        },
      };
    });
  };

  const handleUpdateProgress = (
    problemId: string,
    patch: Partial<DsaProblemProgress>
  ) => {
    setModuleSlice<DsaSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialDsaSlice();
      const cur = base.progress[problemId] ?? getDefaultDsaProgress();
      return {
        ...base,
        progress: {
          ...base.progress,
          [problemId]: { ...cur, ...patch },
        },
      };
    });
  };

  const handleMarkRevised = (problemId: string) => {
    setModuleSlice<DsaSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialDsaSlice();
      return {
        ...base,
        progress: {
          ...base.progress,
          [problemId]: markDsaRevised(base.progress[problemId]),
        },
      };
    });
  };

  const handleImportJson = () => {
    let parsedRaw: unknown;
    try {
      parsedRaw = JSON.parse(importJsonText);
    } catch {
      showToast('Invalid JSON syntax.', { variant: 'error' });
      return;
    }

    const res = parseDsaProblemsJson(parsedRaw);
    if (res.error) {
      showToast(res.error, { variant: 'error' });
      return;
    }

    const { merged, added, updated } = mergeDsaProblems(problems, res.problems);
    setModuleSlice<DsaSlice>(moduleId, (prev) => ({
      ...(prev ?? createInitialDsaSlice()),
      seeded: true,
      problems: merged,
    }));
    setImportModalOpen(false);
    setImportJsonText('');
    showToast(
      `Imported DSA bank: ${added} added, ${updated} updated. All your progress and notes were preserved.`,
      { variant: 'success' }
    );
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImportJsonText(reader.result);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const renderAiInterviewerAction = (p: DsaProblem) => {
    const prompt = buildDsaInterviewerPrompt(p);
    const chatGpt = buildChatGptUrl(prompt);
    if (chatGpt.url) {
      return (
        <a
          href={chatGpt.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          title="Practice with AI interviewer in ChatGPT"
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 whitespace-nowrap"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">AI Interviewer</span>
        </a>
      );
    }
    return (
      <button
        type="button"
        onClick={async (e) => {
          e.stopPropagation();
          await copyToClipboard(prompt);
          showToast('Prompt copied to clipboard for ChatGPT.', { variant: 'info' });
        }}
        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 whitespace-nowrap"
      >
        <MessageSquare className="w-3.5 h-3.5" />
        <span className="hidden xl:inline">AI Interviewer</span>
      </button>
    );
  };

  const tableColumns: TableColumn<DsaProblem>[] = [
    {
      key: 'status',
      header: 'Status',
      render: (p) => {
        const prog = progress[p.id] ?? getDefaultDsaProgress();
        return (
          <div onClick={(e) => e.stopPropagation()}>
            <select
              value={prog.status}
              aria-label={`Status for ${p.title}`}
              onChange={(e) => handleStatusChange(p.id, e.target.value as DsaStatus)}
              className={`text-xs font-medium bg-transparent border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-600 ${STATUS_TEXT[prog.status]}`}
            >
              <option value="todo">To-do</option>
              <option value="attempted">Attempted</option>
              <option value="solved">Solved</option>
              <option value="revisit">Revisit</option>
            </select>
          </div>
        );
      },
    },
    {
      key: 'title',
      header: 'Problem',
      render: (p) => (
        <div className="min-w-[200px]">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs tabular-nums text-slate-400">
              #{p.lc}
            </span>
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {p.title}
            </span>
            {p.premium && (
              <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
                · Premium
              </span>
            )}
          </div>
          {p.pattern && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
              {p.pattern}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'topic',
      header: 'Topic & List',
      render: (p) => (
        <div className="text-xs whitespace-nowrap">
          <p className="text-slate-800 dark:text-slate-200 font-medium">{p.topic}</p>
          <p className="text-slate-400 dark:text-slate-500">
            {p.list}
            {p.family ? ` · ${p.family}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'difficulty',
      header: 'Difficulty',
      render: (p) => (
        <span className={`text-xs font-semibold ${DIFFICULTY_TEXT[p.difficulty]}`}>
          {p.difficulty}
        </span>
      ),
    },
    {
      key: 'attempts',
      header: 'Tries',
      align: 'right',
      render: (p) => (
        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {progress[p.id]?.attempts ?? 0}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (p) => {
        const prog = progress[p.id] ?? getDefaultDsaProgress();
        return (
          <div
            className="inline-flex items-center justify-end gap-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            {renderAiInterviewerAction(p)}
            <a
              href={p.url}
              target="_blank"
              rel="noopener noreferrer"
              title="Open on LeetCode"
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              LC
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={() =>
                handleUpdateProgress(p.id, { bookmarked: !prog.bookmarked })
              }
              aria-label={`Bookmark ${p.title}`}
              className={`p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 ${
                prog.bookmarked
                  ? 'text-blue-600 dark:text-blue-400'
                  : 'text-slate-400'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${prog.bookmarked ? 'fill-current' : ''}`} />
            </button>
          </div>
        );
      },
    },
  ];

  const renderProblemCard = (p: DsaProblem) => {
    const prog = progress[p.id] ?? getDefaultDsaProgress();
    const due = isDsaDueForRevision(prog);
    return (
      <Card
        key={p.id}
        padding="md"
        interactive
        onClick={() => setActiveProblemId(p.id)}
        className="flex flex-col justify-between gap-3"
      >
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono tabular-nums">#{p.lc}</span>
                <span aria-hidden="true">·</span>
                <span className={`font-semibold ${DIFFICULTY_TEXT[p.difficulty]}`}>
                  {p.difficulty}
                </span>
                <span aria-hidden="true">·</span>
                <span>{p.list}</span>
                {p.premium && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-700 dark:text-amber-400">Premium</span>
                  </>
                )}
              </div>
              <h3 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                {p.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleUpdateProgress(p.id, { bookmarked: !prog.bookmarked });
              }}
              aria-label={`Bookmark ${p.title}`}
              className={`p-1 rounded ${
                prog.bookmarked ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${prog.bookmarked ? 'fill-current' : ''}`} />
            </button>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            {p.topic}
            {p.family ? ` · ${p.family}` : ''}
          </p>
          {p.pattern && (
            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
              {p.pattern}
            </p>
          )}
        </div>

        <div
          className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          <select
            value={prog.status}
            aria-label={`Status for ${p.title}`}
            onChange={(e) => handleStatusChange(p.id, e.target.value as DsaStatus)}
            className={`text-xs font-medium bg-transparent border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 ${STATUS_TEXT[prog.status]}`}
          >
            <option value="todo">To-do</option>
            <option value="attempted">Attempted</option>
            <option value="solved">Solved</option>
            <option value="revisit">Revisit</option>
          </select>

          <div className="flex items-center gap-3">
            {due && (
              <button
                type="button"
                onClick={() => handleMarkRevised(p.id)}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Revised
              </button>
            )}
            {renderAiInterviewerAction(p)}
            <a
              href={p.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              LeetCode
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </Card>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Coding Practice (DSA)
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Blind 75 & extended interview bank with pattern families, 3/7/21-day spaced revision, and JS/C++ Gemini coaching.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setImportModalOpen(true)}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Upload className="w-3.5 h-3.5" />
          Import JSON
        </button>
      </div>

      {/* Summary & Topic Progress */}
      {problems.length > 0 && (
        <Card padding="md" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Total Solved</p>
                <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {overallStats.solved} / {overallStats.total}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Blind 75</p>
                <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {overallStats.blind75Solved} / {overallStats.blind75Total}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Revise Today</p>
                <p
                  className={`text-lg font-bold font-mono tabular-nums ${
                    dueRevisionProblems.length > 0
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {dueRevisionProblems.length}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setReviseTodayOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  reviseTodayOnly
                    ? 'border-amber-600 bg-amber-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Revise Today ({dueRevisionProblems.length})
              </button>
              <button
                type="button"
                onClick={() => setShowTopicProgress((v) => !v)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                {showTopicProgress ? 'Hide Topic Bars' : 'Show Topic Bars'}
              </button>
            </div>
          </div>

          {showTopicProgress && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-3">
              {topicStats.map((t) => (
                <ProgressBar
                  key={t.topic}
                  label={t.topic}
                  value={t.solved}
                  max={t.total}
                  barColorClass={t.barColor}
                />
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Search, Filters & View Controls */}
      {problems.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by title, LC #, pattern, or family..."
                aria-label="Search DSA problems"
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setGroupByFamily((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  groupByFamily
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Group by Family
              </button>

              <button
                type="button"
                onClick={() => setBookmarkedOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                  bookmarkedOnly
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                Bookmarked
              </button>

              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  aria-label="Table view"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md ${
                    viewMode === 'table'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  Table
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  aria-label="Card view"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md ${
                    viewMode === 'cards'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Cards
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              aria-label="Filter by topic"
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
            >
              <option value="all">All topics</option>
              {topics.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              value={difficultyFilter}
              onChange={(e) => setDifficultyFilter(e.target.value)}
              aria-label="Filter by difficulty"
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
            >
              <option value="all">All difficulties</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>

            <select
              value={listFilter}
              onChange={(e) => setListFilter(e.target.value)}
              aria-label="Filter by list"
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
            >
              <option value="all">All lists</option>
              {lists.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>

            <select
              value={premiumFilter}
              onChange={(e) =>
                setPremiumFilter(e.target.value as 'all' | 'free' | 'premium')
              }
              aria-label="Filter by premium"
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
            >
              <option value="all">Free & Premium</option>
              <option value="free">Free only</option>
              <option value="premium">Premium only</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
            >
              <option value="all">All statuses</option>
              <option value="todo">To-do</option>
              <option value="attempted">Attempted</option>
              <option value="solved">Solved</option>
              <option value="revisit">Revisit</option>
            </select>

            <span className="ml-auto text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              Showing {filteredProblems.length} of {problems.length}
            </span>
          </div>
        </div>
      )}

      {/* Problem Content */}
      {seeding ? (
        <Card padding="lg" className="text-center text-sm text-slate-500">
          Loading DSA problem bank...
        </Card>
      ) : problems.length === 0 ? (
        <EmptyState
          icon={<Code2 className="w-5 h-5" />}
          title="No DSA problems loaded"
          description="Import your prepos_dsa_problems.json file to seed your Blind 75 and extended coding bank."
          action={
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Upload className="w-3.5 h-3.5" />
              Import DSA JSON
            </button>
          }
        />
      ) : filteredProblems.length === 0 ? (
        <EmptyState
          icon={<Search className="w-5 h-5" />}
          title={
            reviseTodayOnly
              ? 'Nothing due for spaced revision today'
              : 'No DSA problems match your filters'
          }
          description={
            reviseTodayOnly
              ? 'Solved problems resurface here after 3, 7, and 21 days (or immediately when marked Revisit).'
              : 'Try resetting your filters or search query.'
          }
          action={
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setTopicFilter('all');
                setDifficultyFilter('all');
                setListFilter('all');
                setPremiumFilter('all');
                setStatusFilter('all');
                setBookmarkedOnly(false);
                setReviseTodayOnly(false);
              }}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Reset Filters
            </button>
          }
        />
      ) : groupByFamily ? (
        <div className="space-y-6">
          {familyGroups.map((group) => {
            const solvedCount = group.items.filter(
              (p) => progress[p.id]?.status === 'solved'
            ).length;
            return (
              <div key={group.name} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {group.isFamily ? `Do these together — ${group.name}` : group.name}
                    </h2>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {solvedCount}/{group.items.length} solved
                  </span>
                </div>

                {viewMode === 'table' ? (
                  <Table
                    columns={tableColumns}
                    data={group.items}
                    rowKey={(p) => p.id}
                    onRowClick={(p) => setActiveProblemId(p.id)}
                  />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {group.items.map(renderProblemCard)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : viewMode === 'table' ? (
        <Table
          columns={tableColumns}
          data={filteredProblems}
          rowKey={(p) => p.id}
          onRowClick={(p) => setActiveProblemId(p.id)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredProblems.map(renderProblemCard)}
        </div>
      )}

      {/* Problem Detail Modal */}
      <DsaDetailModal
        problem={activeProblem}
        progress={activeProblem ? progress[activeProblem.id] : undefined}
        onClose={() => setActiveProblemId(null)}
        onStatusChange={handleStatusChange}
        onUpdateProgress={handleUpdateProgress}
        onMarkRevised={handleMarkRevised}
      />

      {/* Import JSON Modal */}
      <Modal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Import DSA Problems JSON"
        subtitle="Merges problems by id while preserving all of your statuses, attempts, notes, and bookmarks."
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
              onClick={handleImportJson}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              Merge & Import
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Upload a JSON file or paste JSON matching prepos_dsa_problems.json
            </span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              <Upload className="w-3.5 h-3.5" />
              Choose .json File
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>
          <textarea
            rows={10}
            value={importJsonText}
            onChange={(e) => setImportJsonText(e.target.value)}
            placeholder='{ "problems": [ { "id": "lc-1", "lc": 1, "title": "Two Sum", ... } ] }'
            className="w-full p-3 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
        </div>
      </Modal>
    </div>
  );
}
