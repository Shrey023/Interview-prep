import React, { useMemo, useState } from 'react';
import {
  BookMarked,
  FileText,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  MarkdownView,
  Tabs,
  useToast,
} from '../../components';
import { usePrepOS } from '../../core/store';
import { getSubjectMeta } from '../../core/subjects';
import type { ModuleViewProps } from '../../core/types';
import {
  NOTE_SUBJECTS,
  type NoteItem,
  type NoteSubject,
  type NotesSlice,
} from './types';

type ViewMode = 'all' | 'cheatsheets' | 'pinned';
type EditorPane = 'preview' | 'edit' | 'split';

export function NotesView({ moduleId }: ModuleViewProps) {
  const { getModuleSlice, setModuleSlice } = usePrepOS();
  const { showToast } = useToast();

  const slice = getModuleSlice<NotesSlice>(moduleId, { items: [] });
  const notes = slice?.items ?? [];

  const [viewMode, setViewMode] = useState<ViewMode>('all');
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editorPane, setEditorPane] = useState<EditorPane>('preview');
  const [deleteTarget, setDeleteTarget] = useState<NoteItem | null>(null);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes
      .filter((n) => {
        if (viewMode === 'cheatsheets' && !n.isCheatSheet) return false;
        if (viewMode === 'pinned' && !n.pinned) return false;
        if (subjectFilter !== 'all' && n.subject !== subjectFilter) return false;
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q) ||
          n.subject.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [notes, viewMode, search, subjectFilter]);

  const activeNote = useMemo(() => {
    if (!selectedId) return filteredNotes[0] ?? null;
    return notes.find((n) => n.id === selectedId) ?? filteredNotes[0] ?? null;
  }, [notes, filteredNotes, selectedId]);

  const createNote = (asCheatSheet: boolean, presetSubject?: NoteSubject) => {
    const now = new Date().toISOString();
    const created: NoteItem = {
      id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      title: asCheatSheet ? 'Untitled Cheat Sheet' : 'Untitled Note',
      content: asCheatSheet
        ? '## Key Concepts\n- \n\n## Common Interview Traps\n- \n\n## Quick Syntax / Snippets\n```\n\n```'
        : '',
      subject: presetSubject ?? 'JavaScript',
      tags: [],
      pinned: false,
      isCheatSheet: asCheatSheet,
      createdAt: now,
      updatedAt: now,
    };

    setModuleSlice<NotesSlice>(moduleId, (prev) => ({
      items: [created, ...(prev?.items ?? [])],
    }));
    if (asCheatSheet) setViewMode('cheatsheets');
    setSelectedId(created.id);
    setEditorPane('split');
    showToast(asCheatSheet ? 'Cheat sheet created.' : 'Note created.', {
      variant: 'success',
    });
  };

  const updateNote = (id: string, patch: Partial<Omit<NoteItem, 'id' | 'createdAt'>>) => {
    setModuleSlice<NotesSlice>(moduleId, (prev) => ({
      items: (prev?.items ?? []).map((n) =>
        n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n
      ),
    }));
  };

  const deleteNote = (note: NoteItem) => {
    setModuleSlice<NotesSlice>(moduleId, (prev) => ({
      items: (prev?.items ?? []).filter((n) => n.id !== note.id),
    }));
    if (selectedId === note.id) setSelectedId(null);
    showToast(`Deleted "${note.title}".`, { variant: 'info' });
  };

  const counts = useMemo(
    () => ({
      all: notes.length,
      cheatsheets: notes.filter((n) => n.isCheatSheet).length,
      pinned: notes.filter((n) => n.pinned).length,
    }),
    [notes]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Notes & Cheat Sheets
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Markdown study notes and rapid-revision cheat sheets for last-minute interview review.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => createNote(false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            New Note
          </button>
          <button
            type="button"
            onClick={() => createNote(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap"
          >
            <BookMarked className="w-3.5 h-3.5" />
            New Cheat Sheet
          </button>
        </div>
      </div>

      {/* View tabs & filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <Tabs
          activeTab={viewMode}
          onChange={(id) => setViewMode(id as ViewMode)}
          tabs={[
            { id: 'all', label: 'All Notes', count: counts.all },
            { id: 'cheatsheets', label: 'Cheat Sheets', count: counts.cheatsheets },
            { id: 'pinned', label: 'Pinned', count: counts.pinned },
          ]}
        />

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 md:max-w-lg">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes, code, or tags..."
              aria-label="Search notes"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filter by subject"
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">All subjects</option>
            {NOTE_SUBJECTS.map((subj) => (
              <option key={subj} value={subj}>
                {subj}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Content */}
      {notes.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-5 h-5" />}
          title="No notes or cheat sheets yet"
          description="Write crisp Markdown summaries for your weakest subjects so you can revise everything in 15 minutes before an interview."
          suggestions={[
            'JavaScript Event Loop, Closures, Promises & `this` binding cheat sheet',
            'C++ Pointers, Smart Pointers, Virtual Functions & STL complexities',
            'Core CS quick sheet: OS Deadlocks, DBMS Normalization, TCP vs UDP',
            'HR STAR story bullets for leadership, failure, and conflict questions',
          ]}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => createNote(true, 'JavaScript')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
              >
                <BookMarked className="w-4 h-4" />
                Create First Cheat Sheet
              </button>
              <button
                type="button"
                onClick={() => createNote(false, 'C++')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Create First Note
              </button>
            </div>
          }
        />
      ) : filteredNotes.length === 0 ? (
        <EmptyState
          icon={<Search className="w-5 h-5" />}
          title={
            viewMode === 'cheatsheets'
              ? 'No cheat sheets match this filter'
              : viewMode === 'pinned'
                ? 'No pinned notes yet'
                : 'No notes match your search'
          }
          description={
            viewMode === 'cheatsheets'
              ? 'Create a cheat sheet or toggle "Cheat Sheet" on any existing note.'
              : 'Try adjusting your search query or subject filter.'
          }
          action={
            viewMode === 'cheatsheets' ? (
              <button
                type="button"
                onClick={() => createNote(true)}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
              >
                New Cheat Sheet
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSubjectFilter('all');
                  setViewMode('all');
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                Show All Notes
              </button>
            )
          }
        />
      ) : viewMode === 'cheatsheets' && !selectedId ? (
        /* Dedicated Cheat Sheets Grid View for quick scannable revision */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredNotes.map((sheet) => {
            const meta = getSubjectMeta(sheet.subject);
            return (
              <Card
                key={sheet.id}
                padding="md"
                className="flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(sheet.id);
                        setEditorPane('preview');
                      }}
                      className="text-left text-base font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                    >
                      {sheet.title}
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateNote(sheet.id, { pinned: !sheet.pinned })}
                        aria-label={sheet.pinned ? 'Unpin' : 'Pin'}
                        className="p-1.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                      >
                        {sheet.pinned ? (
                          <Pin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        ) : (
                          <PinOff className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className={`font-medium ${meta.textColor}`}>{sheet.subject}</span>
                    {sheet.tags.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">
                          {sheet.tags.map((t) => `#${t}`).join(' ')}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="mt-3 max-h-52 overflow-hidden relative">
                    <MarkdownView content={sheet.content} />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white dark:from-slate-900 to-transparent" />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-400 tabular-nums">
                    Updated {sheet.updatedAt.slice(0, 10)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(sheet.id);
                      setEditorPane('preview');
                    }}
                    className="font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Open Full Sheet
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        /* Split Master-Detail Workspace */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Note list sidebar */}
          <div className="lg:col-span-4 space-y-2">
            {viewMode === 'cheatsheets' && selectedId && (
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="mb-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Back to Cheat Sheets Grid
              </button>
            )}
            <Card padding="none" className="divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
              {filteredNotes.map((note) => {
                const isSelected = activeNote?.id === note.id;
                const meta = getSubjectMeta(note.subject);
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => setSelectedId(note.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 ${
                      isSelected
                        ? 'bg-blue-50/70 dark:bg-blue-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {note.title || 'Untitled'}
                      </span>
                      {note.pinned && (
                        <Pin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className={meta.textColor}>{meta.shortLabel}</span>
                      {note.isCheatSheet && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Cheat Sheet</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{note.updatedAt.slice(0, 10)}</span>
                    </div>
                  </button>
                );
              })}
            </Card>
          </div>

          {/* Active note editor & preview */}
          <div className="lg:col-span-8">
            {activeNote && (
              <Card padding="md" className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <input
                    type="text"
                    value={activeNote.title}
                    onChange={(e) => updateNote(activeNote.id, { title: e.target.value })}
                    placeholder="Note title..."
                    aria-label="Note title"
                    className="flex-1 text-lg font-bold bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none"
                  />

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateNote(activeNote.id, { pinned: !activeNote.pinned })}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                        activeNote.pinned
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {activeNote.pinned ? 'Pinned' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateNote(activeNote.id, { isCheatSheet: !activeNote.isCheatSheet })
                      }
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                        activeNote.isCheatSheet
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {activeNote.isCheatSheet ? 'Cheat Sheet' : 'Mark as Cheat Sheet'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(activeNote)}
                      aria-label="Delete note"
                      className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Metadata controls */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      value={activeNote.subject}
                      onChange={(e) =>
                        updateNote(activeNote.id, {
                          subject: e.target.value as NoteSubject,
                        })
                      }
                      aria-label="Note subject"
                      className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {NOTE_SUBJECTS.map((subj) => (
                        <option key={subj} value={subj}>
                          {subj}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      value={activeNote.tags.join(', ')}
                      onChange={(e) =>
                        updateNote(activeNote.id, {
                          tags: e.target.value
                            .split(',')
                            .map((t) => t.trim())
                            .filter(Boolean),
                        })
                      }
                      placeholder="Tags: closures, pointers, os..."
                      aria-label="Note tags"
                      className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 w-52"
                    />
                  </div>

                  <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                    {(['preview', 'split', 'edit'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setEditorPane(mode)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                          editorPane === mode
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Editor / Preview Area */}
                {editorPane === 'preview' && (
                  <div className="min-h-[340px] pt-2">
                    <MarkdownView
                      content={activeNote.content}
                      emptyText="Switch to Edit or Split mode to start writing Markdown."
                    />
                  </div>
                )}

                {editorPane === 'edit' && (
                  <textarea
                    rows={16}
                    value={activeNote.content}
                    onChange={(e) => updateNote(activeNote.id, { content: e.target.value })}
                    placeholder="Write Markdown notes, code blocks (```js or ```cpp), checklists (- [ ] item), and tables..."
                    className="w-full p-3.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                )}

                {editorPane === 'split' && (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    <textarea
                      rows={16}
                      value={activeNote.content}
                      onChange={(e) => updateNote(activeNote.id, { content: e.target.value })}
                      placeholder="Write Markdown notes..."
                      className="w-full p-3.5 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 overflow-y-auto max-h-[420px]">
                      <MarkdownView
                        content={activeNote.content}
                        emptyText="Live Markdown preview appears here."
                      />
                    </div>
                  </div>
                )}
              </Card>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteNote(deleteTarget);
        }}
        title="Delete Note"
        description={`Permanently delete "${deleteTarget?.title ?? ''}"?`}
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
