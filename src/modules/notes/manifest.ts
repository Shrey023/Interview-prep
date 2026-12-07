import type { ModuleManifest } from '../../core/types';
import { NotesView } from './NotesView';
import { createInitialNotesSlice } from './storage';
import type { NotesSlice } from './types';

export const notesManifest: ModuleManifest = {
  id: 'notes',
  name: 'Notes & Cheat Sheets',
  icon: 'FileText',
  route: '/notes',
  defaultEnabled: true,
  description: 'Markdown study notes with tagging, pinning, and a dedicated Cheat Sheets view.',
  component: NotesView,
  createInitialSlice: createInitialNotesSlice,
  getDashboardWidget: (slice) => {
    const items = (slice as NotesSlice | undefined)?.items ?? [];
    const sheets = items.filter((n) => n.isCheatSheet).length;
    return {
      moduleId: 'notes',
      title: 'Notes & Cheat Sheets',
      metric: `${items.length}`,
      summary: `${sheets} cheat sheets ready`,
      route: '/notes',
    };
  },
  getCopilotSummary: (slice) => {
    const items = (slice as NotesSlice | undefined)?.items ?? [];
    return {
      totalNotes: items.length,
      cheatSheetCount: items.filter((n) => n.isCheatSheet).length,
      pinnedCount: items.filter((n) => n.pinned).length,
    };
  },
};
