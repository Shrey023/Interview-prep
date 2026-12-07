import type { ModuleManifest } from '../../core/types';
import { DashboardView } from './DashboardView';

export const dashboardManifest: ModuleManifest = {
  id: 'dashboard',
  name: 'Dashboard',
  icon: 'LayoutDashboard',
  route: '/',
  defaultEnabled: true,
  description:
    'PrepOS command center with today’s tasks, study streak, weekly progress, interview countdowns, spaced revision queue, weakest topics, and live module widgets.',
  component: DashboardView,
};
