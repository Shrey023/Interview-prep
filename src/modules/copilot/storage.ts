import type { PrepOSState, ResolvedModule } from '../../core/types';
import type { CopilotSlice } from './types';

export function createInitialCopilotSlice(): CopilotSlice {
  return {
    messages: [],
  };
}

export const COPILOT_QUICK_PROMPTS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Next 2-Hour Study Plan',
    prompt:
      'Look at my current PrepOS progress and tell me the highest-leverage things I should study in the next 2 hours. Give extra weight to JavaScript, C++, Core CS, and HR confidence, and propose planner tasks I can add with one click.',
  },
  {
    label: 'Readiness Diagnosis',
    prompt:
      'Audit my interview readiness right now across MCQ accuracy, DSA, SQL, HR Confidence Lab, Resume freshness, and upcoming interviews. Highlight my top 3 blind spots calmly and concretely.',
  },
  {
    label: 'JS + C++ Gotchas Cheat Sheet',
    prompt:
      'Create a concise, high-yield JavaScript & C++ interview gotchas cheat sheet (closures, event loop, this, pointers/RAII, virtual functions) and propose saving it as a cheat sheet note.',
  },
  {
    label: 'HR Confidence Rescue Plan',
    prompt:
      'I feel underconfident in HR rounds. Based on my HR Confidence Lab progress, suggest a 3-day low-stress speaking routine and propose tasks for my Study Planner.',
  },
  {
    label: 'Design Custom Tracker',
    prompt:
      'Design a clean Custom Tracker for tracking my Company-Wise Online Assessment (OA) patterns and propose creating it so I can add it with one click.',
  },
  {
    label: 'Suggest PrepOS Improvements',
    prompt:
      'Based on my current PrepOS workspace, suggest 2 thoughtful feature ideas to log into my Feature Ideas backlog.',
  },
];

/**
 * Builds a compact, safe context snapshot exclusively from currently enabled modules.
 * Disabling a module excludes its data from Copilot automatically.
 */
export function buildLiveCopilotContext(
  enabledModules: ResolvedModule[],
  state: PrepOSState
): Record<string, unknown> {
  const modulesSummary: Record<string, unknown> = {};
  for (const mod of enabledModules) {
    if (mod.id === 'copilot' || mod.isCoreSettings) continue;
    if (mod.getCopilotSummary) {
      modulesSummary[mod.id] = {
        name: mod.displayName,
        route: mod.route,
        ...mod.getCopilotSummary(state.moduleSlices[mod.id], state),
      };
    }
  }

  return {
    today: new Date().toISOString().slice(0, 10),
    priorityWeakAreas: state.settings.priorityWeakAreas,
    enabledModules: enabledModules
      .filter((m) => !m.isCoreSettings)
      .map((m) => ({ id: m.id, name: m.displayName, route: m.route })),
    customTrackers: state.customTrackers.map((t) => ({
      name: t.name,
      rows: (state.customTrackerRows[t.id] ?? []).length,
    })),
    featureIdeasCount: state.featureIdeas.length,
    modulesSummary,
  };
}
