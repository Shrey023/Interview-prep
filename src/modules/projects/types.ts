export interface ProjectItem {
  id: string;
  name: string;
  description: string;
  techStack: string[];
  role: string;
  challenges: string;
  metrics: string;
  architectureDecisions: string;
  repoUrl?: string;
  liveUrl?: string;
  onePageSummary: string;
  notes: string;
  cheatSheet: string;
  likelyQuestions: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectsSlice {
  items: ProjectItem[];
}
