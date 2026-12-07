import type { ModuleManifest } from '../../core/types';
import { ResourceHubView } from './ResourceHubView';
import { createInitialResourcesSlice } from './storage';
import type { ResourcesSlice } from './types';

export const resourcesManifest: ModuleManifest = {
  id: 'resources',
  name: 'Resource Hub',
  icon: 'BookOpen',
  route: '/resources',
  defaultEnabled: true,
  description: 'Curated study links, status tracking, and notes across prep categories.',
  component: ResourceHubView,
  createInitialSlice: createInitialResourcesSlice,
  getDashboardWidget: (slice) => {
    const items = (slice as ResourcesSlice | undefined)?.items ?? [];
    const done = items.filter((i) => i.status === 'done').length;
    return {
      moduleId: 'resources',
      title: 'Resource Hub',
      metric: `${done}/${items.length}`,
      summary: `${items.filter((i) => i.status === 'in-progress').length} in progress`,
      route: '/resources',
    };
  },
  getCopilotSummary: (slice) => {
    const items = (slice as ResourcesSlice | undefined)?.items ?? [];
    return {
      totalResources: items.length,
      completedResources: items.filter((i) => i.status === 'done').length,
      inProgressResources: items.filter((i) => i.status === 'in-progress').length,
    };
  },
};
