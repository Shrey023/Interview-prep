export interface SubjectMeta {
  id: string;
  label: string;
  shortLabel: string;
  barColor: string;
  textColor: string;
  dotColor: string;
  isPriorityWeakArea: boolean;
}

export const PRIORITY_WEAK_AREAS = [
  'JavaScript',
  'C++',
  'Core CS (OS, DBMS, CN, OOP)',
  'HR/Behavioral',
] as const;

export const SUBJECT_COLOR_MAP: Record<string, SubjectMeta> = {
  JavaScript: {
    id: 'JavaScript',
    label: 'JavaScript',
    shortLabel: 'JS',
    barColor: 'bg-amber-500',
    textColor: 'text-amber-700 dark:text-amber-400',
    dotColor: 'bg-amber-500',
    isPriorityWeakArea: true,
  },
  'C++': {
    id: 'C++',
    label: 'C++',
    shortLabel: 'C++',
    barColor: 'bg-blue-600',
    textColor: 'text-blue-700 dark:text-blue-400',
    dotColor: 'bg-blue-600',
    isPriorityWeakArea: true,
  },
  'Core CS (OS, DBMS, CN, OOP)': {
    id: 'Core CS (OS, DBMS, CN, OOP)',
    label: 'Core CS (OS, DBMS, CN, OOP)',
    shortLabel: 'Core CS',
    barColor: 'bg-rose-600',
    textColor: 'text-rose-700 dark:text-rose-400',
    dotColor: 'bg-rose-600',
    isPriorityWeakArea: true,
  },
  'HR/Behavioral': {
    id: 'HR/Behavioral',
    label: 'HR/Behavioral',
    shortLabel: 'HR',
    barColor: 'bg-violet-600',
    textColor: 'text-violet-700 dark:text-violet-400',
    dotColor: 'bg-violet-600',
    isPriorityWeakArea: true,
  },
  DSA: {
    id: 'DSA',
    label: 'DSA',
    shortLabel: 'DSA',
    barColor: 'bg-emerald-600',
    textColor: 'text-emerald-700 dark:text-emerald-400',
    dotColor: 'bg-emerald-600',
    isPriorityWeakArea: false,
  },
  SQL: {
    id: 'SQL',
    label: 'SQL',
    shortLabel: 'SQL',
    barColor: 'bg-cyan-600',
    textColor: 'text-cyan-700 dark:text-cyan-400',
    dotColor: 'bg-cyan-600',
    isPriorityWeakArea: false,
  },
  'Online Assessment': {
    id: 'Online Assessment',
    label: 'Online Assessment',
    shortLabel: 'OA',
    barColor: 'bg-teal-600',
    textColor: 'text-teal-700 dark:text-teal-400',
    dotColor: 'bg-teal-600',
    isPriorityWeakArea: false,
  },
  'Project-based Tests': {
    id: 'Project-based Tests',
    label: 'Project-based Tests',
    shortLabel: 'Projects',
    barColor: 'bg-indigo-600',
    textColor: 'text-indigo-700 dark:text-indigo-400',
    dotColor: 'bg-indigo-600',
    isPriorityWeakArea: false,
  },
  'System Design': {
    id: 'System Design',
    label: 'System Design',
    shortLabel: 'SysDesign',
    barColor: 'bg-slate-600',
    textColor: 'text-slate-700 dark:text-slate-300',
    dotColor: 'bg-slate-600',
    isPriorityWeakArea: false,
  },
  OS: {
    id: 'OS',
    label: 'OS',
    shortLabel: 'OS',
    barColor: 'bg-rose-600',
    textColor: 'text-rose-700 dark:text-rose-400',
    dotColor: 'bg-rose-600',
    isPriorityWeakArea: true,
  },
  DBMS: {
    id: 'DBMS',
    label: 'DBMS',
    shortLabel: 'DBMS',
    barColor: 'bg-orange-600',
    textColor: 'text-orange-700 dark:text-orange-400',
    dotColor: 'bg-orange-600',
    isPriorityWeakArea: true,
  },
  Networks: {
    id: 'Networks',
    label: 'Networks',
    shortLabel: 'CN',
    barColor: 'bg-pink-600',
    textColor: 'text-pink-700 dark:text-pink-400',
    dotColor: 'bg-pink-600',
    isPriorityWeakArea: true,
  },
  OOP: {
    id: 'OOP',
    label: 'OOP',
    shortLabel: 'OOP',
    barColor: 'bg-fuchsia-600',
    textColor: 'text-fuchsia-700 dark:text-fuchsia-400',
    dotColor: 'bg-fuchsia-600',
    isPriorityWeakArea: true,
  },
  Aptitude: {
    id: 'Aptitude',
    label: 'Aptitude',
    shortLabel: 'Aptitude',
    barColor: 'bg-sky-600',
    textColor: 'text-sky-700 dark:text-sky-400',
    dotColor: 'bg-sky-600',
    isPriorityWeakArea: false,
  },
};

export function getSubjectMeta(subject: string): SubjectMeta {
  return (
    SUBJECT_COLOR_MAP[subject] ?? {
      id: subject,
      label: subject,
      shortLabel: subject,
      barColor: 'bg-blue-600',
      textColor: 'text-slate-700 dark:text-slate-300',
      dotColor: 'bg-blue-600',
      isPriorityWeakArea: false,
    }
  );
}
