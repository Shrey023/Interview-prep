import type { ModuleManifest } from '../../core/types';
import { SqlModuleView } from './SqlModuleView';
import { createInitialSqlSlice, isSqlDueForRevision } from './storage';
import type { SqlSlice } from './types';

export const sqlManifest: ModuleManifest = {
  id: 'sql',
  name: 'SQL Practice',
  icon: 'Database',
  route: '/sql',
  defaultEnabled: true,
  description:
    'LeetCode SQL 50, classic interview queries with schema, theory flashcards, and Gemini query reviewer.',
  component: SqlModuleView,
  createInitialSlice: createInitialSqlSlice,
  getDashboardWidget: (slice) => {
    const data = slice as SqlSlice | undefined;
    const sql50 = data?.leetcodeSql50 ?? [];
    const classics = data?.classicQueries ?? [];
    const prog = data?.progress ?? {};
    const solved =
      sql50.filter((i) => prog[i.id]?.status === 'solved').length +
      classics.filter((q) => prog[q.id]?.status === 'solved').length;
    const total = sql50.length + classics.length;
    const due =
      sql50.filter((i) => isSqlDueForRevision(prog[i.id])).length +
      classics.filter((q) => isSqlDueForRevision(prog[q.id])).length;

    return {
      moduleId: 'sql',
      title: 'SQL Practice',
      metric: `${solved}/${total}`,
      summary: `${due} due for spaced revision`,
      route: '/sql',
    };
  },
  getCopilotSummary: (slice) => {
    const data = slice as SqlSlice | undefined;
    const sql50 = data?.leetcodeSql50 ?? [];
    const classics = data?.classicQueries ?? [];
    const theory = data?.theory ?? [];
    const prog = data?.progress ?? {};
    const theoryProg = data?.theoryProgress ?? {};

    const sql50Solved = sql50.filter((i) => prog[i.id]?.status === 'solved').length;
    const classicSolved = classics.filter((q) => prog[q.id]?.status === 'solved').length;
    const theoryMastered = theory.filter(
      (t) => theoryProg[t.id]?.mastery === 'know-it'
    ).length;
    const dueForRevision =
      sql50.filter((i) => isSqlDueForRevision(prog[i.id])).length +
      classics.filter((q) => isSqlDueForRevision(prog[q.id])).length;

    const groupCounts = new Map<string, { total: number; solved: number }>();
    for (const item of sql50) {
      const entry = groupCounts.get(item.group) ?? { total: 0, solved: 0 };
      entry.total += 1;
      if (prog[item.id]?.status === 'solved') entry.solved += 1;
      groupCounts.set(item.group, entry);
    }

    const weakestGroups = Array.from(groupCounts.entries())
      .map(([group, c]) => ({
        group,
        solved: c.solved,
        total: c.total,
        pct: Math.round((c.solved / Math.max(1, c.total)) * 100),
      }))
      .sort((a, b) => a.pct - b.pct)
      .slice(0, 3);

    return {
      sql50Solved,
      sql50Total: sql50.length,
      classicSolved,
      classicTotal: classics.length,
      theoryMastered,
      theoryTotal: theory.length,
      dueForRevision,
      weakestGroups,
    };
  },
};
