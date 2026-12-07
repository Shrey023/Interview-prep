import type { ModuleManifest } from '../../core/types';
import { ResumeView } from './ResumeView';
import { createInitialResumeSlice, getResumeReminderStatus } from './storage';
import type { ResumeSlice } from './types';

export const resumeManifest: ModuleManifest = {
  id: 'resume',
  name: 'Resume Tracker',
  icon: 'FileText',
  route: '/resume',
  defaultEnabled: true,
  description:
    'Track role-tailored resume versions, update reminders, ATS hygiene checklist, and Gemini JD-match reviews.',
  component: ResumeView,
  createInitialSlice: createInitialResumeSlice,
  getDashboardWidget: (slice) => {
    const data = slice as ResumeSlice | undefined;
    const status = getResumeReminderStatus(data);
    return {
      moduleId: 'resume',
      title: 'Resume Tracker',
      metric:
        status.status === 'missing'
          ? 'Not set'
          : status.status === 'due'
          ? `Due (${status.daysSinceUpdate}d)`
          : `Fresh (${status.daysSinceUpdate}d)`,
      summary: `${status.checklistDone}/${status.checklistTotal} ATS checks · ${(data?.versions ?? []).length} versions`,
      route: '/resume',
    };
  },
  getCopilotSummary: (slice) => {
    const data = slice as ResumeSlice | undefined;
    const status = getResumeReminderStatus(data);
    return {
      versionCount: (data?.versions ?? []).length,
      primaryResume: status.primaryLabel,
      freshnessStatus: status.status,
      daysSinceUpdate: status.daysSinceUpdate,
      checklistProgress: `${status.checklistDone}/${status.checklistTotal}`,
    };
  },
};
