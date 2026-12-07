import type { ModuleManifest } from '../../core/types';
import { CopilotView } from './CopilotView';
import { createInitialCopilotSlice } from './storage';
import type { CopilotSlice } from './types';

export const copilotManifest: ModuleManifest = {
  id: 'copilot',
  name: 'PrepOS Copilot',
  icon: 'Sparkles',
  route: '/copilot',
  defaultEnabled: true,
  description:
    'Context-aware Gemini strategist reading your enabled modules to recommend plans, notes, custom trackers, and prep fixes.',
  component: CopilotView,
  createInitialSlice: createInitialCopilotSlice,
  getDashboardWidget: (slice) => {
    const data = slice as CopilotSlice | undefined;
    const count = data?.messages?.length ?? 0;
    return {
      moduleId: 'copilot',
      title: 'PrepOS Copilot',
      metric: count > 0 ? `${Math.ceil(count / 2)} chats` : 'Ready',
      summary: 'Ask for 2-hour plans, cheat sheets, or custom trackers',
      route: '/copilot',
    };
  },
};
