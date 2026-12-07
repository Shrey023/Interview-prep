import type { NotesSlice } from './types';

export function createInitialNotesSlice(): NotesSlice {
  return {
    items: [],
  };
}
