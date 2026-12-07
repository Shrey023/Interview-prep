import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Calendar,
  ExternalLink,
  KanbanSquare,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  Kanban,
  Modal,
  Table,
  useToast,
  type KanbanColumnDef,
  type TableColumn,
} from '../../components';
import { usePrepOS } from '../../core/store';
import type { ModuleViewProps } from '../../core/types';
import type { ProjectsSlice } from '../projects/types';
import type { ResourcesSlice } from '../resources/types';
import type { ResumeSlice } from '../resume/types';
import {
  createInitialApplicationsSlice,
  getUpcomingInterviews,
} from './storage';
import {
  APPLICATION_STAGES,
  type ApplicationStage,
  type ApplicationsSlice,
  type JobApplication,
} from './types';

const STAGE_TEXT_COLOR: Record<ApplicationStage, string> = {
  Applied: 'text-slate-600 dark:text-slate-400',
  'Online Assessment': 'text-indigo-700 dark:text-indigo-400',
  Technical: 'text-blue-700 dark:text-blue-400',
  'Project Round': 'text-violet-700 dark:text-violet-400',
  HR: 'text-amber-700 dark:text-amber-400',
  Offer: 'text-emerald-700 dark:text-emerald-400',
  Rejected: 'text-rose-700 dark:text-rose-400',
};

interface AppFormState {
  company: string;
  role: string;
  stage: ApplicationStage;
  appliedDate: string;
  nextInterviewDate: string;
  nextInterviewLabel: string;
  jobUrl: string;
  location: string;
  notes: string;
  linkedResourceIds: string[];
  linkedProjectIds: string[];
  resumeVersionId: string;
}

function makeEmptyForm(): AppFormState {
  return {
    company: '',
    role: 'Software Development Engineer (SDE)',
    stage: 'Applied',
    appliedDate: new Date().toISOString().slice(0, 10),
    nextInterviewDate: '',
    nextInterviewLabel: '',
    jobUrl: '',
    location: '',
    notes: '',
    linkedResourceIds: [],
    linkedProjectIds: [],
    resumeVersionId: '',
  };
}

