import type { ModuleManifest } from '../../core/types';
import { DsaModuleView } from './DsaModuleView';
import { createInitialDsaSlice, isDsaDueForRevision } from './storage';
import type { DsaSlice } from './types';

export const dsaManifest: ModuleManifest = {
  id: 'dsa',
  name: 'Coding Practice (DSA)',
  icon: 'Code2',
  route: '/dsa',
  defaultEnabled: true,
  description:
    'Blind 75 & extended coding bank with family grouping, 3/7/21-day revision, and Gemini JS/C++ coaching.',
  component: DsaModuleView,
  createInitialSlice: createInitialDsaSlice,
  getDashboardWidget: (slice) => {
    const data = slice as DsaSlice | undefined;
    const problems = data?.problems ?? [];
    const prog = data?.progress ?? {};
    const solved = problems.filter((p) => prog[p.id]?.status === 'solved').length;
    const due = problems.filter((p) => isDsaDueForRevision(prog[p.id])).length;
    return {
      moduleId: 'dsa',
      title: 'Coding Practice (DSA)',
      metric: `${solved}/${problems.length}`,
      summary: `${due} due for spaced revision`,
      route: '/dsa',
    };
  },
  getCopilotSummary: (slice) => {
    const data = slice as DsaSlice | undefined;
    const problems = data?.problems ?? [];
    const prog = data?.progress ?? {};
    const solved = problems.filter((p) => prog[p.id]?.status === 'solved').length;
    const due = problems.filter((p) => isDsaDueForRevision(prog[p.id])).length;

    const topicCounts = new Map<string, { total: number; solved: number }>();
    for (const p of problems) {
      const entry = topicCounts.get(p.topic) ?? { total: 0, solved: 0 };
      entry.total += 1;
      if (prog[p.id]?.status === 'solved') entry.solved += 1;
      topicCounts.set(p.topic, entry);
    }

    const weakestTopics = Array.from(topicCounts.entries())
      .map(([topic, c]) => ({
        topic,
        solved: c.solved,
        total: c.total,
        pct: Math.round((c.solved / Math.max(1, c.total)) * 100),
      }))
      .sort((a, b) => a.pct - b.pct)
      .slice(0, 4);

    return {
      totalProblems: problems.length,
      solvedProblems: solved,
      dueForRevision: due,
      weakestTopics,
    };
  },
};
