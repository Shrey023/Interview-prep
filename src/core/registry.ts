import type { DashboardWidgetData, ModuleManifest, PrepOSState, ResolvedModule } from './types';
import { dashboardManifest } from '../modules/dashboard/manifest';
import { plannerManifest } from '../modules/planner/manifest';
import { lastTwoDaysManifest } from '../modules/last-two-days/manifest';
import { mcqManifest } from '../modules/mcq/manifest';
import { dsaManifest } from '../modules/dsa/manifest';
import { sqlManifest } from '../modules/sql/manifest';
import { mockInterviewerManifest } from '../modules/mock-interviewer/manifest';
import { hrLabManifest } from '../modules/hr-lab/manifest';
import { applicationsManifest } from '../modules/applications/manifest';
import { resumeManifest } from '../modules/resume/manifest';
import { projectsManifest } from '../modules/projects/manifest';
import { resourcesManifest } from '../modules/resources/manifest';
import { notesManifest } from '../modules/notes/manifest';
import { copilotManifest } from '../modules/copilot/manifest';
import { settingsManifest } from '../modules/settings/manifest';
import { buildCustomTrackerManifest } from '../modules/custom-tracker/manifest';

/**
 * Central PrepOS Module Registry.
 * Every built-in module is registered here once. Navigation, routes, Dashboard widgets,
 * Feature Manager, and Copilot context are all derived strictly from this registry.
 */
export const BUILT_IN_MODULES: ModuleManifest[] = [
  dashboardManifest,
  copilotManifest,
  plannerManifest,
  lastTwoDaysManifest,
  mcqManifest,
  dsaManifest,
  sqlManifest,
  mockInterviewerManifest,
  hrLabManifest,
  applicationsManifest,
  resumeManifest,
  projectsManifest,
  resourcesManifest,
  notesManifest,
  settingsManifest,
];

export { buildCustomTrackerManifest };

/**
 * Collects Dashboard widgets from all currently enabled modules.
 */
export function collectDashboardWidgets(
  enabledModules: ResolvedModule[],
  state: PrepOSState
): DashboardWidgetData[] {
  const widgets: DashboardWidgetData[] = [];
  for (const mod of enabledModules) {
    if (!mod.getDashboardWidget) continue;
    const widget = mod.getDashboardWidget(state.moduleSlices[mod.id], state);
    if (widget) {
      widgets.push({ ...widget, title: mod.displayName });
    }
  }
  return widgets;
}

/**
 * Collects a compact summary of enabled modules for Copilot context without
 * dumping full user datasets.
 */
export function collectCopilotContext(
  enabledModules: ResolvedModule[],
  state: PrepOSState
): Record<string, unknown> {
  const modulesSummary: Record<string, unknown> = {};
  for (const mod of enabledModules) {
    if (mod.getCopilotSummary) {
      modulesSummary[mod.id] = {
        name: mod.displayName,
        ...mod.getCopilotSummary(state.moduleSlices[mod.id], state),
      };
    }
  }

  return {
    enabledModules: enabledModules.map((m) => ({ id: m.id, name: m.displayName })),
    priorityWeakAreas: state.settings.priorityWeakAreas,
    customTrackerCount: state.customTrackers.length,
    modulesSummary,
  };
}
