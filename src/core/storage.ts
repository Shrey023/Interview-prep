import {
  APP_VERSION,
  CURRENT_SCHEMA_VERSION,
  STORAGE_KEY,
  type AppSettings,
  type ChangelogEntry,
  type CustomTrackerDef,
  type CustomTrackerRow,
  type FeatureIdea,
  type ModuleConfigEntry,
  type PrepOSState,
} from './types';
import { PRIORITY_WEAK_AREAS } from './subjects';

const INITIAL_CHANGELOG: ChangelogEntry[] = [
  {
    id: 'cl-1-6-0',
    version: '1.6.0',
    date: new Date().toISOString().slice(0, 10),
    title: 'Last 2-Day Interview Prep Module',
    items: [
      'Added Last 2-Day Prep module for final pre-interview, demo, and submission readiness (Day 1: Freeze & Harden; Day 2: Package & Rehearse)',
      'Included editable Frozen Numbers & Links strip (eval summary, avg cost per diagnosis, p95 latency, live/repo URLs) and strict "Don’t Do in These 2 Days" guardrails',
      'Added timed 60-second Pitch & 5-Minute Architecture Walkthrough studio with speaking-time estimator, Known Limitations box, and Gemini polish',
      'Added Likely Interview Q&As trainer pre-loaded with all 7 project-defense questions, readiness checkboxes, and Gemini answer coaching',
    ],
  },
  {
    id: 'cl-1-5-0',
    version: '1.5.0',
    date: new Date().toISOString().slice(0, 10),
    title: 'Phase 6 — PrepOS Copilot',
    items: [
      'Added PrepOS Copilot powered by live context summaries collected strictly from enabled modules via the central registry',
      'Added transparent "What Copilot Sees" context inspector and 6 weak-area quick-start commands',
      'Added schema-validated one-click Workspace Actions (add planner tasks, save cheat sheet notes, add resources, log feature ideas, create Custom Trackers, or jump to modules)',
    ],
  },
  {
    id: 'cl-1-4-0',
    version: '1.4.0',
    date: new Date().toISOString().slice(0, 10),
    title: 'Phase 5 — Resume Tracker, Applications, Planner & Dashboard',
    items: [
      'Added Dashboard Command Center with Today’s Tasks, Study Streak, 7-day Weekly Progress chart, Interview Countdowns, Resume Freshness Status, Revise Today Queue (DSA/SQL/MCQ), Weakest Topics panel, and registry-driven module widgets',
      'Added Application Tracker with Kanban (drag-and-drop) & List views across 7 stages, upcoming interview countdown dates, and direct links to Projects, Resources, and Resume versions',
      'Added Resume Tracker with multi-version management, update reminder cadence, ATS hygiene checklist, Gemini JD-match review, and impact bullet rewriter',
      'Added Study Planner with daily/upcoming tasks, focus timer, study streak tracking, weak-area templates, and Gemini smart scheduling',
    ],
  },
  {
    id: 'cl-1-3-0',
    version: '1.3.0',
    date: new Date().toISOString().slice(0, 10),
    title: 'Phase 4 — Mock Interviewer & HR Confidence Lab',
    items: [
      'Added Mock Interviewer supporting HR/Behavioral, JavaScript, C++, Core CS, DSA, SQL, Project Deep-Dive (linked to Project Vault), and Mixed Full Loop rounds',
      'Live Gemini mock room asks one question at a time with 0-10 scoring, strengths/gaps, ideal short answers, voice dictation, ChatGPT prompt export, and a 3-day improvement plan',
      'Added HR Confidence Lab seeded with 18 placement/SDE HR questions, STAR Answer Studio, confidence self-ratings (1-5), and Gemini confidence/clarity coaching',
      'Added reusable STAR Story Bank (with Gemini 75s tightening), guided 30/60/90s "Tell Me About Yourself" Pitch Rehearsal, and Rapid-Fire Confidence Drills',
    ],
  },
  {
    id: 'cl-1-2-0',
    version: '1.2.0',
    date: new Date().toISOString().slice(0, 10),
    title: 'Phase 3 — Coding Practice (DSA) & SQL Practice',
    items: [
      'Added Coding Practice (DSA) seeded once from prepos_dsa_problems.json (199 Blind 75 & Extended problems) with Table/Card views, family grouping ("Do these together"), topic progress bars, and 3/7/21-day spaced revision',
      'Added DSA AI interviewer ChatGPT prompt export (with 2000-char clipboard fallback), Gemini 3-step Hint Ladder, and optimal JavaScript/C++ approach explainer',
      'Added SQL Practice seeded once from prepos_sql_problems.json with LeetCode SQL 50 (grouped progress), Classic Queries (collapsible sample schema, reveal solution, Got it / Needed hints / Missed self-rating), and interactive Theory Q&A flashcards',
      'Added Gemini SQL Lab to review user SQL queries for correctness/edge cases/optimisation and generate 5 new strict-JSON SQL interview questions',
      'Both DSA and SQL support progress-preserving Import JSON merging by id',
    ],
  },
  {
    id: 'cl-1-1-0',
    version: '1.1.0',
    date: new Date().toISOString().slice(0, 10),
    title: 'Phase 2 — MCQ Practice',
    items: [
      'Added MCQ Practice module across 9 subjects (JS, C++, OS, DBMS, Networks, OOP, DSA, SQL, Aptitude) seeded with 45 interview questions',
      'Practice mode with instant explanations, keyboard shortcuts (1-4, Enter), bookmarks, and Priority Weak Subjects filter',
      'Timed Quiz mode with countdown timer, question navigator, history, and graded review',
      'Revise Wrong Answers mode with simple spaced repetition (1d, 3d, 7d, 14d)',
      'Per-subject and per-topic accuracy analytics, custom question editor, bulk JSON import, and Gemini 10-MCQ generator with strict JSON preview',
    ],
  },
  {
    id: 'cl-1-0-0',
    version: '1.0.0',
    date: new Date().toISOString().slice(0, 10),
    title: 'Phase 1 — Foundation & Knowledge Core',
    items: [
      'Modular app shell with dark/light theme, responsive sidebar and mobile tab bar',
      'Single versioned localStorage persistence with migration pipeline and JSON export/import',
      'Central module registry driving navigation, Feature Manager, and Custom Trackers',
      'Resource Hub seeded with 17 developer prep resources and priority focus filters',
      'Project Vault with Markdown tabs, Gemini one-pager generator, and Interviewer Prompt export',
      'Notes & Cheat Sheets with Markdown live preview, pinning, and subject tags',
    ],
  },
];

