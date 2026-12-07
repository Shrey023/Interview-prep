import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  MarkdownView,
  Modal,
  ProgressBar,
  Tabs,
  useToast,
} from '../../components';
import { usePrepOS } from '../../core/store';
import type { ModuleViewProps } from '../../core/types';
import {
  reviewResumeWithGemini,
  rewriteBulletWithGemini,
} from './geminiResume';
import {
  createInitialResumeSlice,
  getResumeReminderStatus,
} from './storage';
import type { ResumeSlice, ResumeVersion } from './types';

const EMPTY_VERSION_FORM = {
  label: '',
  targetRole: 'Software Development Engineer (SDE)',
  fileUrl: '',
  resumeText: '',
  notes: '',
  isPrimary: true,
};

export function ResumeView({ moduleId }: ModuleViewProps) {
  const { getModuleSlice, setModuleSlice } = usePrepOS();
  const { showToast } = useToast();

  const slice = getModuleSlice<ResumeSlice>(moduleId, createInitialResumeSlice());
  const versions = slice?.versions ?? [];
  const checklist = slice?.checklist ?? createInitialResumeSlice().checklist;
  const reminderIntervalDays = slice?.reminderIntervalDays ?? 14;

  const [activeTab, setActiveTab] = useState<'versions' | 'checklist' | 'review'>('versions');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_VERSION_FORM);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  // AI Review & Bullet Rewriter state
  const [selectedReviewVersionId, setSelectedReviewVersionId] = useState<string>(
    versions.find((v) => v.isPrimary)?.id ?? versions[0]?.id ?? ''
  );
  const [jobDesc, setJobDesc] = useState('');
  const [reviewLoading, setReviewLoading] = useState(false);

  const [bulletInput, setBulletInput] = useState('');
  const [bulletTech, setBulletTech] = useState('');
  const [bulletLoading, setBulletLoading] = useState(false);
  const [bulletResult, setBulletResult] = useState('');

  const reminder = useMemo(() => getResumeReminderStatus(slice), [slice]);

  const activeReviewVersion = useMemo(
    () =>
      versions.find((v) => v.id === selectedReviewVersionId) ??
      versions.find((v) => v.isPrimary) ??
      versions[0] ??
      null,
    [versions, selectedReviewVersionId]
  );

  const openNewModal = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_VERSION_FORM,
      isPrimary: versions.length === 0,
    });
    setModalOpen(true);
  };

  const openEditModal = (v: ResumeVersion) => {
    setEditingId(v.id);
    setForm({
      label: v.label,
      targetRole: v.targetRole,
      fileUrl: v.fileUrl,
      resumeText: v.resumeText,
      notes: v.notes,
      isPrimary: v.isPrimary,
    });
    setModalOpen(true);
  };

  const handleSaveVersion = () => {
    if (!form.label.trim()) {
      showToast('Enter a version label (e.g., SDE General v2).', { variant: 'error' });
      return;
    }

    const now = new Date().toISOString();
    setModuleSlice<ResumeSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialResumeSlice();
      const existing = base.versions.find((v) => v.id === editingId);
      const nextVersion: ResumeVersion = {
        id:
          editingId ??
          `res-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        label: form.label.trim(),
        targetRole: form.targetRole.trim() || 'Software Developer',
        fileUrl: form.fileUrl.trim(),
        resumeText: form.resumeText.trim(),
        notes: form.notes.trim(),
        isPrimary: form.isPrimary,
        createdAt: existing?.createdAt ?? now,
        lastUpdatedAt: now,
      };

      const mapped = existing
        ? base.versions.map((v) => (v.id === existing.id ? nextVersion : v))
        : [nextVersion, ...base.versions];

      const normalized = nextVersion.isPrimary
        ? mapped.map((v) => ({ ...v, isPrimary: v.id === nextVersion.id }))
        : mapped;

      return { ...base, versions: normalized };
    });

    setModalOpen(false);
    showToast(editingId ? 'Resume version updated.' : 'Resume version added.', {
      variant: 'success',
    });
  };

  const handleSetPrimary = (id: string) => {
    setModuleSlice<ResumeSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialResumeSlice();
      return {
        ...base,
        versions: base.versions.map((v) => ({ ...v, isPrimary: v.id === id })),
      };
    });
    showToast('Primary resume updated.', { variant: 'success' });
  };

  const handleMarkReviewedToday = (id: string) => {
    const now = new Date().toISOString();
    setModuleSlice<ResumeSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialResumeSlice();
      return {
        ...base,
        versions: base.versions.map((v) =>
          v.id === id ? { ...v, lastUpdatedAt: now } : v
        ),
      };
    });
    showToast('Resume timestamp refreshed — freshness reminder reset.', {
      variant: 'success',
    });
  };

  const handleDeleteVersion = () => {
    if (!deleteId) return;
    setModuleSlice<ResumeSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialResumeSlice();
      const remaining = base.versions.filter((v) => v.id !== deleteId);
      if (remaining.length > 0 && !remaining.some((v) => v.isPrimary)) {
        remaining[0] = { ...remaining[0], isPrimary: true };
      }
      return { ...base, versions: remaining };
    });
    setDeleteId(null);
    showToast('Resume version deleted.', { variant: 'info' });
  };

  const toggleChecklist = (id: string) => {
    setModuleSlice<ResumeSlice>(moduleId, (prev) => {
      const base = prev ?? createInitialResumeSlice();
      return {
        ...base,
        checklist: base.checklist.map((item) =>
          item.id === id ? { ...item, checked: !item.checked } : item
        ),
      };
    });
  };

  const handleRunReview = async () => {
    if (!activeReviewVersion || !activeReviewVersion.resumeText.trim()) {
      showToast(
        'Paste your resume text into a Resume Version first so Gemini can review it.',
        { variant: 'info' }
      );
      return;
    }

    setReviewLoading(true);
    try {
      const md = await reviewResumeWithGemini({
        resumeText: activeReviewVersion.resumeText,
        targetRole: activeReviewVersion.targetRole,
        jobDescription: jobDesc,
      });
      setModuleSlice<ResumeSlice>(moduleId, (prev) => {
        const base = prev ?? createInitialResumeSlice();
        return {
          ...base,
          lastAiReview: {
            versionLabel: activeReviewVersion.label,
            jobTitle: jobDesc.trim() ? 'JD-Targeted Review' : activeReviewVersion.targetRole,
            markdown: md,
            generatedAt: new Date().toISOString(),
          },
        };
      });
      showToast('Resume review completed.', { variant: 'success' });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not review resume right now.';
      showToast(msg, {
        variant: 'error',
        action: { label: 'Retry', onClick: () => void handleRunReview() },
      });
    } finally {
      setReviewLoading(false);
    }
  };

  const handleRewriteBullet = async () => {
    if (!bulletInput.trim()) {
      showToast('Paste a resume bullet to strengthen.', { variant: 'info' });
      return;
    }
    setBulletLoading(true);
    try {
      const md = await rewriteBulletWithGemini({
        bullet: bulletInput,
        techStack: bulletTech,
      });
      setBulletResult(md);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not rewrite bullet right now.';
      showToast(msg, {
        variant: 'error',
        action: { label: 'Retry', onClick: () => void handleRewriteBullet() },
      });
    } finally {
      setBulletLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Resume Tracker
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage role-tailored resume versions, stay on top of update reminders, verify ATS hygiene, and run Gemini JD match reviews.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewModal}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Resume Version
        </button>
      </div>

      {/* Freshness Reminder & Readiness Summary */}
      <Card padding="md" className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          {reminder.status === 'fresh' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          )}
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {reminder.status === 'missing'
                ? 'No resume version added yet'
                : reminder.status === 'due'
                ? `Resume update reminder due (${reminder.daysSinceUpdate} days since last edit)`
                : `Resume is fresh (${reminder.daysSinceUpdate} day${
                    reminder.daysSinceUpdate === 1 ? '' : 's'
                  } since last update)`}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {reminder.primaryLabel
                ? `Primary: ${reminder.primaryLabel} · Reminder cadence: every ${reminderIntervalDays} days`
                : 'Add your Overleaf/Drive link and paste your resume text to unlock ATS & JD reviews.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="w-48">
            <ProgressBar
              label="ATS Checklist"
              value={reminder.checklistDone}
              max={reminder.checklistTotal}
              barColorClass="bg-emerald-600"
            />
          </div>

          <select
            value={reminderIntervalDays}
            aria-label="Resume reminder interval"
            onChange={(e) =>
              setModuleSlice<ResumeSlice>(moduleId, (prev) => ({
                ...(prev ?? createInitialResumeSlice()),
                reminderIntervalDays: Number(e.target.value),
              }))
            }
            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300"
          >
            <option value={7}>Remind every 7d</option>
            <option value={14}>Remind every 14d</option>
            <option value={30}>Remind every 30d</option>
          </select>
        </div>
      </Card>

      {/* Tabs */}
      <Tabs
        variant="underline"
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as 'versions' | 'checklist' | 'review')}
        tabs={[
          { id: 'versions', label: 'Resume Versions', count: versions.length },
          {
            id: 'checklist',
            label: 'ATS & Quality Checklist',
            count: reminder.checklistDone,
          },
          { id: 'review', label: 'Gemini Review & Bullet Lab' },
        ]}
      />

      {/* TAB 1: VERSIONS */}
      {activeTab === 'versions' && (
        <div>
          {versions.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-5 h-5" />}
              title="Add your first resume version"
              description="Track your Overleaf/Google Drive PDF link, paste the plain text for Gemini JD matching, and link versions directly to job applications."
              action={
                <button
                  type="button"
                  onClick={openNewModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Resume Version
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {versions.map((v) => (
                <Card key={v.id} padding="md" className="flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          {v.isPrimary && (
                            <span className="font-semibold text-blue-600 dark:text-blue-400">
                              Primary
                            </span>
                          )}
                          {v.isPrimary && <span aria-hidden="true">·</span>}
                          <span>{v.targetRole}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Updated {v.lastUpdatedAt.slice(0, 10)}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {v.label}
                        </h3>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {!v.isPrimary && (
                          <button
                            type="button"
                            onClick={() => handleSetPrimary(v.id)}
                            title="Set as primary resume"
                            aria-label={`Set ${v.label} as primary`}
                            className="p-1.5 rounded text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Star className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(v)}
                          aria-label={`Edit ${v.label}`}
                          className="p-1.5 rounded text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteId(v.id)}
                          aria-label={`Delete ${v.label}`}
                          className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {v.notes && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {v.notes}
                      </p>
                    )}

                    <p className="text-xs text-slate-400">
                      {v.resumeText.trim()
                        ? `Resume text saved (${v.resumeText.trim().split(/\s+/).length} words — ready for Gemini review)`
                        : 'No plain text pasted yet — edit to paste text for ATS & JD review'}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-3">
                      {v.fileUrl && (
                        <a
                          href={v.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          Open PDF / Link
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedReviewVersionId(v.id);
                          setActiveTab('review');
                        }}
                        className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300 hover:text-blue-600"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Review with Gemini
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleMarkReviewedToday(v.id)}
                      className="text-emerald-700 dark:text-emerald-400 font-medium hover:underline"
                    >
                      Mark Fresh Today
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ATS CHECKLIST */}
      {activeTab === 'checklist' && (
        <Card padding="md" className="divide-y divide-slate-100 dark:divide-slate-800">
          {checklist.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => toggleChecklist(item.id)}
              className="w-full py-3 flex items-start gap-3 text-left hover:bg-slate-50/60 dark:hover:bg-slate-800/30 px-2 rounded transition-colors"
            >
              <span
                className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                  item.checked
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              >
                {item.checked && <Check className="w-3 h-3" />}
              </span>
              <div className="flex-1 min-w-0">
                <p
                  className={`text-sm ${
                    item.checked
                      ? 'line-through text-slate-400'
                      : 'text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {item.label}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">{item.category}</p>
              </div>
            </button>
          ))}
        </Card>
      )}

      {/* TAB 3: GEMINI REVIEW & BULLET LAB */}
      {activeTab === 'review' && (
        <div className="space-y-6">
          <Card padding="md" className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Resume ATS & Job Description Match
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select a resume version (with pasted text) and optionally paste a target job description to catch missing keywords and weak bullets.
              </p>
            </div>

            {versions.length === 0 ? (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Add a Resume Version with your pasted resume text first.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Resume Version to Review
                    </label>
                    <select
                      value={activeReviewVersion?.id ?? ''}
                      onChange={(e) => setSelectedReviewVersionId(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      {versions.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label} ({v.targetRole})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Job Description (optional)
                  </label>
                  <textarea
                    rows={4}
                    value={jobDesc}
                    onChange={(e) => setJobDesc(e.target.value)}
                    placeholder="Paste the job description here to check keyword alignment..."
                    className="w-full p-3 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => void handleRunReview()}
                  disabled={reviewLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-60"
                >
                  {reviewLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {reviewLoading ? 'Analyzing resume...' : 'Review Resume with Gemini'}
                </button>
              </>
            )}

            {slice?.lastAiReview && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <p className="text-xs text-slate-400">
                  Last review: {slice.lastAiReview.versionLabel} ·{' '}
                  {slice.lastAiReview.generatedAt.slice(0, 10)}
                </p>
                <MarkdownView content={slice.lastAiReview.markdown} />
              </div>
            )}
          </Card>

          {/* Bullet Rewriter */}
          <Card padding="md" className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Impact Bullet Rewriter
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Turn a passive project description into 3 punchy engineering resume bullets.
              </p>
            </div>

            <textarea
              rows={2}
              value={bulletInput}
              onChange={(e) => setBulletInput(e.target.value)}
              placeholder="e.g., Worked on backend APIs and fixed bugs in the database for a shopping app"
              className="w-full p-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={bulletTech}
                onChange={(e) => setBulletTech(e.target.value)}
                placeholder="Tech used (optional: Node.js, PostgreSQL, React, C++)"
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => void handleRewriteBullet()}
                disabled={bulletLoading}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
              >
                {bulletLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                Strengthen Bullet
              </button>
            </div>

            {bulletResult && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <MarkdownView content={bulletResult} />
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Add/Edit Resume Version Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Resume Version' : 'Add Resume Version'}
        subtitle="Store your Overleaf/Google Drive URL and plain text for quick ATS checks."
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
              onClick={handleSaveVersion}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              Save Version
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Version Label *
              </label>
              <input
                type="text"
                value={form.label}
                onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                placeholder="e.g., SDE General v2.1"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target Role
              </label>
              <input
                type="text"
                value={form.targetRole}
                onChange={(e) => setForm((f) => ({ ...f, targetRole: e.target.value }))}
                placeholder="Software Developer / Full-Stack"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              PDF / Overleaf / Drive Link
            </label>
            <input
              type="url"
              value={form.fileUrl}
              onChange={(e) => setForm((f) => ({ ...f, fileUrl: e.target.value }))}
              placeholder="https://drive.google.com/..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Notes / What Changed
            </label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="e.g., Emphasized C++ & SQL project metrics"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
              Plain Resume Text (for Gemini ATS & JD Review)
            </label>
            <textarea
              rows={7}
              value={form.resumeText}
              onChange={(e) => setForm((f) => ({ ...f, resumeText: e.target.value }))}
              placeholder="Paste your resume text here..."
              className="w-full p-2.5 font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={form.isPrimary}
              onChange={(e) => setForm((f) => ({ ...f, isPrimary: e.target.checked }))}
              className="rounded border-slate-300"
            />
            Set as primary resume version
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title="Delete resume version?"
        description="This removes this resume version from Resume Tracker."
        confirmLabel="Delete"
        destructive
        onConfirm={handleDeleteVersion}
        onClose={() => setDeleteId(null)}
      />
    </div>
  );
}
