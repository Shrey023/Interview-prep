export const NOTE_SUBJECTS = [
  'JavaScript',
  'C++',
  'Core CS (OS, DBMS, CN, OOP)',
  'HR/Behavioral',
  'DSA',
  'SQL',
  'System Design',
  'General',
] as const;

export type NoteSubject = (typeof NOTE_SUBJECTS)[number];

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  subject: NoteSubject;
  tags: string[];
  pinned: boolean;
  isCheatSheet: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NotesSlice {
  items: NoteItem[];
}
