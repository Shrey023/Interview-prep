import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  Modal,
  ProgressBar,
  useToast,
} from '../../components';
import { usePrepOS } from '../../core/store';
import { getSubjectMeta, PRIORITY_WEAK_AREAS } from '../../core/subjects';
import type { ModuleViewProps } from '../../core/types';
import {
  RESOURCE_CATEGORIES,
  type ResourceCategory,
  type ResourceItem,
  type ResourceStatus,
  type ResourcesSlice,
} from './types';

const STATUS_LABELS: Record<ResourceStatus, string> = {
  todo: 'To-do',
  'in-progress': 'In progress',
  done: 'Done',
};

const STATUS_TEXT_COLORS: Record<ResourceStatus, string> = {
  todo: 'text-slate-600 dark:text-slate-400',
  'in-progress': 'text-amber-700 dark:text-amber-400',
  done: 'text-emerald-700 dark:text-emerald-400',
};

interface ResourceFormState {
  title: string;
  url: string;
  category: ResourceCategory;
  tagsText: string;
  status: ResourceStatus;
  notes: string;
}

const EMPTY_FORM: ResourceFormState = {
  title: '',
  url: '',
  category: 'JavaScript',
  tagsText: '',
  status: 'todo',
  notes: '',
};

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function ResourceHubView({ moduleId }: ModuleViewProps) {
  const { getModuleSlice, setModuleSlice } = usePrepOS();
  const { showToast } = useToast();

  const slice = getModuleSlice<ResourcesSlice>(moduleId, { items: [] });
  const items = slice?.items ?? [];

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityOnly, setPriorityOnly] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ResourceFormState>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<ResourceItem | null>(null);

  const prioritySet = useMemo(() => new Set<string>(PRIORITY_WEAK_AREAS), []);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items
      .filter((item) => {
        if (priorityOnly && !prioritySet.has(item.category)) return false;
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
        if (statusFilter !== 'all' && item.status !== statusFilter) return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.notes.toLowerCase().includes(q) ||
          item.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        // Surface priority weak areas first when viewing all
        const aPrio = prioritySet.has(a.category) ? 0 : 1;
        const bPrio = prioritySet.has(b.category) ? 0 : 1;
        if (aPrio !== bPrio) return aPrio - bPrio;
        return a.title.localeCompare(b.title);
      });
  }, [items, search, categoryFilter, statusFilter, priorityOnly, prioritySet]);

  const stats = useMemo(() => {
    const total = items.length;
    const done = items.filter((i) => i.status === 'done').length;
    const inProgress = items.filter((i) => i.status === 'in-progress').length;
    const priorityItems = items.filter((i) => prioritySet.has(i.category));
    const priorityDone = priorityItems.filter((i) => i.status === 'done').length;

    const byCategory = RESOURCE_CATEGORIES.map((cat) => {
      const catItems = items.filter((i) => i.category === cat);
      const catDone = catItems.filter((i) => i.status === 'done').length;
      return {
        category: cat,
        total: catItems.length,
        done: catDone,
      };
    }).filter((c) => c.total > 0);

    return { total, done, inProgress, priorityTotal: priorityItems.length, priorityDone, byCategory };
  }, [items, prioritySet]);

  const openAddModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (item: ResourceItem) => {
    setEditingId(item.id);
    setForm({
      title: item.title,
      url: item.url,
      category: item.category,
      tagsText: item.tags.join(', '),
      status: item.status,
      notes: item.notes,
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      showToast('Please enter a resource title.', { variant: 'error' });
      return;
    }

    const now = new Date().toISOString();
    const tags = form.tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const cleanUrl = normalizeUrl(form.url);

    setModuleSlice<ResourcesSlice>(moduleId, (prev) => {
      const list = prev?.items ?? [];
      if (editingId) {
        return {
          items: list.map((item) =>
            item.id === editingId
              ? {
                  ...item,
                  title: form.title.trim(),
                  url: cleanUrl,
                  category: form.category,
                  tags,
                  status: form.status,
                  notes: form.notes.trim(),
                  updatedAt: now,
                }
              : item
          ),
        };
      }
      const created: ResourceItem = {
        id: `res-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        title: form.title.trim(),
        url: cleanUrl,
        category: form.category,
        tags,
        status: form.status,
        notes: form.notes.trim(),
        createdAt: now,
        updatedAt: now,
      };
      return { items: [created, ...list] };
    });

    setModalOpen(false);
    showToast(editingId ? 'Resource updated.' : 'Resource added to your hub.', {
      variant: 'success',
    });
  };

  const handleStatusChange = (id: string, nextStatus: ResourceStatus) => {
    setModuleSlice<ResourcesSlice>(moduleId, (prev) => ({
      items: (prev?.items ?? []).map((item) =>
        item.id === id
          ? { ...item, status: nextStatus, updatedAt: new Date().toISOString() }
          : item
      ),
    }));
  };

  const handleDelete = (item: ResourceItem) => {
    setModuleSlice<ResourcesSlice>(moduleId, (prev) => ({
      items: (prev?.items ?? []).filter((r) => r.id !== item.id),
    }));
    showToast(`Deleted "${item.title}".`, { variant: 'info' });
  };

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Resource Hub
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Curated study links organized by subject, with priority focus on JavaScript, C++, Core CS, and HR.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950"
        >
          <Plus className="w-4 h-4" />
          Add Resource
        </button>
      </div>

      {/* Progress overview */}
      {items.length > 0 && (
        <Card padding="md">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-6 text-sm">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Total Resources</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {stats.total}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">In Progress</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400">
                  {stats.inProgress}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Completed</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {stats.done}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Priority Areas Done</p>
                <p className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {stats.priorityDone}/{stats.priorityTotal}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPriorityOnly((p) => !p)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                priorityOnly
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {priorityOnly ? 'Showing Priority Areas (JS / C++ / Core CS / HR)' : 'Filter: Priority Weak Areas'}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3.5">
            {stats.byCategory.map(({ category, done, total }) => {
              const meta = getSubjectMeta(category);
              return (
                <ProgressBar
                  key={category}
                  label={meta.shortLabel === meta.label ? meta.label : `${meta.shortLabel} — ${category}`}
                  value={done}
                  max={total}
                  barColorClass={meta.barColor}
                  highlightNote={meta.isPriorityWeakArea ? 'Priority' : undefined}
                />
              );
            })}
          </div>
        </Card>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, tag, or notes..."
            aria-label="Search resources"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
          className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="all">All categories</option>
          {RESOURCE_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
          {(['all', 'todo', 'in-progress', 'done'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                statusFilter === status
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {status === 'all' ? 'All' : STATUS_LABELS[status]}
            </button>
          ))}
        </div>
      </div>

      {/* Resource List */}
      {items.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-5 h-5" />}
          title="No study resources yet"
          description="Collect your favorite docs, coding sheets, SQL tutorials, and HR prep guides in one searchable place."
          suggestions={[
            'javascript.info for closures, prototypes, and async/await',
            'learncpp.com for pointers, RAII, and C++ OOP fundamentals',
            'GeeksforGeeks Last Minute Notes for OS, DBMS, and Networks',
          ]}
          action={
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add First Resource
            </button>
          }
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={<Search className="w-5 h-5" />}
          title="No resources match your filters"
          description="Try clearing your search query or switching back to all categories."
          action={
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('all');
                setStatusFilter('all');
                setPriorityOnly(false);
              }}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const meta = getSubjectMeta(item.category);
            return (
              <Card key={item.id} padding="md" className="flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                        {item.url ? (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors inline-flex items-center gap-1.5"
                          >
                            <span>{item.title}</span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />
                          </a>
                        ) : (
                          item.title
                        )}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className={`font-medium ${meta.textColor}`}>{item.category}</span>
                        {meta.isPriorityWeakArea && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-amber-700 dark:text-amber-400">
                              Priority focus
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        aria-label={`Edit ${item.title}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        aria-label={`Delete ${item.title}`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {item.notes && (
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                      {item.notes}
                    </p>
                  )}

                  {item.tags.length > 0 && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {item.tags.map((t) => `#${t}`).join(' · ')}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <label className="sr-only" htmlFor={`status-${item.id}`}>
                    Status for {item.title}
                  </label>
                  <select
                    id={`status-${item.id}`}
                    value={item.status}
                    onChange={(e) =>
                      handleStatusChange(item.id, e.target.value as ResourceStatus)
                    }
                    className={`text-xs font-medium bg-transparent border border-slate-200 dark:border-slate-800 rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-600 ${STATUS_TEXT_COLORS[item.status]}`}
                  >
                    <option value="todo">To-do</option>
                    <option value="in-progress">In progress</option>
                    <option value="done">Done</option>
                  </select>

                  {item.url && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      Open link
                    </a>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add / Edit Resource Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Resource' : 'Add Study Resource'}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="resource-form"
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              {editingId ? 'Save Changes' : 'Add Resource'}
            </button>
          </>
        }
      >
        <form id="resource-form" onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Title *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g., MDN JavaScript Guide"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              URL
            </label>
            <input
              type="text"
              value={form.url}
              onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
              placeholder="https://..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm((f) => ({ ...f, category: e.target.value as ResourceCategory }))
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {RESOURCE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value as ResourceStatus }))
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="todo">To-do</option>
                <option value="in-progress">In progress</option>
                <option value="done">Done</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tags (comma-separated)
            </label>
            <input
              type="text"
              value={form.tagsText}
              onChange={(e) => setForm((f) => ({ ...f, tagsText: e.target.value }))}
              placeholder="closures, async, practice"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Notes
            </label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="What chapters or topics do you want to focus on here?"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) handleDelete(deleteTarget);
        }}
        title="Delete Resource"
        description={`Remove "${deleteTarget?.title ?? ''}" from your Resource Hub?`}
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
