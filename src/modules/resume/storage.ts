import type { ResumeChecklistItem, ResumeSlice } from './types';

export const DEFAULT_RESUME_CHECKLIST: ResumeChecklistItem[] = [
  {
    id: 'rc-1',
    label: 'Strict 1-page layout with clean ATS-readable text (no tables/columns breaking parsers)',
    category: 'Format',
    checked: false,
  },
  {
    id: 'rc-2',
    label: 'Every project & experience bullet starts with a strong action verb + measurable metric',
    category: 'Impact',
    checked: false,
  },
  {
    id: 'rc-3',
    label: 'Skills section accurately reflects JavaScript, C++, SQL, and Core CS fundamentals you can defend',
    category: 'Technical',
    checked: false,
  },
  {
    id: 'rc-4',
    label: 'Top 2–3 projects match your Project Vault notes and architecture talking points',
    category: 'Technical',
    checked: false,
  },
  {
    id: 'rc-5',
    label: 'GitHub, LinkedIn, portfolio, and live demo URLs tested and clickable',
    category: 'Links',
    checked: false,
  },
  {
    id: 'rc-6',
    label: 'Zero typos, consistent date formatting, and exported as clean filename (FirstName_LastName_Resume.pdf)',
    category: 'Format',
    checked: false,
  },
];

export function createInitialResumeSlice(): ResumeSlice {
  return {
    versions: [],
    checklist: DEFAULT_RESUME_CHECKLIST.map((item) => ({ ...item })),
    reminderIntervalDays: 14,
  };
}

export function getResumeReminderStatus(slice: ResumeSlice | undefined): {
  status: 'missing' | 'due' | 'fresh';
  daysSinceUpdate: number | null;
  intervalDays: number;
  primaryLabel: string | null;
  checklistDone: number;
  checklistTotal: number;
} {
  const intervalDays = slice?.reminderIntervalDays ?? 14;
  const versions = slice?.versions ?? [];
  const checklist = slice?.checklist ?? DEFAULT_RESUME_CHECKLIST;
  const checklistDone = checklist.filter((c) => c.checked).length;

  if (versions.length === 0) {
    return {
      status: 'missing',
      daysSinceUpdate: null,
      intervalDays,
      primaryLabel: null,
      checklistDone,
      checklistTotal: checklist.length,
    };
  }

  const primary = versions.find((v) => v.isPrimary) ?? versions[0];
  const latestMs = versions.reduce((max, v) => {
    const t = new Date(v.lastUpdatedAt).getTime();
    return Number.isNaN(t) ? max : Math.max(max, t);
  }, 0);

  const daysSinceUpdate =
    latestMs > 0
      ? Math.max(0, Math.floor((Date.now() - latestMs) / (24 * 60 * 60 * 1000)))
      : 0;

  return {
    status: daysSinceUpdate >= intervalDays ? 'due' : 'fresh',
    daysSinceUpdate,
    intervalDays,
    primaryLabel: primary?.label ?? null,
    checklistDone,
    checklistTotal: checklist.length,
  };
}
