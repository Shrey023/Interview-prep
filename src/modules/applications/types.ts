export const APPLICATION_STAGES = [
  'Applied',
  'Online Assessment',
  'Technical',
  'Project Round',
  'HR',
  'Offer',
  'Rejected',
] as const;

export type ApplicationStage = (typeof APPLICATION_STAGES)[number];

export interface JobApplication {
  id: string;
  company: string;
  role: string;
  stage: ApplicationStage;
  appliedDate: string; // YYYY-MM-DD
  nextInterviewDate: string; // YYYY-MM-DD or ''
  nextInterviewLabel: string;
  jobUrl: string;
  location: string;
  notes: string;
  linkedResourceIds: string[];
  linkedProjectIds: string[];
  resumeVersionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationsSlice {
  items: JobApplication[];
}
