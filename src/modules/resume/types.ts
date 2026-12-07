export interface ResumeVersion {
  id: string;
  label: string;
  targetRole: string;
  fileUrl: string;
  resumeText: string;
  isPrimary: boolean;
  notes: string;
  lastUpdatedAt: string;
  createdAt: string;
}

export interface ResumeChecklistItem {
  id: string;
  label: string;
  category: 'Format' | 'Impact' | 'Technical' | 'Links';
  checked: boolean;
}

export interface ResumeSlice {
  versions: ResumeVersion[];
  checklist: ResumeChecklistItem[];
  reminderIntervalDays: number;
  lastAiReview?: {
    versionLabel: string;
    jobTitle: string;
    markdown: string;
    generatedAt: string;
  };
}
