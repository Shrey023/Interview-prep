import type { ModuleManifest } from '../../core/types';
import { ProjectVaultView } from './ProjectVaultView';
import { createInitialProjectsSlice } from './storage';
import type { ProjectsSlice } from './types';

export const projectsManifest: ModuleManifest = {
  id: 'projects',
  name: 'Project Vault',
  icon: 'FolderGit2',
  route: '/projects',
  defaultEnabled: true,
  description: 'Deep-dive project cards, Markdown one-pagers, cheat sheets, and interview prompts.',
  component: ProjectVaultView,
  createInitialSlice: createInitialProjectsSlice,
  getDashboardWidget: (slice) => {
    const items = (slice as ProjectsSlice | undefined)?.items ?? [];
    const withSummary = items.filter((p) => p.onePageSummary.trim().length > 0).length;
    return {
      moduleId: 'projects',
      title: 'Project Vault',
      metric: `${items.length}`,
      summary: `${withSummary} one-pagers ready`,
      route: '/projects',
    };
  },
  getCopilotSummary: (slice) => {
    const items = (slice as ProjectsSlice | undefined)?.items ?? [];
    return {
      projectCount: items.length,
      projectNames: items.map((p) => p.name),
    };
  },
};