export function createDefaultSettings(): AppSettings {
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;

  return {
    theme: prefersDark ? 'dark' : 'light',
    backupReminderDays: 7,
    lastBackupAt: null,
    dismissedBackupBannerDate: null,
    priorityWeakAreas: [...PRIORITY_WEAK_AREAS],
  };
}

export function createEmptyState(
  initialSlices: Record<string, unknown> = {}
): PrepOSState {
  const now = new Date().toISOString();
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    createdAt: now,
    updatedAt: now,
    settings: createDefaultSettings(),
    modulesConfig: {},
    customTrackers: [],
    customTrackerRows: {},
    featureIdeas: [],
    changelog: INITIAL_CHANGELOG,
    moduleSlices: { ...initialSlices },
  };
}

/**
 * Migrates any stored or imported payload to CURRENT_SCHEMA_VERSION without
 * wiping user data or unknown future slices.
 */
export function migrateState(
  raw: unknown,
  defaultSlices: Record<string, () => unknown> = {}
): PrepOSState {
  const now = new Date().toISOString();
  if (!raw || typeof raw !== 'object') {
    const seeded: Record<string, unknown> = {};
    for (const [id, factory] of Object.entries(defaultSlices)) {
      seeded[id] = factory();
    }
    return createEmptyState(seeded);
  }

  const record = raw as Record<string, unknown>;
  const baseSettings = createDefaultSettings();
  const rawSettings =
    record.settings && typeof record.settings === 'object'
      ? (record.settings as Partial<AppSettings>)
      : {};

  const settings: AppSettings = {
    theme: rawSettings.theme === 'dark' || rawSettings.theme === 'light'
      ? rawSettings.theme
      : baseSettings.theme,
    backupReminderDays:
      typeof rawSettings.backupReminderDays === 'number' &&
      rawSettings.backupReminderDays >= 1
        ? Math.round(rawSettings.backupReminderDays)
        : 7,
    lastBackupAt:
      typeof rawSettings.lastBackupAt === 'string'
        ? rawSettings.lastBackupAt
        : null,
    dismissedBackupBannerDate:
      typeof rawSettings.dismissedBackupBannerDate === 'string'
        ? rawSettings.dismissedBackupBannerDate
        : null,
    priorityWeakAreas: Array.isArray(rawSettings.priorityWeakAreas)
      ? rawSettings.priorityWeakAreas.filter((x): x is string => typeof x === 'string')
      : [...PRIORITY_WEAK_AREAS],
  };

  const modulesConfig: Record<string, ModuleConfigEntry> = {};
  if (record.modulesConfig && typeof record.modulesConfig === 'object') {
    for (const [key, val] of Object.entries(
      record.modulesConfig as Record<string, unknown>
    )) {
      if (val && typeof val === 'object') {
        const entry = val as Partial<ModuleConfigEntry>;
        modulesConfig[key] = {
          enabled: typeof entry.enabled === 'boolean' ? entry.enabled : true,
          customName:
            typeof entry.customName === 'string' && entry.customName.trim()
              ? entry.customName.trim()
              : undefined,
          order: typeof entry.order === 'number' ? entry.order : 99,
        };
      }
    }
  }

  const customTrackers: CustomTrackerDef[] = Array.isArray(record.customTrackers)
    ? (record.customTrackers as CustomTrackerDef[]).filter(
        (t) => t && typeof t.id === 'string' && typeof t.name === 'string'
      )
    : [];

  const customTrackerRows: Record<string, CustomTrackerRow[]> = {};
  if (record.customTrackerRows && typeof record.customTrackerRows === 'object') {
    for (const [trackerId, rows] of Object.entries(
      record.customTrackerRows as Record<string, unknown>
    )) {
      if (Array.isArray(rows)) {
        customTrackerRows[trackerId] = rows.filter(
          (r): r is CustomTrackerRow => Boolean(r && typeof r === 'object' && 'id' in r)
        );
      }
    }
  }

  const featureIdeas: FeatureIdea[] = Array.isArray(record.featureIdeas)
    ? (record.featureIdeas as FeatureIdea[]).filter(
        (f) => f && typeof f.id === 'string' && typeof f.title === 'string'
      )
    : [];

  const existingChangelog: ChangelogEntry[] = Array.isArray(record.changelog)
    ? (record.changelog as ChangelogEntry[])
    : [];
  const changelogIds = new Set(existingChangelog.map((c) => c.id));
  const changelog = [
    ...INITIAL_CHANGELOG.filter((c) => !changelogIds.has(c.id)),
    ...existingChangelog,
  ];

  // Preserve all existing slices; only seed slices that are completely absent.
  const rawSlices =
    record.moduleSlices && typeof record.moduleSlices === 'object'
      ? ({ ...(record.moduleSlices as Record<string, unknown>) })
      : {};

  for (const [id, factory] of Object.entries(defaultSlices)) {
    if (!(id in rawSlices) || rawSlices[id] === undefined) {
      rawSlices[id] = factory();
    }
  }

  // Future schema migrations (v1 -> v2 -> ...) hook in right here sequentially:
  // const version = typeof record.schemaVersion === 'number' ? record.schemaVersion : 1;
  // if (version < 2) { ... }

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    createdAt: typeof record.createdAt === 'string' ? record.createdAt : now,
    updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : now,
    settings,
    modulesConfig,
    customTrackers,
    customTrackerRows,
    featureIdeas,
    changelog,
    moduleSlices: rawSlices,
  };
}