export function ApplicationsView({ moduleId }: ModuleViewProps) {
  const { getModuleSlice, setModuleSlice } = usePrepOS();
  const { showToast } = useToast();

  const slice = getModuleSlice<ApplicationsSlice>(
    moduleId,
    createInitialApplicationsSlice()
  );
  const items = slice?.items ?? [];

  const resources = getModuleSlice<ResourcesSlice>('resources', { items: [] })?.items ?? [];
  const projects = getModuleSlice<ProjectsSlice>('projects', { items: [] })?.items ?? [];
  const resumeVersions =
    getModuleSlice<ResumeSlice>('resume', {
      versions: [],
      checklist: [],
      reminderIntervalDays: 14,
    })?.versions ?? [];

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AppFormState>(makeEmptyForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const resourceMap = useMemo(
    () => new Map(resources.map((r) => [r.id, r])),
    [resources]
  );
  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );

  const upcoming = useMemo(() => getUpcomingInterviews(items), [items]);

  const metrics = useMemo(() => {
    const active = items.filter((i) => i.stage !== 'Rejected').length;
    const interviewing = items.filter((i) =>
      ['Online Assessment', 'Technical', 'Project Round', 'HR'].includes(i.stage)
    ).length;
    const offers = items.filter((i) => i.stage === 'Offer').length;
    return { total: items.length, active, interviewing, offers };
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (stageFilter !== 'all' && item.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        item.company.toLowerCase().includes(q) ||
        item.role.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q)
      );
    });
  }, [items, search, stageFilter]);

  const kanbanColumns: KanbanColumnDef<JobApplication>[] = useMemo(() => {
    return APPLICATION_STAGES.map((stage) => ({
      id: stage,
      title: stage,
      items: filtered.filter((app) => app.stage === stage),
    }));
  }, [filtered]);

  const openNew = () => {
    setEditingId(null);
    const primaryResume = resumeVersions.find((v) => v.isPrimary);
    setForm({
      ...makeEmptyForm(),
      resumeVersionId: primaryResume?.id ?? '',
    });
    setModalOpen(true);
  };

  const openEdit = (app: JobApplication) => {
    setEditingId(app.id);
    setForm({
      company: app.company,
      role: app.role,
      stage: app.stage,
      appliedDate: app.appliedDate,
      nextInterviewDate: app.nextInterviewDate,
      nextInterviewLabel: app.nextInterviewLabel,
      jobUrl: app.jobUrl,
      location: app.location,
      notes: app.notes,
      linkedResourceIds: [...app.linkedResourceIds],
      linkedProjectIds: [...app.linkedProjectIds],
      resumeVersionId: app.resumeVersionId ?? '',
    });
    setModalOpen(true);
  };

  const handleSave = () => {
    if (!form.company.trim() || !form.role.trim()) {
      showToast('Enter both company name and role.', { variant: 'error' });
      return;
    }

    const now = new Date().toISOString();
    setModuleSlice<ApplicationsSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialApplicationsSlice();
      const existing = base.items.find((i) => i.id === editingId);
      const nextApp: JobApplication = {
        id:
          editingId ??
          `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        company: form.company.trim(),
        role: form.role.trim(),
        stage: form.stage,
        appliedDate: form.appliedDate || now.slice(0, 10),
        nextInterviewDate: form.nextInterviewDate,
        nextInterviewLabel: form.nextInterviewLabel.trim(),
        jobUrl: form.jobUrl.trim(),
        location: form.location.trim(),
        notes: form.notes.trim(),
        linkedResourceIds: form.linkedResourceIds,
        linkedProjectIds: form.linkedProjectIds,
        resumeVersionId: form.resumeVersionId || undefined,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      return {
        items: existing
          ? base.items.map((i) => (i.id === existing.id ? nextApp : i))
          : [nextApp, ...base.items],
      };
    });

    setModalOpen(false);
    showToast(editingId ? 'Application updated.' : 'Application added to tracker.', {
      variant: 'success',
    });
  };

  const handleMoveStage = (appId: string, toStage: string) => {
    const validStage = APPLICATION_STAGES.find((s) => s === toStage);
    if (!validStage) return;
    setModuleSlice<ApplicationsSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialApplicationsSlice();
      return {
        items: base.items.map((item) =>
          item.id === appId
            ? { ...item, stage: validStage, updatedAt: new Date().toISOString() }
            : item
        ),
      };
    });
  };

  const handleDelete = () => {
    if (!deleteId) return;
    setModuleSlice<ApplicationsSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialApplicationsSlice();
      return { items: base.items.filter((i) => i.id !== deleteId) };
    });
    setDeleteId(null);
    showToast('Application removed.', { variant: 'info' });
  };

  const toggleSelection = (
    field: 'linkedResourceIds' | 'linkedProjectIds',
    id: string
  ) => {
    setForm((prev) => {
      const exists = prev[field].includes(id);
      return {
        ...prev,
        [field]: exists
          ? prev[field].filter((x) => x !== id)
          : [...prev[field], id],
      };
    });
  };

  const tableColumns: TableColumn<JobApplication>[] = [
    {
      key: 'company',
      header: 'Company & Role',
      render: (app) => (
        <div>
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            {app.company}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {app.role}
            {app.location ? ` · ${app.location}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'stage',
      header: 'Stage',
      render: (app) => (
        <div onClick={(e) => e.stopPropagation()}>
          <select
            value={app.stage}
            aria-label={`Stage for ${app.company}`}
            onChange={(e) => handleMoveStage(app.id, e.target.value)}
            className={`text-xs font-medium bg-transparent border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 ${STAGE_TEXT_COLOR[app.stage]}`}
          >
            {APPLICATION_STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      ),
    },
    {
      key: 'dates',
      header: 'Dates',
      render: (app) => (
        <div className="text-xs font-mono tabular-nums">
          <p className="text-slate-600 dark:text-slate-400">
            Applied: {app.appliedDate}
          </p>
          {app.nextInterviewDate && (
            <p className="text-blue-600 dark:text-blue-400 font-medium">
              Next: {app.nextInterviewDate}
              {app.nextInterviewLabel ? ` (${app.nextInterviewLabel})` : ''}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'links',
      header: 'Linked Prep',
      render: (app) => (
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {app.linkedProjectIds.length} projects · {app.linkedResourceIds.length} resources
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (app) => (
        <div
          className="inline-flex items-center justify-end gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          {app.jobUrl && (
            <a
              href={app.jobUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open job posting for ${app.company}`}
              className="p-1 text-blue-600 dark:text-blue-400 hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={() => openEdit(app)}
            aria-label={`Edit ${app.company}`}
            className="p-1 text-slate-400 hover:text-blue-600"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteId(app.id)}
            aria-label={`Delete ${app.company}`}
            className="p-1 text-slate-400 hover:text-red-600"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Application Tracker
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track every company from Applied to Offer with interview countdown dates and direct links to your Projects & Resources.
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Application
        </button>
      </div>

      {/* Pipeline Summary */}
      <Card padding="md" className="flex flex-wrap items-center justify-between gap-6">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Total Tracked</p>
            <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {metrics.total}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">In Interview Loops</p>
            <p className="text-lg font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400">
              {metrics.interviewing}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Upcoming Dates</p>
            <p className="text-lg font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400">
              {upcoming.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Offers</p>
            <p className="text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {metrics.offers}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
              viewMode === 'kanban'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <KanbanSquare className="w-3.5 h-3.5" />
            Kanban
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
              viewMode === 'list'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            List
          </button>
        </div>
      </Card>

      {/* Filters */}
      {items.length > 0 && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by company, role, location, or notes..."
              aria-label="Search applications"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            aria-label="Filter by stage"
            className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
          >
            <option value="all">All stages</option>
            {APPLICATION_STAGES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Board or Table */}
      {items.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="w-5 h-5" />}
          title="No applications tracked yet"
          description="Add your first target company or active placement drive. Set an upcoming interview date to see a live countdown on your Dashboard."
          action={
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              Add First Application
            </button>
          }
        />
      ) : viewMode === 'kanban' ? (
        <Kanban
          columns={kanbanColumns}
          itemKey={(app) => app.id}
          onMoveItem={handleMoveStage}
          emptyColumnText="Drop card here"
          renderCard={(app) => (
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(app)}
                  className="text-left min-w-0"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {app.company}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {app.role}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteId(app.id)}
                  aria-label={`Delete ${app.company}`}
                  className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {app.nextInterviewDate && (
                <div className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 font-medium">
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate font-mono tabular-nums">
                    {app.nextInterviewDate}
                    {app.nextInterviewLabel ? ` · ${app.nextInterviewLabel}` : ''}
                  </span>
                </div>
              )}

              {app.notes && (
                <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                  {app.notes}
                </p>
              )}

              {(app.linkedProjectIds.length > 0 || app.linkedResourceIds.length > 0) && (
                <p className="text-[11px] text-slate-400 truncate">
                  {app.linkedProjectIds
                    .map((id) => projectMap.get(id)?.name)
                    .filter(Boolean)
                    .join(', ')}
                  {app.linkedProjectIds.length > 0 && app.linkedResourceIds.length > 0
                    ? ' · '
                    : ''}
                  {app.linkedResourceIds
                    .map((id) => resourceMap.get(id)?.title)
                    .filter(Boolean)
                    .join(', ')}
                </p>
              )}

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <select
                  value={app.stage}
                  aria-label={`Move ${app.company} stage`}
                  onChange={(e) => handleMoveStage(app.id, e.target.value)}
                  className="text-[11px] bg-transparent border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 text-slate-600 dark:text-slate-300"
                >
                  {APPLICATION_STAGES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  {app.appliedDate}
                </span>
              </div>
            </div>
          )}
        />
      ) : (
        <Table
          columns={tableColumns}
          data={filtered}
          rowKey={(app) => app.id}
          onRowClick={openEdit}
        />
      )}

      {/* Add / Edit Application Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Application' : 'Add Job Application'}
        subtitle="Link projects, study resources, and your resume version so prep stays organized per company."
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
              Save Application
            </button>
          </>
        }
      >
        <div className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Company *
              </label>
              <input
                type="text"
                value={form.company}
                onChange={(e) => setForm((f) => ({ ...f, company: e.target.value }))}
                placeholder="e.g., Atlassian, Razorpay, Amazon"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Role *
              </label>
              <input
                type="text"
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                placeholder="Software Developer / SDE-1"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Stage
              </label>
              <select
                value={form.stage}
                onChange={(e) =>
                  setForm((f) => ({ ...f, stage: e.target.value as ApplicationStage }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {APPLICATION_STAGES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Applied Date
              </label>
              <input
                type="date"
                value={form.appliedDate}
                onChange={(e) =>
                  setForm((f) => ({ ...f, appliedDate: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Location / Mode
              </label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                placeholder="Bengaluru / Remote"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Next Interview / OA Date (shows on Dashboard countdown)
              </label>
              <input
                type="date"
                value={form.nextInterviewDate}
                onChange={(e) =>
                  setForm((f) => ({ ...f, nextInterviewDate: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Upcoming Round Label
              </label>
              <input
                type="text"
                value={form.nextInterviewLabel}
                onChange={(e) =>
                  setForm((f) => ({ ...f, nextInterviewLabel: e.target.value }))
                }
                placeholder="e.g., Technical Round 1 / HR Discussion"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Job Posting / Portal URL
              </label>
              <input
                type="url"
                value={form.jobUrl}
                onChange={(e) => setForm((f) => ({ ...f, jobUrl: e.target.value }))}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Resume Version Used
              </label>
              <select
                value={form.resumeVersionId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, resumeVersionId: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="">None selected</option>
                {resumeVersions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Link Projects */}
          {projects.length > 0 && (
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Link Projects to Highlight (from Project Vault)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {projects.map((p) => {
                  const selected = form.linkedProjectIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleSelection('linkedProjectIds', p.id)}
                      className={`px-2.5 py-1 rounded-md border text-xs transition-colors ${
                        selected
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Link Resources */}
          {resources.length > 0 && (
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Link Prep Resources (from Resource Hub)
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {resources.map((r) => {
                  const selected = form.linkedResourceIds.includes(r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => toggleSelection('linkedResourceIds', r.id)}
                      className={`px-2.5 py-1 rounded-md border text-xs transition-colors ${
                        selected
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {r.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Notes & Interview Details
            </label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Recruiter name, OA platform (HackerRank/CodeSignal), company values, round feedback..."
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete application?"
        description="This permanently removes this company from your Application Tracker."
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onClose={() => setDeleteId(null)}
      />
    </div>
  );
}
