import type {
  DsaDifficulty,
  DsaProblem,
  DsaProblemProgress,
  DsaSlice,
  DsaStatus,
} from './types';

export const DSA_REVISION_DAYS = [3, 7, 21] as const;

export function createInitialDsaSlice(): DsaSlice {
  return {
    seeded: false,
    problems: [],
    progress: {},
  };
}

export function getDefaultDsaProgress(): DsaProblemProgress {
  return {
    status: 'todo',
    attempts: 0,
    lastSolved: null,
    revisionStage: 0,
    nextRevisionAt: null,
    notes: '',
    bookmarked: false,
  };
}

export function addDaysIso(baseIso: string, days: number): string {
  const ms = new Date(baseIso).getTime() + days * 24 * 60 * 60 * 1000;
  return new Date(ms).toISOString();
}

/**
 * Updates problem status and schedules spaced revision (3, 7, 21 days) upon solve.
 */
export function updateDsaStatus(
  prev: DsaProblemProgress | undefined,
  nextStatus: DsaStatus,
  nowIso = new Date().toISOString()
): DsaProblemProgress {
  const base = prev ?? getDefaultDsaProgress();

  if (nextStatus === 'solved') {
    const nextStage = base.lastSolved ? Math.min(base.revisionStage + 1, 3) : 0;
    const nextRevisionAt =
      nextStage < DSA_REVISION_DAYS.length
        ? addDaysIso(nowIso, DSA_REVISION_DAYS[nextStage])
        : null;
    return {
      ...base,
      status: 'solved',
      attempts: Math.max(1, base.attempts + (base.status === 'solved' ? 0 : 1)),
      lastSolved: nowIso,
      revisionStage: nextStage,
      nextRevisionAt,
    };
  }

  if (nextStatus === 'revisit') {
    return {
      ...base,
      status: 'revisit',
      attempts: Math.max(1, base.attempts),
      revisionStage: 0,
      nextRevisionAt: nowIso,
    };
  }

  if (nextStatus === 'attempted') {
    return {
      ...base,
      status: 'attempted',
      attempts: base.attempts + (base.status === 'attempted' ? 0 : 1),
    };
  }

  return {
    ...base,
    status: 'todo',
    nextRevisionAt: null,
  };
}

/**
 * Advances a due revision item to the next interval (3d -> 7d -> 21d -> mastered).
 */
export function markDsaRevised(
  prev: DsaProblemProgress | undefined,
  nowIso = new Date().toISOString()
): DsaProblemProgress {
  const base = prev ?? getDefaultDsaProgress();
  const nextStage = Math.min(base.revisionStage + 1, 3);
  const nextRevisionAt =
    nextStage < DSA_REVISION_DAYS.length
      ? addDaysIso(nowIso, DSA_REVISION_DAYS[nextStage])
      : null;

  return {
    ...base,
    status: 'solved',
    attempts: base.attempts + 1,
    lastSolved: nowIso,
    revisionStage: nextStage,
    nextRevisionAt,
  };
}

export function isDsaDueForRevision(
  prog: DsaProblemProgress | undefined,
  nowMs = Date.now()
): boolean {
  if (!prog) return false;
  if (prog.status === 'revisit') return true;
  if (
    prog.status === 'solved' &&
    prog.nextRevisionAt &&
    new Date(prog.nextRevisionAt).getTime() <= nowMs
  ) {
    return true;
  }
  return false;
}

function normalizeDifficulty(raw: unknown): DsaDifficulty {
  if (raw === 'Easy' || raw === 'Medium' || raw === 'Hard') return raw;
  return 'Medium';
}

export function parseDsaProblemsJson(raw: unknown): {
  problems: DsaProblem[];
  error?: string;
} {
  const arr = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).problems)
      ? ((raw as Record<string, unknown>).problems as unknown[])
      : null;

  if (!arr) {
    return {
      problems: [],
      error: 'Expected a JSON object with a "problems" array (or a direct array of problems).',
    };
  }

  const parsed: DsaProblem[] = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : null;
    const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : null;
    if (!id || !title) continue;

    const slug =
      typeof obj.slug === 'string' && obj.slug.trim()
        ? obj.slug.trim()
        : title.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    parsed.push({
      id,
      lc: typeof obj.lc === 'number' ? obj.lc : 0,
      title,
      slug,
      difficulty: normalizeDifficulty(obj.difficulty),
      topic: typeof obj.topic === 'string' && obj.topic.trim() ? obj.topic.trim() : 'General',
      pattern: typeof obj.pattern === 'string' ? obj.pattern.trim() : '',
      list: typeof obj.list === 'string' && obj.list.trim() ? obj.list.trim() : 'Extended',
      premium: Boolean(obj.premium),
      family: typeof obj.family === 'string' && obj.family.trim() ? obj.family.trim() : null,
      url:
        typeof obj.url === 'string' && obj.url.trim()
          ? obj.url.trim()
          : `https://leetcode.com/problems/${slug}/`,
    });
  }

  if (parsed.length === 0) {
    return { problems: [], error: 'No valid DSA problem entries were found in the JSON.' };
  }

  return { problems: parsed };
}

/**
 * Merges incoming problems by `id` while preserving all existing user progress untouched.
 */
export function mergeDsaProblems(
  existing: DsaProblem[],
  incoming: DsaProblem[]
): { merged: DsaProblem[]; added: number; updated: number } {
  const byId = new Map<string, DsaProblem>();
  for (const p of existing) byId.set(p.id, p);

  let added = 0;
  let updated = 0;
  for (const p of incoming) {
    if (byId.has(p.id)) {
      updated++;
    } else {
      added++;
    }
    byId.set(p.id, p);
  }

  return {
    merged: Array.from(byId.values()),
    added,
    updated,
  };
}