export function loadPersistedState(
  defaultSlices: Record<string, () => unknown>
): PrepOSState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = migrateState(null, defaultSlices);
      savePersistedState(initial);
      return initial;
    }
    const parsed: unknown = JSON.parse(raw);
    return migrateState(parsed, defaultSlices);
  } catch {
    const fallback = migrateState(null, defaultSlices);
    return fallback;
  }
}

export function savePersistedState(state: PrepOSState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage quota or private browsing restriction
  }
}

export function downloadStateBackup(state: PrepOSState, suffix?: string): string {
  const timestamp = new Date().toISOString();
  const datePart = timestamp.slice(0, 10);
  const fileName = suffix
    ? `prepos-backup-${suffix}-${datePart}.json`
    : `prepos-backup-${datePart}.json`;

  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return timestamp;
}

export function isBackupReminderDue(state: PrepOSState): boolean {
  const today = new Date().toISOString().slice(0, 10);
  if (state.settings.dismissedBackupBannerDate === today) {
    return false;
  }

  const reminderMs = state.settings.backupReminderDays * 24 * 60 * 60 * 1000;
  const reference = state.settings.lastBackupAt ?? state.createdAt;
  const elapsed = Date.now() - new Date(reference).getTime();
  return elapsed >= reminderMs;
}
