import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  RotateCcw,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  Card,
  EmptyState,
  MarkdownView,
  Modal,
  ProgressBar,
  Tabs,
  useToast,
} from '../../components';
import { usePrepOS } from '../../core/store';
import type { ModuleViewProps } from '../../core/types';
import { copyToClipboard } from '../../lib/prompts';
import { SqlAiLabPane } from './SqlAiLabPane';
import { SqlTheoryFlashcards } from './SqlTheoryFlashcards';
import {
  applyClassicSelfRating,
  createInitialSqlSlice,
  getDefaultSqlProgress,
  isSqlDueForRevision,
  markSqlRevised,
  mergeSqlBank,
  parseSqlBankJson,
  updateSqlStatus,
} from './storage';
import type {
  ClassicSelfRating,
  SqlClassicQuery,
  SqlDifficulty,
  SqlItemProgress,
  SqlLeetCodeItem,
  SqlSlice,
  SqlStatus,
  TheoryMastery,
} from './types';

const DIFFICULTY_TEXT: Record<SqlDifficulty, string> = {
  Easy: 'text-emerald-700 dark:text-emerald-400',
  Medium: 'text-amber-700 dark:text-amber-400',
  Hard: 'text-red-700 dark:text-red-400',
};

const STATUS_TEXT: Record<SqlStatus, string> = {
  todo: 'text-slate-500 dark:text-slate-400',
  attempted: 'text-amber-700 dark:text-amber-400',
  solved: 'text-emerald-700 dark:text-emerald-400',
  revisit: 'text-rose-700 dark:text-rose-400',
};

const GROUP_BAR_COLORS = [
  'bg-blue-600',
  'bg-emerald-600',
  'bg-indigo-600',
  'bg-cyan-600',
  'bg-teal-600',
  'bg-amber-500',
  'bg-violet-600',
];

