import type { CustomTrackerDef, ModuleManifest } from '../../core/types';
import { CustomTrackerView } from './CustomTrackerView';

/**
 * Dynamically converts a user-defined CustomTrackerDef into a first-class
 * PrepOS ModuleManifest so it appears in the sidebar, routes, Dashboard, and Copilot.
 */
export function buildCustomTrackerManifest(def: CustomTrackerDef): ModuleManifest {
  return {
    id: def.id,
    name: def.name,
    icon: def.icon,
    route: `/tracker/${def.id}`,
    defaultEnabled: true,
    description: def.description || 'Custom tracker',
    isCustomTracker: true,
    component: CustomTrackerView,
    getDashboardWidget: (_slice, state) => {
      const count = (state.customTrackerRows[def.id] ?? []).length;
      return {
        moduleId: def.id,
        title: def.name,
        metric: `${count}`,
        summary: `${def.fields.length} fields · ${def.defaultView} view`,
        route: `/tracker/${def.id}`,
      };
    },
    getCopilotSummary: (_slice, state) => {
      const rows = state.customTrackerRows[def.id] ?? [];
      return {
        trackerName: def.name,
        rowCount: rows.length,
        fields: def.fields.map((f) => `${f.name} (${f.type})`),
      };
    },
  };
}
