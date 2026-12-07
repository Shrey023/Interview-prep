import type { ModuleManifest } from '../../core/types';
import { ApplicationsView } from './ApplicationsView';
import {
  createInitialApplicationsSlice,
  getUpcomingInterviews,
} from './storage';
import type { ApplicationsSlice } from './types';

export const applicationsManifest: ModuleManifest = {
  id: 'applications',
  name: 'Application Tracker',
  icon: 'Briefcase',
  route: '/applications',
  defaultEnabled: true,
  description:
    'Kanban and list pipeline from Applied to Offer with interview countdown dates and linked Projects & Resources.',
  component: ApplicationsView,
  createInitialSlice: createInitialApplicationsSlice,
  getDashboardWidget: (slice) => {
    const data = slice as ApplicationsSlice | undefined;
    const items = data?.items ?? [];
    const active = items.filter((i) => i.stage !== 'Rejected').length;
    const upcoming = getUpcomingInterviews(items);
    return {
      moduleId: 'applications',
      title: 'Application Tracker',
      metric: `${active} active`,
      summary:
        upcoming.length > 0
          ? `Next: ${upcoming[0].application.company} in ${upcoming[0].daysRemaining}d`
          : `${items.filter((i) => i.stage === 'Offer').length} offers · ${items.length} total`,
      route: '/applications',
    };
  },
  getCopilotSummary: (slice) => {
    const data = slice as ApplicationsSlice | undefined;
    const items = data?.items ?? [];
    const upcoming = getUpcomingInterviews(items).slice(0, 3);
    return {
      totalApplications: items.length,
      activeCount: items.filter((i) => i.stage !== 'Rejected').length,
      upcomingInterviews: upcoming.map((u) => ({
        company: u.application.company,
        role: u.application.role,
        stage: u.application.stage,
        daysRemaining: u.daysRemaining,
      })),
    };
  },
};
