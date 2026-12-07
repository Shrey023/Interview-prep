import type {
  ClassicSelfRating,
  SqlClassicQuery,
  SqlDifficulty,
  SqlItemProgress,
  SqlLeetCodeItem,
  SqlSlice,
  SqlStatus,
  SqlTheoryCard,
} from './types';

export const SQL_REVISION_DAYS = [3, 7, 21] as const;

export function createInitialSqlSlice(): SqlSlice {
  return {
    seeded: false,
    sampleSchema: '',
    leetcodeSql50: [],
    classicQueries: [],
    theory: [],
    progress: {},
    theoryProgress: {},
  };
}

export function getDefaultSqlProgress(): SqlItemProgress {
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

function addDaysIso(baseIso: string, days: number): string {
  return new Date(
    new Date(baseIso).getTime() + days * 24 * 60 * 60 * 1000
  ).toISOString();
}

export function updateSqlStatus(
  prev: SqlItemProgress | undefined,
  nextStatus: SqlStatus,
  nowIso = new Date().toISOString()
): SqlItemProgress {
  const base = prev ?? getDefaultSqlProgress();

  if (nextStatus === 'solved') {
    const nextStage = base.lastSolved ? Math.min(base.revisionStage + 1, 3) : 0;
    const nextRevisionAt =
      nextStage < SQL_REVISION_DAYS.length
        ? addDaysIso(nowIso, SQL_REVISION_DAYS[nextStage])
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

export function applyClassicSelfRating(
  prev: SqlItemProgress | undefined,
  rating: ClassicSelfRating,
  nowIso = new Date().toISOString()
): SqlItemProgress {
  const base = prev ?? getDefaultSqlProgress();
  if (rating === 'got-it') {
    return {
      ...updateSqlStatus(base, 'solved', nowIso),
      selfRating: rating,
    };
  }
  if (rating === 'needed-hints') {
    return {
      ...updateSqlStatus(base, 'attempted', nowIso),
      selfRating: rating,
      nextRevisionAt: addDaysIso(nowIso, 3),
    };
  }
  return {
    ...updateSqlStatus(base, 'revisit', nowIso),
    selfRating: rating,
  };
}

export function markSqlRevised(
  prev: SqlItemProgress | undefined,
  nowIso = new Date().toISOString()
): SqlItemProgress {
  const base = prev ?? getDefaultSqlProgress();
  const nextStage = Math.min(base.revisionStage + 1, 3);
  const nextRevisionAt =
    nextStage < SQL_REVISION_DAYS.length
      ? addDaysIso(nowIso, SQL_REVISION_DAYS[nextStage])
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

export function isSqlDueForRevision(
  prog: SqlItemProgress | undefined,
  nowMs = Date.now()
): boolean {
  if (!prog) return false;
  if (prog.status === 'revisit') return true;
  if (
    prog.nextRevisionAt &&
    new Date(prog.nextRevisionAt).getTime() <= nowMs
  ) {
    return true;
  }
  return false;
}

function normalizeDifficulty(raw: unknown): SqlDifficulty {
  if (raw === 'Easy' || raw === 'Medium' || raw === 'Hard') return raw;
  return 'Medium';
}

export interface ParsedSqlPayload {
  sampleSchema?: string;
  leetcodeSql50: SqlLeetCodeItem[];
  classicQueries: SqlClassicQuery[];
  theory: SqlTheoryCard[];
  error?: string;
}

export function parseSqlBankJson(raw: unknown): ParsedSqlPayload {
  if (!raw || typeof raw !== 'object') {
    return {
      leetcodeSql50: [],
      classicQueries: [],
      theory: [],
      error: 'Expected a JSON object matching prepos_sql_problems.json.',
    };
  }

  const obj = raw as Record<string, unknown>;
  const sampleSchema =
    typeof obj.sampleSchema === 'string' ? obj.sampleSchema : undefined;

  const leetcodeSql50: SqlLeetCodeItem[] = [];
  if (Array.isArray(obj.leetcodeSql50)) {
    for (const item of obj.leetcodeSql50) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      if (typeof r.id !== 'string' || typeof r.title !== 'string') continue;
      const slug =
        typeof r.slug === 'string' && r.slug.trim()
          ? r.slug.trim()
          : r.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      leetcodeSql50.push({
        id: r.id.trim(),
        lc: typeof r.lc === 'number' ? r.lc : 0,
        title: r.title.trim(),
        slug,
        difficulty: normalizeDifficulty(r.difficulty),
        group: typeof r.group === 'string' && r.group.trim() ? r.group.trim() : 'General',
        url:
          typeof r.url === 'string' && r.url.trim()
            ? r.url.trim()
            : `https://leetcode.com/problems/${slug}/`,
      });
    }
  }

  const classicQueries: SqlClassicQuery[] = [];
  if (Array.isArray(obj.classicQueries)) {
    for (const item of obj.classicQueries) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      if (
        typeof r.id !== 'string' ||
        typeof r.title !== 'string' ||
        typeof r.question !== 'string'
      ) {
        continue;
      }
      classicQueries.push({
        id: r.id.trim(),
        title: r.title.trim(),
        difficulty: normalizeDifficulty(r.difficulty),
        concepts: Array.isArray(r.concepts)
          ? r.concepts.filter((c): c is string => typeof c === 'string')
          : [],
        question: r.question.trim(),
        solution: typeof r.solution === 'string' ? r.solution : '',
        note: typeof r.note === 'string' ? r.note : '',
      });
    }
  }

  const theory: SqlTheoryCard[] = [];
  if (Array.isArray(obj.theory)) {
    for (const item of obj.theory) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      if (
        typeof r.id !== 'string' ||
        typeof r.question !== 'string' ||
        typeof r.answer !== 'string'
      ) {
        continue;
      }
      theory.push({
        id: r.id.trim(),
        question: r.question.trim(),
        answer: r.answer.trim(),
      });
    }
  }

  if (
    leetcodeSql50.length === 0 &&
    classicQueries.length === 0 &&
    theory.length === 0
  ) {
    return {
      leetcodeSql50: [],
      classicQueries: [],
      theory: [],
      error:
        'No valid leetcodeSql50, classicQueries, or theory entries found in JSON.',
    };
  }

  return { sampleSchema, leetcodeSql50, classicQueries, theory };
}

function mergeById<T extends { id: string }>(
  existing: T[],
  incoming: T[]
): { merged: T[]; added: number; updated: number } {
  const map = new Map<string, T>();
  for (const item of existing) map.set(item.id, item);

  let added = 0;
  let updated = 0;
  for (const item of incoming) {
    if (map.has(item.id)) updated++;
    else added++;
    map.set(item.id, item);
  }
  return { merged: Array.from(map.values()), added, updated };
}

export function mergeSqlBank(
  existing: SqlSlice,
  incoming: ParsedSqlPayload
): { nextSlice: SqlSlice; summary: string } {
  const lcRes = mergeById(existing.leetcodeSql50, incoming.leetcodeSql50);
  const classicRes = mergeById(existing.classicQueries, incoming.classicQueries);
  const theoryRes = mergeById(existing.theory, incoming.theory);

  const totalAdded = lcRes.added + classicRes.added + theoryRes.added;
  const totalUpdated = lcRes.updated + classicRes.updated + theoryRes.updated;

  return {
    nextSlice: {
      ...existing,
      seeded: true,
      sampleSchema: incoming.sampleSchema ?? existing.sampleSchema,
      leetcodeSql50: lcRes.merged,
      classicQueries: classicRes.merged,
      theory: theoryRes.merged,
    },
    summary: `${totalAdded} added, ${totalUpdated} updated (all progress & notes preserved)`,
  };
}