export function SqlModuleView({ moduleId }: ModuleViewProps) {
  const { getModuleSlice, setModuleSlice } = usePrepOS();
  const { showToast } = useToast();

  const slice = getModuleSlice<SqlSlice>(moduleId, createInitialSqlSlice());
  const leetcodeSql50 = slice?.leetcodeSql50 ?? [];
  const classicQueries = slice?.classicQueries ?? [];
  const theory = slice?.theory ?? [];
  const sampleSchema = slice?.sampleSchema ?? '';
  const progress = slice?.progress ?? {};
  const theoryProgress = slice?.theoryProgress ?? {};

  const [seeding, setSeeding] = useState(false);
  const [activeTab, setActiveTab] = useState('sql50');
  const [reviseTodayOnly, setReviseTodayOnly] = useState(false);

  // SQL 50 filters
  const [sql50Search, setSql50Search] = useState('');
  const [sql50Diff, setSql50Diff] = useState('all');
  const [sql50Status, setSql50Status] = useState('all');
  const [sql50Bookmarked, setSql50Bookmarked] = useState(false);

  // Classic Queries filters & state
  const [classicSearch, setClassicSearch] = useState('');
  const [classicDiff, setClassicDiff] = useState('all');
  const [classicConcept, setClassicConcept] = useState('all');
  const [classicStatus, setClassicStatus] = useState('all');
  const [classicBookmarked, setClassicBookmarked] = useState(false);
  const [schemaExpanded, setSchemaExpanded] = useState(false);
  const [revealedSolutions, setRevealedSolutions] = useState<Record<string, boolean>>({});

  // Notes Modal (works for both SQL 50 and Classic Queries)
  const [noteModalItem, setNoteModalItem] = useState<{
    id: string;
    title: string;
    subtitle: string;
    url?: string;
  } | null>(null);
  const [notePreview, setNotePreview] = useState(false);

  // AI Lab pre-filled context
  const [reviewContext, setReviewContext] = useState('');

  // Import JSON modal
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Seed from /data/prepos_sql_problems.json on FIRST LOAD ONLY
  useEffect(() => {
    const isEmpty =
      leetcodeSql50.length === 0 &&
      classicQueries.length === 0 &&
      theory.length === 0;
    if (slice?.seeded || !isEmpty) return;

    let cancelled = false;
    setSeeding(true);
    fetch('/data/prepos_sql_problems.json')
      .then((res) => {
        if (!res.ok) throw new Error('Seed file unavailable');
        return res.json();
      })
      .then((json: unknown) => {
        if (cancelled) return;
        const parsed = parseSqlBankJson(json);
        if (!parsed.error) {
          setModuleSlice<SqlSlice>(moduleId, (prev) => {
            const base = prev ?? createInitialSqlSlice();
            const stillEmpty =
              base.leetcodeSql50.length === 0 &&
              base.classicQueries.length === 0 &&
              base.theory.length === 0;
            if (base.seeded || !stillEmpty) return base;
            return {
              ...base,
              seeded: true,
              sampleSchema: parsed.sampleSchema ?? '',
              leetcodeSql50: parsed.leetcodeSql50,
              classicQueries: parsed.classicQueries,
              theory: parsed.theory,
            };
          });
        }
      })
      .catch(() => {
        // Leave empty state with Import JSON button
      })
      .finally(() => {
        if (!cancelled) setSeeding(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    slice?.seeded,
    leetcodeSql50.length,
    classicQueries.length,
    theory.length,
    moduleId,
    setModuleSlice,
  ]);

  // Metrics
  const metrics = useMemo(() => {
    const sql50Solved = leetcodeSql50.filter(
      (i) => progress[i.id]?.status === 'solved'
    ).length;
    const classicSolved = classicQueries.filter(
      (q) => progress[q.id]?.status === 'solved'
    ).length;
    const theoryMastered = theory.filter(
      (t) => theoryProgress[t.id]?.mastery === 'know-it'
    ).length;
    const dueSql50 = leetcodeSql50.filter((i) =>
      isSqlDueForRevision(progress[i.id])
    ).length;
    const dueClassic = classicQueries.filter((q) =>
      isSqlDueForRevision(progress[q.id])
    ).length;
    return {
      sql50Solved,
      classicSolved,
      theoryMastered,
      dueTotal: dueSql50 + dueClassic,
    };
  }, [leetcodeSql50, classicQueries, theory, progress, theoryProgress]);

  // SQL 50 grouping & filtering
  const sql50Groups = useMemo(() => {
    const q = sql50Search.trim().toLowerCase();
    const order: string[] = [];
    const grouped = new Map<string, SqlLeetCodeItem[]>();
    const totalsByGroup = new Map<string, { total: number; solved: number }>();

    for (const item of leetcodeSql50) {
      if (!totalsByGroup.has(item.group)) {
        order.push(item.group);
        totalsByGroup.set(item.group, { total: 0, solved: 0 });
      }
      const stat = totalsByGroup.get(item.group)!;
      stat.total += 1;
      if (progress[item.id]?.status === 'solved') stat.solved += 1;

      const prog = progress[item.id] ?? getDefaultSqlProgress();
      if (reviseTodayOnly && !isSqlDueForRevision(prog)) continue;
      if (sql50Diff !== 'all' && item.difficulty !== sql50Diff) continue;
      if (sql50Status !== 'all' && prog.status !== sql50Status) continue;
      if (sql50Bookmarked && !prog.bookmarked) continue;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !String(item.lc).includes(q) &&
        !item.group.toLowerCase().includes(q)
      ) {
        continue;
      }

      const list = grouped.get(item.group) ?? [];
      list.push(item);
      grouped.set(item.group, list);
    }

    return order
      .map((group, idx) => ({
        group,
        items: grouped.get(group) ?? [],
        total: totalsByGroup.get(group)?.total ?? 0,
        solved: totalsByGroup.get(group)?.solved ?? 0,
        barColor: GROUP_BAR_COLORS[idx % GROUP_BAR_COLORS.length],
      }))
      .filter((g) => g.items.length > 0);
  }, [
    leetcodeSql50,
    progress,
    sql50Search,
    sql50Diff,
    sql50Status,
    sql50Bookmarked,
    reviseTodayOnly,
  ]);

  // Classic Queries concepts & filtering
  const allConcepts = useMemo(() => {
    const set = new Set<string>();
    for (const item of classicQueries) {
      for (const c of item.concepts) set.add(c);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [classicQueries]);

  const filteredClassics = useMemo(() => {
    const q = classicSearch.trim().toLowerCase();
    return classicQueries.filter((item) => {
      const prog = progress[item.id] ?? getDefaultSqlProgress();
      if (reviseTodayOnly && !isSqlDueForRevision(prog)) return false;
      if (classicDiff !== 'all' && item.difficulty !== classicDiff) return false;
      if (classicConcept !== 'all' && !item.concepts.includes(classicConcept))
        return false;
      if (classicStatus !== 'all' && prog.status !== classicStatus) return false;
      if (classicBookmarked && !prog.bookmarked) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.question.toLowerCase().includes(q) ||
        item.concepts.some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [
    classicQueries,
    progress,
    classicSearch,
    classicDiff,
    classicConcept,
    classicStatus,
    classicBookmarked,
    reviseTodayOnly,
  ]);

  // Progress mutators
  const handleStatusChange = (itemId: string, nextStatus: SqlStatus) => {
    setModuleSlice<SqlSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialSqlSlice();
      return {
        ...base,
        progress: {
          ...base.progress,
          [itemId]: updateSqlStatus(base.progress[itemId], nextStatus),
        },
      };
    });
  };

  const handleClassicRating = (itemId: string, rating: ClassicSelfRating) => {
    setModuleSlice<SqlSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialSqlSlice();
      return {
        ...base,
        progress: {
          ...base.progress,
          [itemId]: applyClassicSelfRating(base.progress[itemId], rating),
        },
      };
    });
  };

  const handleMarkRevised = (itemId: string) => {
    setModuleSlice<SqlSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialSqlSlice();
      return {
        ...base,
        progress: {
          ...base.progress,
          [itemId]: markSqlRevised(base.progress[itemId]),
        },
      };
    });
    showToast('Marked revised — scheduled next spaced revision.', {
      variant: 'success',
    });
  };

  const handleUpdateProgress = (
    itemId: string,
    patch: Partial<SqlItemProgress>
  ) => {
    setModuleSlice<SqlSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialSqlSlice();
      const cur = base.progress[itemId] ?? getDefaultSqlProgress();
      return {
        ...base,
        progress: {
          ...base.progress,
          [itemId]: { ...cur, ...patch },
        },
      };
    });
  };

  const handleRateTheory = (cardId: string, mastery: TheoryMastery) => {
    setModuleSlice<SqlSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialSqlSlice();
      return {
        ...base,
        theoryProgress: {
          ...base.theoryProgress,
          [cardId]: {
            mastery,
            lastReviewedAt: new Date().toISOString(),
          },
        },
      };
    });
  };

  const handleSaveGeneratedQueries = (newQueries: SqlClassicQuery[]) => {
    setModuleSlice<SqlSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialSqlSlice();
      return {
        ...base,
        seeded: true,
        classicQueries: [...newQueries, ...base.classicQueries],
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

    const parsed = parseSqlBankJson(parsedRaw);
    if (parsed.error) {
      showToast(parsed.error, { variant: 'error' });
      return;
    }

    const { nextSlice, summary } = mergeSqlBank(
      slice ?? createInitialSqlSlice(),
      parsed
    );
    setModuleSlice<SqlSlice>(moduleId, nextSlice);
    setImportModalOpen(false);
    setImportJsonText('');
    showToast(`Imported SQL bank: ${summary}`, { variant: 'success' });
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

  const jumpToReviewLab = (contextText: string) => {
    setReviewContext(contextText);
    setActiveTab('ai-lab');
  };

  const activeNoteProgress = noteModalItem
    ? progress[noteModalItem.id] ?? getDefaultSqlProgress()
    : null;

  const isBankEmpty =
    leetcodeSql50.length === 0 &&
    classicQueries.length === 0 &&
    theory.length === 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            SQL Practice
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            LeetCode SQL 50, Classic Interview Queries with sample schema, Theory flashcards, and Gemini query review.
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

      {/* Summary Bar */}
      {!isBankEmpty && (
        <Card padding="md" className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">SQL 50 Solved</p>
              <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {metrics.sql50Solved} / {leetcodeSql50.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Classic Queries</p>
              <p className="text-lg font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400">
                {metrics.classicSolved} / {classicQueries.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Theory Mastered</p>
              <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {metrics.theoryMastered} / {theory.length}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Revise Today</p>
              <p
                className={`text-lg font-bold font-mono tabular-nums ${
                  metrics.dueTotal > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {metrics.dueTotal}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setReviseTodayOnly((v) => !v);
              if (activeTab === 'theory' || activeTab === 'ai-lab') {
                setActiveTab('sql50');
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
              reviseTodayOnly
                ? 'border-amber-600 bg-amber-600 text-white'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Revise Today ({metrics.dueTotal})
          </button>
        </Card>
      )}

      {/* Main Content */}
      {seeding ? (
        <Card padding="lg" className="text-center text-sm text-slate-500">
          Loading SQL practice bank...
        </Card>
      ) : isBankEmpty ? (
        <EmptyState
          icon={<Database className="w-5 h-5" />}
          title="No SQL practice data loaded"
          description="Import your prepos_sql_problems.json file to seed LeetCode SQL 50, Classic Queries, and Theory flashcards."
          action={
            <button
              type="button"
              onClick={() => setImportModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Upload className="w-3.5 h-3.5" />
              Import SQL JSON
            </button>
          }
        />
      ) : (
        <div className="space-y-5">
          <Tabs
            variant="underline"
            activeTab={activeTab}
            onChange={setActiveTab}
            tabs={[
              { id: 'sql50', label: 'LeetCode SQL 50', count: leetcodeSql50.length },
              { id: 'classic', label: 'Classic Queries', count: classicQueries.length },
              { id: 'theory', label: 'Theory Q&A', count: theory.length },
              { id: 'ai-lab', label: 'Gemini SQL Lab' },
            ]}
          />

          {/* TAB 1: LEETCODE SQL 50 */}
          {activeTab === 'sql50' && (
            <div className="space-y-5">
              <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={sql50Search}
                    onChange={(e) => setSql50Search(e.target.value)}
                    placeholder="Search SQL 50 by title, LC #, or group..."
                    aria-label="Search SQL 50"
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={sql50Diff}
                    onChange={(e) => setSql50Diff(e.target.value)}
                    aria-label="Filter SQL 50 by difficulty"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="all">All difficulties</option>
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>

                  <select
                    value={sql50Status}
                    onChange={(e) => setSql50Status(e.target.value)}
                    aria-label="Filter SQL 50 by status"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="all">All statuses</option>
                    <option value="todo">To-do</option>
                    <option value="attempted">Attempted</option>
                    <option value="solved">Solved</option>
                    <option value="revisit">Revisit</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setSql50Bookmarked((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      sql50Bookmarked
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    Bookmarked
                  </button>
                </div>
              </div>

              {sql50Groups.length === 0 ? (
                <EmptyState
                  icon={<Search className="w-5 h-5" />}
                  title={
                    reviseTodayOnly
                      ? 'No SQL 50 problems due for revision today'
                      : 'No SQL 50 problems match your filters'
                  }
                  description="Clear your filters or switch Revise Today off to browse the full SQL 50 list."
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        setSql50Search('');
                        setSql50Diff('all');
                        setSql50Status('all');
                        setSql50Bookmarked(false);
                        setReviseTodayOnly(false);
                      }}
                      className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    >
                      Reset Filters
                    </button>
                  }
                />
              ) : (
                <div className="space-y-5">
                  {sql50Groups.map((g) => (
                    <Card key={g.group} padding="none" className="overflow-hidden">
                      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60">
                        <ProgressBar
                          label={g.group}
                          value={g.solved}
                          max={g.total}
                          barColorClass={g.barColor}
                        />
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {g.items.map((item) => {
                          const prog = progress[item.id] ?? getDefaultSqlProgress();
                          const due = isSqlDueForRevision(prog);
                          return (
                            <div
                              key={item.id}
                              className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                            >
                              <div className="flex items-start sm:items-center gap-3 min-w-0">
                                <select
                                  value={prog.status}
                                  aria-label={`Status for ${item.title}`}
                                  onChange={(e) =>
                                    handleStatusChange(
                                      item.id,
                                      e.target.value as SqlStatus
                                    )
                                  }
                                  className={`text-xs font-medium bg-transparent border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 shrink-0 ${STATUS_TEXT[prog.status]}`}
                                >
                                  <option value="todo">To-do</option>
                                  <option value="attempted">Attempted</option>
                                  <option value="solved">Solved</option>
                                  <option value="revisit">Revisit</option>
                                </select>

                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono text-xs tabular-nums text-slate-400">
                                      #{item.lc}
                                    </span>
                                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                      {item.title}
                                    </span>
                                    <span
                                      className={`text-xs font-semibold ${DIFFICULTY_TEXT[item.difficulty]}`}
                                    >
                                      {item.difficulty}
                                    </span>
                                  </div>
                                  {prog.notes && (
                                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                      {prog.notes}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-3 shrink-0 sm:justify-end">
                                {due && (
                                  <button
                                    type="button"
                                    onClick={() => handleMarkRevised(item.id)}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Revised
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    jumpToReviewLab(
                                      `LeetCode #${item.lc}: ${item.title} (${item.group})`
                                    )
                                  }
                                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400"
                                >
                                  <Sparkles className="w-3.5 h-3.5" />
                                  Review SQL
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setNotePreview(false);
                                    setNoteModalItem({
                                      id: item.id,
                                      title: `#${item.lc} ${item.title}`,
                                      subtitle: `${item.group} · ${item.difficulty}`,
                                      url: item.url,
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400"
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  Notes
                                </button>

                                <a
                                  href={item.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                                >
                                  LeetCode
                                  <ExternalLink className="w-3 h-3" />
                                </a>

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateProgress(item.id, {
                                      bookmarked: !prog.bookmarked,
                                    })
                                  }
                                  aria-label={`Bookmark ${item.title}`}
                                  className={`p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 ${
                                    prog.bookmarked
                                      ? 'text-blue-600 dark:text-blue-400'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  <Bookmark
                                    className={`w-3.5 h-3.5 ${
                                      prog.bookmarked ? 'fill-current' : ''
                                    }`}
                                  />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: CLASSIC QUERIES */}
          {activeTab === 'classic' && (
            <div className="space-y-5">
              {/* Collapsible Sample Schema */}
              {sampleSchema && (
                <Card padding="md" className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSchemaExpanded((v) => !v)}
                      className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100"
                    >
                      {schemaExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                      Sample Schema (tables used by Classic Queries)
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        await copyToClipboard(sampleSchema);
                        showToast('Sample schema copied to clipboard.', {
                          variant: 'success',
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Copy Schema
                    </button>
                  </div>

                  {schemaExpanded && (
                    <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto whitespace-pre-wrap">
                      {sampleSchema}
                    </pre>
                  )}
                </Card>
              )}

              {/* Classic Filters */}
              <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={classicSearch}
                    onChange={(e) => setClassicSearch(e.target.value)}
                    placeholder="Search classic queries by title, question, or concept..."
                    aria-label="Search classic SQL queries"
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={classicConcept}
                    onChange={(e) => setClassicConcept(e.target.value)}
                    aria-label="Filter classic queries by concept"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="all">All concepts</option>
                    {allConcepts.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>

                  <select
                    value={classicDiff}
                    onChange={(e) => setClassicDiff(e.target.value)}
                    aria-label="Filter classic queries by difficulty"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="all">All difficulties</option>
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>

                  <select
                    value={classicStatus}
                    onChange={(e) => setClassicStatus(e.target.value)}
                    aria-label="Filter classic queries by status"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                  >
                    <option value="all">All statuses</option>
                    <option value="todo">To-do</option>
                    <option value="attempted">Attempted</option>
                    <option value="solved">Solved</option>
                    <option value="revisit">Revisit</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setClassicBookmarked((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      classicBookmarked
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    Bookmarked
                  </button>
                </div>
              </div>

              {filteredClassics.length === 0 ? (
                <EmptyState
                  icon={<Search className="w-5 h-5" />}
                  title="No classic queries match your filters"
                  description="Reset filters or generate 5 new SQL interview questions in the Gemini SQL Lab tab."
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        setClassicSearch('');
                        setClassicDiff('all');
                        setClassicConcept('all');
                        setClassicStatus('all');
                        setClassicBookmarked(false);
                        setReviseTodayOnly(false);
                      }}
                      className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    >
                      Reset Filters
                    </button>
                  }
                />
              ) : (
                <div className="space-y-4">
                  {filteredClassics.map((q) => {
                    const prog = progress[q.id] ?? getDefaultSqlProgress();
                    const revealed = Boolean(revealedSolutions[q.id]);
                    const due = isSqlDueForRevision(prog);
                    return (
                      <Card key={q.id} padding="md" className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                              <span
                                className={`font-semibold ${DIFFICULTY_TEXT[q.difficulty]}`}
                              >
                                {q.difficulty}
                              </span>
                              {q.concepts.length > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{q.concepts.join(' / ')}</span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span className={`font-medium ${STATUS_TEXT[prog.status]}`}>
                                {prog.status === 'todo'
                                  ? 'To-do'
                                  : prog.status === 'attempted'
                                  ? 'Attempted'
                                  : prog.status === 'solved'
                                  ? 'Solved'
                                  : 'Revisit'}
                              </span>
                            </div>
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {q.title}
                            </h3>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateProgress(q.id, {
                                bookmarked: !prog.bookmarked,
                              })
                            }
                            aria-label={`Bookmark ${q.title}`}
                            className={`p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 ${
                              prog.bookmarked
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-slate-400'
                            }`}
                          >
                            <Bookmark
                              className={`w-4 h-4 ${
                                prog.bookmarked ? 'fill-current' : ''
                              }`}
                            />
                          </button>
                        </div>

                        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          {q.question}
                        </p>

                        {/* Reveal Solution Toggle */}
                        <div className="flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedSolutions((prev) => ({
                                ...prev,
                                [q.id]: !prev[q.id],
                              }))
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            {revealed ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                Hide solution
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5" />
                                Reveal solution
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              jumpToReviewLab(`${q.title}: ${q.question}`)
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            Review my query with Gemini
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setNotePreview(false);
                              setNoteModalItem({
                                id: q.id,
                                title: q.title,
                                subtitle: `${q.difficulty} · ${q.concepts.join(', ')}`,
                              });
                            }}
                            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-blue-600"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            {prog.notes ? 'Edit notes' : 'Add notes'}
                          </button>
                        </div>

                        {revealed && (
                          <div className="space-y-2 pt-1">
                            <div className="relative">
                              <button
                                type="button"
                                onClick={async () => {
                                  await copyToClipboard(q.solution);
                                  showToast('SQL solution copied.', {
                                    variant: 'success',
                                  });
                                }}
                                className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded bg-slate-800 text-slate-200 hover:bg-slate-700"
                              >
                                <Copy className="w-3 h-3" />
                                Copy
                              </button>
                              <pre className="p-3.5 pr-20 rounded-lg bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto whitespace-pre-wrap">
                                {q.solution}
                              </pre>
                            </div>
                            {q.note && (
                              <p className="text-xs text-slate-600 dark:text-slate-400">
                                <span className="font-semibold text-slate-700 dark:text-slate-300">
                                  Interview Note:
                                </span>{' '}
                                {q.note}
                              </p>
                            )}
                          </div>
                        )}

                        {/* Self-rating & Revision footer */}
                        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">
                              Self-rate:
                            </span>
                            <button
                              type="button"
                              onClick={() => handleClassicRating(q.id, 'got-it')}
                              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                                prog.selfRating === 'got-it'
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-500'
                              }`}
                            >
                              Got it
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleClassicRating(q.id, 'needed-hints')
                              }
                              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                                prog.selfRating === 'needed-hints'
                                  ? 'border-amber-600 bg-amber-600 text-white'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-500'
                              }`}
                            >
                              Needed hints
                            </button>
                            <button
                              type="button"
                              onClick={() => handleClassicRating(q.id, 'missed')}
                              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                                prog.selfRating === 'missed'
                                  ? 'border-rose-600 bg-rose-600 text-white'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-rose-500'
                              }`}
                            >
                              Missed
                            </button>
                          </div>

                          {due && (
                            <button
                              type="button"
                              onClick={() => handleMarkRevised(q.id)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Mark Revised Today
                            </button>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: THEORY Q&A FLASHCARDS */}
          {activeTab === 'theory' && (
            <SqlTheoryFlashcards
              cards={theory}
              theoryProgress={theoryProgress}
              onRateCard={handleRateTheory}
            />
          )}

          {/* TAB 4: GEMINI SQL LAB */}
          {activeTab === 'ai-lab' && (
            <SqlAiLabPane
              sampleSchema={sampleSchema}
              initialReviewContext={reviewContext}
              onSaveGeneratedQueries={handleSaveGeneratedQueries}
            />
          )}
        </div>
      )}

      {/* Notes & Revision Modal */}
      <Modal
        open={Boolean(noteModalItem)}
        onClose={() => setNoteModalItem(null)}
        title={noteModalItem?.title ?? 'SQL Notes'}
        subtitle={noteModalItem?.subtitle}
        size="lg"
        footer={
          <div className="flex items-center justify-between w-full">
            {noteModalItem?.url ? (
              <a
                href={noteModalItem.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Open on LeetCode
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => setNoteModalItem(null)}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              Done
            </button>
          </div>
        }
      >
        {noteModalItem && activeNoteProgress && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800 text-xs">
              <div className="flex items-center gap-3 text-slate-600 dark:text-slate-400">
                <span>
                  Attempts:{' '}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    {activeNoteProgress.attempts}
                  </strong>
                </span>
                {activeNoteProgress.nextRevisionAt && (
                  <span>
                    Next revision:{' '}
                    <strong className="font-mono text-slate-900 dark:text-slate-100">
                      {activeNoteProgress.nextRevisionAt.slice(0, 10)}
                    </strong>
                  </span>
                )}
              </div>

              {isSqlDueForRevision(activeNoteProgress) && (
                <button
                  type="button"
                  onClick={() => handleMarkRevised(noteModalItem.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Mark Revised Today
                </button>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Personal Notes & SQL Patterns (Markdown)
                </label>
                <button
                  type="button"
                  onClick={() => setNotePreview((v) => !v)}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  {notePreview ? 'Edit' : 'Preview'}
                </button>
              </div>

              {notePreview ? (
                <div className="min-h-[160px] p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                  {activeNoteProgress.notes.trim() ? (
                    <MarkdownView content={activeNoteProgress.notes} />
                  ) : (
                    <p className="text-xs text-slate-400">No notes added yet.</p>
                  )}
                </div>
              ) : (
                <textarea
                  rows={8}
                  value={activeNoteProgress.notes}
                  onChange={(e) =>
                    handleUpdateProgress(noteModalItem.id, {
                      notes: e.target.value,
                    })
                  }
                  placeholder="Write down edge cases (NULLs, ties, LEFT JOIN vs WHERE filter), window function framing, or your optimal query..."
                  className="w-full p-3 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Import JSON Modal */}
      <Modal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        title="Import SQL Bank JSON"
        subtitle="Merges SQL 50, Classic Queries, and Theory items by id while preserving all progress, ratings, and notes."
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
              Upload a JSON file or paste JSON matching prepos_sql_problems.json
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
            placeholder='{ "sampleSchema": "...", "leetcodeSql50": [...], "classicQueries": [...], "theory": [...] }'
            className="w-full p-3 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
        </div>
      </Modal>
    </div>
  );
}
