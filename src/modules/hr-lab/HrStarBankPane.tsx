import React, { useMemo, useState } from 'react';
import {
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  MarkdownView,
  Modal,
  useToast,
} from '../../components';
import { tightenStarStoryWithGemini } from './geminiHr';
import type { StarStory } from './types';

interface HrStarBankPaneProps {
  stories: StarStory[];
  onSaveStory: (story: StarStory) => void;
  onDeleteStory: (id: string) => void;
}

const EMPTY_FORM = {
  title: '',
  projectOrContext: '',
  tagsInput: '',
  situation: '',
  task: '',
  action: '',
  result: '',
  metrics: '',
};

export function HrStarBankPane({
  stories,
  onSaveStory,
  onDeleteStory,
}: HrStarBankPaneProps) {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const [tighteningId, setTighteningId] = useState<string | null>(null);
  const [tightenedByStory, setTightenedByStory] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return stories;
    return stories.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.projectOrContext.toLowerCase().includes(q) ||
        s.tags.some((t) => t.toLowerCase().includes(q)) ||
        s.action.toLowerCase().includes(q)
    );
  }, [stories, search]);

  const openNew = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (story: StarStory) => {
    setEditingId(story.id);
    setForm({
      title: story.title,
      projectOrContext: story.projectOrContext,
      tagsInput: story.tags.join(', '),
      situation: story.situation,
      task: story.task,
      action: story.action,
      result: story.result,
      metrics: story.metrics,
    });
    setModalOpen(true);
  };

  const handleSave = () => {
    if (!form.title.trim()) {
      showToast('Enter a title for your STAR story.', { variant: 'error' });
      return;
    }
    const tags = form.tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const story: StarStory = {
      id:
        editingId ??
        `story-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      title: form.title.trim(),
      projectOrContext: form.projectOrContext.trim(),
      tags,
      situation: form.situation.trim(),
      task: form.task.trim(),
      action: form.action.trim(),
      result: form.result.trim(),
      metrics: form.metrics.trim(),
      updatedAt: new Date().toISOString(),
    };
    onSaveStory(story);
    setModalOpen(false);
    showToast(editingId ? 'STAR story updated.' : 'STAR story added to bank.', {
      variant: 'success',
    });
  };

  const handleTighten = async (story: StarStory) => {
    setTighteningId(story.id);
    try {
      const md = await tightenStarStoryWithGemini(story);
      setTightenedByStory((prev) => ({ ...prev, [story.id]: md }));
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not tighten this STAR story.';
      showToast(msg, {
        variant: 'error',
        action: { label: 'Retry', onClick: () => void handleTighten(story) },
      });
    } finally {
      setTighteningId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search stories by tag (Conflict, Ownership, Deadline)..."
            aria-label="Search STAR stories"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          New STAR Story
        </button>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Tip: 5–6 strong real stories from your projects, internships, or college teams can answer almost every behavioral HR question calmly.
      </p>

      {filtered.length === 0 ? (
        <EmptyState
          title="No STAR stories yet"
          description="Add 5 core stories (a hard bug, a disagreement, a missed deadline, an initiative, and a fast-learning moment) so you never blank out in HR rounds."
          action={
            <button
              type="button"
              onClick={openNew}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              Add First STAR Story
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((story) => (
            <Card key={story.id} padding="md" className="space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {story.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {story.projectOrContext}
                      {story.tags.length > 0 ? ` · ${story.tags.join(' / ')}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(story)}
                      aria-label={`Edit ${story.title}`}
                      className="p-1.5 rounded text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteId(story.id)}
                      aria-label={`Delete ${story.title}`}
                      className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <dl className="space-y-1.5 text-xs">
                  <div>
                    <dt className="inline font-semibold text-slate-800 dark:text-slate-200">
                      Situation:{' '}
                    </dt>
                    <dd className="inline text-slate-600 dark:text-slate-400">
                      {story.situation}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-slate-800 dark:text-slate-200">
                      Task:{' '}
                    </dt>
                    <dd className="inline text-slate-600 dark:text-slate-400">
                      {story.task}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-slate-800 dark:text-slate-200">
                      Action:{' '}
                    </dt>
                    <dd className="inline text-slate-600 dark:text-slate-400">
                      {story.action}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold text-slate-800 dark:text-slate-200">
                      Result:{' '}
                    </dt>
                    <dd className="inline text-slate-600 dark:text-slate-400">
                      {story.result}
                    </dd>
                  </div>
                  {story.metrics && (
                    <div>
                      <dt className="inline font-semibold text-emerald-700 dark:text-emerald-400">
                        Metrics:{' '}
                      </dt>
                      <dd className="inline text-slate-700 dark:text-slate-300">
                        {story.metrics}
                      </dd>
                    </div>
                  )}
                </dl>

                {tightenedByStory[story.id] && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                    <MarkdownView content={tightenedByStory[story.id]} />
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => void handleTighten(story)}
                  disabled={tighteningId === story.id}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline disabled:opacity-60"
                >
                  {tighteningId === story.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {tighteningId === story.id
                    ? 'Tightening story...'
                    : 'Tighten into 75s Spoken Card (Gemini)'}
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Story Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit STAR Story' : 'Add STAR Story'}
        subtitle="Keep Action centered on what YOU specifically decided and built."
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              Save Story
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Story Title *
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g., Fixed Race Condition Before Live Demo"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Project or Context
              </label>
              <input
                type="text"
                value={form.projectOrContext}
                onChange={(e) =>
                  setForm((f) => ({ ...f, projectOrContext: e.target.value }))
                }
                placeholder="e.g., Capstone E-Commerce App"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Behavioral Tags (comma separated)
              </label>
              <input
                type="text"
                value={form.tagsInput}
                onChange={(e) => setForm((f) => ({ ...f, tagsInput: e.target.value }))}
                placeholder="Ownership, Conflict, Deadline, Leadership"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Quantified Metrics / Impact
              </label>
              <input
                type="text"
                value={form.metrics}
                onChange={(e) => setForm((f) => ({ ...f, metrics: e.target.value }))}
                placeholder="e.g., Reduced API latency from 900ms to 180ms"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {(
            [
              ['situation', 'Situation', 'Set the scene in 1–2 sentences...'],
              ['task', 'Task', 'What challenge or responsibility was on your shoulders?'],
              ['action', 'Action', 'Exact technical & communication steps YOU took...'],
              ['result', 'Result', 'What happened and what habit did you keep?'],
            ] as const
          ).map(([field, label, placeholder]) => (
            <div key={field}>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                {label}
              </label>
              <textarea
                rows={2}
                value={form[field]}
                onChange={(e) => setForm((f) => ({ ...f, [field]: e.target.value }))}
                placeholder={placeholder}
                className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          ))}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete STAR story?"
        description="This will permanently remove this story from your HR Story Bank."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          if (deleteId) onDeleteStory(deleteId);
          setDeleteId(null);
        }}
        onClose={() => setDeleteId(null)}
      />
    </div>
  );
}
