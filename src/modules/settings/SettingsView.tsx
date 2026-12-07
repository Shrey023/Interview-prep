import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Lightbulb,
  Moon,
  Plus,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Card,
  ConfirmDialog,
  CUSTOM_TRACKER_ICON_OPTIONS,
  EmptyState,
  IconRenderer,
  Modal,
  Tabs,
  useToast,
} from '../../components';
import { usePrepOS } from '../../core/store';
import {
  APP_VERSION,
  CURRENT_SCHEMA_VERSION,
  type CustomFieldType,
  type CustomTrackerField,
  type CustomTrackerView,
  type FeatureIdea,
  type ModuleViewProps,
  type ResolvedModule,
} from '../../core/types';

type SettingsTab = 'general' | 'modules' | 'trackers' | 'ideas' | 'changelog';

interface FieldDraft {
  name: string;
  type: CustomFieldType;
  optionsText: string;
}

const STARTER_TRACKERS: Array<{
  name: string;
  icon: string;
  description: string;
  defaultView: CustomTrackerView;
  fields: FieldDraft[];
}> = [
  {
    name: 'Referral Contacts',
    icon: 'Users',
    description: 'Track alumni, recruiters, and engineers for warm referrals.',
    defaultView: 'kanban',
    fields: [
      { name: 'Contact Name', type: 'text', optionsText: '' },
      { name: 'Company', type: 'text', optionsText: '' },
      { name: 'Status', type: 'select', optionsText: 'To Reach Out, Messaged, Replied, Referred' },
      { name: 'Profile URL', type: 'url', optionsText: '' },
      { name: 'Follow-up Date', type: 'date', optionsText: '' },
    ],
  },
  {
    name: 'Company Research',
    icon: 'Briefcase',
    description: 'Interview rounds, tech stack, culture notes, and priority rating.',
    defaultView: 'table',
    fields: [
      { name: 'Company', type: 'text', optionsText: '' },
      { name: 'Role / Track', type: 'text', optionsText: '' },
      { name: 'Interest', type: 'rating', optionsText: '' },
      { name: 'Careers URL', type: 'url', optionsText: '' },
      { name: 'Reviewed', type: 'checkbox', optionsText: '' },
    ],
  },
  {
    name: 'Aptitude Formulas',
    icon: 'GraduationCap',
    description: 'Quick-revision formulas and shortcuts for placement OA tests.',
    defaultView: 'checklist',
    fields: [
      { name: 'Topic / Formula', type: 'text', optionsText: '' },
      { name: 'Category', type: 'select', optionsText: 'Probability, Permutations, Time & Work, Speed & Distance' },
      { name: 'Mastered', type: 'checkbox', optionsText: '' },
      { name: 'Confidence', type: 'rating', optionsText: '' },
    ],
  },
];

export function SettingsView(_props: ModuleViewProps) {
  const {
    state,
    allModules,
    navigate,
    updateSettings,
    setModuleEnabled,
    renameModule,
    reorderModule,
    deleteModuleData,
    createCustomTracker,
    deleteCustomTracker,
    addFeatureIdea,
    updateFeatureIdea,
    deleteFeatureIdea,
    exportBackup,
    importBackup,
  } = usePrepOS();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingImportJson, setPendingImportJson] = useState<string | null>(null);

  // Module rename drafts
  const [renameDrafts, setRenameDrafts] = useState<Record<string, string>>({});
  const [clearDataTarget, setClearDataTarget] = useState<ResolvedModule | null>(null);

  // Custom tracker builder modal
  const [trackerModalOpen, setTrackerModalOpen] = useState(false);
  const [trackerName, setTrackerName] = useState('');
  const [trackerDesc, setTrackerDesc] = useState('');
  const [trackerIcon, setTrackerIcon] = useState<string>('Table2');
  const [trackerView, setTrackerView] = useState<CustomTrackerView>('table');
  const [fieldDrafts, setFieldDrafts] = useState<FieldDraft[]>([
    { name: 'Title', type: 'text', optionsText: '' },
    { name: 'Status', type: 'select', optionsText: 'To-do, In Progress, Done' },
  ]);
  const [removeTrackerTarget, setRemoveTrackerTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);

  // Feature idea form
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaDesc, setIdeaDesc] = useState('');
  const [ideaPriority, setIdeaPriority] = useState<FeatureIdea['priority']>('medium');

  const movableModules = allModules.filter((m) => !m.isCoreSettings);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPendingImportJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const confirmImportBackup = () => {
    if (!pendingImportJson) return;
    const res = importBackup(pendingImportJson);
    setPendingImportJson(null);
    if (res.ok) {
      showToast('Backup imported and migrated successfully.', { variant: 'success' });
    } else {
      showToast(res.error, { variant: 'error' });
    }
  };

  const handleCreateTracker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackerName.trim()) {
      showToast('Enter a tracker name.', { variant: 'error' });
      return;
    }

    const fields: CustomTrackerField[] = fieldDrafts
      .filter((f) => f.name.trim())
      .map((f, idx) => ({
        id: `fld-${Date.now().toString(36)}-${idx}`,
        name: f.name.trim(),
        type: f.type,
        options:
          f.type === 'select'
            ? f.optionsText
                .split(',')
                .map((o) => o.trim())
                .filter(Boolean)
            : undefined,
      }));

    if (fields.length === 0) {
      showToast('Add at least one field.', { variant: 'error' });
      return;
    }

    const created = createCustomTracker({
      name: trackerName.trim(),
      description: trackerDesc.trim(),
      icon: trackerIcon,
      defaultView: trackerView,
      fields,
    });

    setTrackerModalOpen(false);
    setTrackerName('');
    setTrackerDesc('');
    setFieldDrafts([
      { name: 'Title', type: 'text', optionsText: '' },
      { name: 'Status', type: 'select', optionsText: 'To-do, In Progress, Done' },
    ]);
    showToast(`Created "${created.name}" and added it to your sidebar.`, {
      variant: 'success',
    });
  };

  const applyStarterTemplate = (tpl: (typeof STARTER_TRACKERS)[number]) => {
    setTrackerName(tpl.name);
    setTrackerDesc(tpl.description);
    setTrackerIcon(tpl.icon);
    setTrackerView(tpl.defaultView);
    setFieldDrafts(tpl.fields.map((f) => ({ ...f })));
    setTrackerModalOpen(true);
  };

  const handleAddIdea = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ideaTitle.trim()) return;
    addFeatureIdea({
      title: ideaTitle.trim(),
      description: ideaDesc.trim(),
      priority: ideaPriority,
      status: 'idea',
      source: 'user',
    });
    setIdeaTitle('');
    setIdeaDesc('');
    showToast('Saved feature idea to backlog.', { variant: 'success' });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Settings & Feature Manager
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Manage theme, backups, enabled modules, custom trackers, and your feature backlog.
        </p>
      </div>

      <Tabs
        variant="underline"
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as SettingsTab)}
        tabs={[
          { id: 'general', label: 'General & Backup' },
          { id: 'modules', label: 'Feature Manager', count: movableModules.length },
          { id: 'trackers', label: 'Custom Trackers', count: state.customTrackers.length },
          { id: 'ideas', label: 'Feature Ideas', count: state.featureIdeas.length },
          { id: 'changelog', label: 'Change Log' },
        ]}
      />

      {/* TAB 1: GENERAL & BACKUP */}
      {activeTab === 'general' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card padding="lg" className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Appearance
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Switch between calm light mode and low-glare dark mode.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => updateSettings({ theme: 'light' })}
                className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg border text-sm font-medium transition-colors ${
                  state.settings.theme === 'light'
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <Sun className="w-4 h-4" />
                Light
              </button>
              <button
                type="button"
                onClick={() => updateSettings({ theme: 'dark' })}
                className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg border text-sm font-medium transition-colors ${
                  state.settings.theme === 'dark'
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <Moon className="w-4 h-4" />
                Dark
              </button>
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Priority Focus Areas
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                PrepOS gives extra visibility and weighting to your target growth areas across modules:
              </p>
              <p className="mt-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                {state.settings.priorityWeakAreas.join(' · ')}
              </p>
            </div>
          </Card>

          <Card padding="lg" className="space-y-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Local Backup & Restore
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                All PrepOS data lives in your browser under one versioned key (schema v{CURRENT_SCHEMA_VERSION}). Export weekly backups so you never lose progress.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-y border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Last backup: </span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {state.settings.lastBackupAt
                    ? new Date(state.settings.lastBackupAt).toLocaleString()
                    : 'Not exported yet'}
                </span>
              </div>

              <label className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <span>Remind every</span>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={state.settings.backupReminderDays}
                  onChange={(e) =>
                    updateSettings({
                      backupReminderDays: Math.max(1, Number(e.target.value) || 7),
                    })
                  }
                  className="w-16 px-2 py-1 text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <span>days</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  exportBackup();
                  showToast('JSON backup downloaded.', { variant: 'success' });
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON Backup
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON Backup
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileSelect}
                className="hidden"
              />
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: FEATURE MANAGER (MODULE 13) */}
      {activeTab === 'modules' && (
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Toggle modules on or off, rename them, or reorder your sidebar. Disabling a module hides it everywhere while keeping all its saved data intact.
          </p>

          <Card padding="none" className="divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {movableModules.map((mod, idx) => {
              const draft = renameDrafts[mod.id] ?? mod.displayName;
              const isRenamed = draft.trim() !== mod.displayName;

              return (
                <div
                  key={mod.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
                      <IconRenderer name={mod.icon} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={draft}
                          aria-label={`Rename ${mod.name}`}
                          onChange={(e) =>
                            setRenameDrafts((prev) => ({
                              ...prev,
                              [mod.id]: e.target.value,
                            }))
                          }
                          onBlur={() => {
                            if (isRenamed) {
                              renameModule(mod.id, draft);
                              showToast(`Renamed module to "${draft.trim() || mod.name}".`, {
                                variant: 'success',
                              });
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && isRenamed) {
                              renameModule(mod.id, draft);
                              showToast(`Renamed module to "${draft.trim() || mod.name}".`, {
                                variant: 'success',
                              });
                              (e.target as HTMLInputElement).blur();
                            }
                          }}
                          className="text-sm font-semibold bg-transparent border-b border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-blue-600 focus:outline-none text-slate-900 dark:text-slate-100 py-0.5"
                        />
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          {mod.isCustomTracker ? 'Custom tracker' : 'Built-in'} ·{' '}
                          {mod.enabled ? 'Enabled' : 'Hidden'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {mod.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => reorderModule(mod.id, 'up')}
                      aria-label={`Move ${mod.displayName} up`}
                      className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === movableModules.length - 1}
                      onClick={() => reorderModule(mod.id, 'down')}
                      aria-label={`Move ${mod.displayName} down`}
                      className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setModuleEnabled(mod.id, !mod.enabled);
                        showToast(
                          mod.enabled
                            ? `Hidden "${mod.displayName}". Its data is safely preserved.`
                            : `Enabled "${mod.displayName}".`,
                          { variant: 'info' }
                        );
                      }}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                        mod.enabled
                          ? 'border-emerald-600/30 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-950/60'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {mod.enabled ? 'Enabled' : 'Disabled'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setClearDataTarget(mod)}
                      className="px-3 py-1.5 text-xs font-medium rounded-md border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors whitespace-nowrap"
                    >
                      Delete module data
                    </button>
                  </div>
                </div>
              );
            })}
          </Card>
        </div>
      )}

      {/* TAB 3: CUSTOM TRACKERS */}
      {activeTab === 'trackers' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Build your own mini-modules with custom fields and table, Kanban, or checklist views. They appear automatically in the sidebar.
            </p>
            <button
              type="button"
              onClick={() => setTrackerModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New Custom Tracker
            </button>
          </div>

          {/* Starter Templates */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {STARTER_TRACKERS.map((tpl) => (
              <Card key={tpl.name} padding="md" className="flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <IconRenderer name={tpl.icon} className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>{tpl.name}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {tpl.description}
                  </p>
                  <p className="mt-2 text-xs text-slate-400 dark:text-slate-500 font-mono">
                    {tpl.fields.map((f) => f.name).join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => applyStarterTemplate(tpl)}
                  className="self-start text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Use Template
                </button>
              </Card>
            ))}
          </div>

          {/* User's Custom Trackers */}
          {state.customTrackers.length === 0 ? (
            <EmptyState
              title="No custom trackers created yet"
              description="Use one of the starter templates above or create a blank tracker for anything you want to track during placement season."
              action={
                <button
                  type="button"
                  onClick={() => setTrackerModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
                >
                  <Plus className="w-4 h-4" />
                  Create Custom Tracker
                </button>
              }
            />
          ) : (
            <Card padding="none" className="divide-y divide-slate-100 dark:divide-slate-800">
              {state.customTrackers.map((t) => {
                const count = (state.customTrackerRows[t.id] ?? []).length;
                return (
                  <div
                    key={t.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                        <IconRenderer name={t.icon} className="w-4 h-4 text-slate-700 dark:text-slate-300" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {t.name}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {count} entries · {t.fields.length} fields · Default: {t.defaultView}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => navigate(`/tracker/${t.id}`)}
                        className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => setRemoveTrackerTarget({ id: t.id, name: t.name })}
                        className="px-3 py-1.5 text-xs font-medium rounded-md border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                      >
                        Delete Tracker
                      </button>
                    </div>
                  </div>
                );
              })}
            </Card>
          )}
        </div>
      )}

      {/* TAB 4: FEATURE IDEAS BACKLOG */}
      {activeTab === 'ideas' && (
        <div className="space-y-5">
          <Card padding="md">
            <form onSubmit={handleAddIdea} className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Save a Feature Idea for Later
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={ideaTitle}
                  onChange={(e) => setIdeaTitle(e.target.value)}
                  placeholder="Idea title (e.g., C++ pointer quiz deck)"
                  className="md:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <select
                  value={ideaPriority}
                  onChange={(e) =>
                    setIdeaPriority(e.target.value as FeatureIdea['priority'])
                  }
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="high">High priority</option>
                  <option value="medium">Medium priority</option>
                  <option value="low">Low priority</option>
                </select>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
                >
                  Add Idea
                </button>
              </div>
              <input
                type="text"
                value={ideaDesc}
                onChange={(e) => setIdeaDesc(e.target.value)}
                placeholder="Optional details or why it would help..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </form>
          </Card>

          {state.featureIdeas.length === 0 ? (
            <EmptyState
              icon={<Lightbulb className="w-5 h-5" />}
              title="No feature ideas saved yet"
              description="Jot down workflow improvements you want to build later — Copilot will also be able to save ideas here in Phase 6."
            />
          ) : (
            <Card padding="none" className="divide-y divide-slate-100 dark:divide-slate-800">
              {state.featureIdeas.map((idea) => (
                <div
                  key={idea.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-semibold ${
                        idea.status === 'done'
                          ? 'line-through text-slate-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {idea.title}
                    </p>
                    {idea.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                        {idea.description}
                      </p>
                    )}
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                      Priority: {idea.priority} · Source: {idea.source} ·{' '}
                      <span className="tabular-nums">{idea.createdAt.slice(0, 10)}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={idea.status}
                      onChange={(e) =>
                        updateFeatureIdea(idea.id, {
                          status: e.target.value as FeatureIdea['status'],
                        })
                      }
                      aria-label={`Status for ${idea.title}`}
                      className="px-2.5 py-1 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200"
                    >
                      <option value="idea">Idea</option>
                      <option value="planned">Planned</option>
                      <option value="done">Done</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => deleteFeatureIdea(idea.id)}
                      aria-label={`Delete ${idea.title}`}
                      className="p-1.5 rounded text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </div>
      )}

      {/* TAB 5: CHANGE LOG */}
      {activeTab === 'changelog' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>
              App version:{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                v{APP_VERSION}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Storage schema:{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-100">
                v{CURRENT_SCHEMA_VERSION}
              </strong>
            </span>
          </div>

          {state.changelog.map((entry) => (
            <Card key={entry.id} padding="md" className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  v{entry.version} — {entry.title}
                </h3>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {entry.date}
                </span>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-sm text-slate-600 dark:text-slate-400">
                {entry.items.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}

      {/* Create Custom Tracker Modal */}
      <Modal
        open={trackerModalOpen}
        onClose={() => setTrackerModalOpen(false)}
        title="Create Custom Tracker"
        subtitle="Define fields now — you can always add or remove fields later without losing rows."
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setTrackerModalOpen(false)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-tracker-form"
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              Create Tracker
            </button>
          </>
        }
      >
        <form id="create-tracker-form" onSubmit={handleCreateTracker} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Tracker Name *
              </label>
              <input
                type="text"
                required
                value={trackerName}
                onChange={(e) => setTrackerName(e.target.value)}
                placeholder="e.g., Referral Contacts"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default View
              </label>
              <select
                value={trackerView}
                onChange={(e) => setTrackerView(e.target.value as CustomTrackerView)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="table">Table</option>
                <option value="kanban">Kanban</option>
                <option value="checklist">Checklist</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Description
            </label>
            <input
              type="text"
              value={trackerDesc}
              onChange={(e) => setTrackerDesc(e.target.value)}
              placeholder="What will you track here?"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Icon
            </label>
            <div className="flex flex-wrap gap-2">
              {CUSTOM_TRACKER_ICON_OPTIONS.map((iconName) => (
                <button
                  key={iconName}
                  type="button"
                  onClick={() => setTrackerIcon(iconName)}
                  aria-label={iconName}
                  className={`p-2 rounded-lg border transition-colors ${
                    trackerIcon === iconName
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <IconRenderer name={iconName} className="w-4 h-4" />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Fields
              </h3>
              <button
                type="button"
                onClick={() =>
                  setFieldDrafts((prev) => [
                    ...prev,
                    { name: '', type: 'text', optionsText: '' },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Field
              </button>
            </div>

            {fieldDrafts.map((field, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
              >
                <input
                  type="text"
                  value={field.name}
                  onChange={(e) =>
                    setFieldDrafts((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, name: e.target.value } : item
                      )
                    )
                  }
                  placeholder="Field name"
                  className="sm:col-span-4 px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <select
                  value={field.type}
                  onChange={(e) =>
                    setFieldDrafts((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, type: e.target.value as CustomFieldType }
                          : item
                      )
                    )
                  }
                  className="sm:col-span-3 px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value="text">Text</option>
                  <option value="number">Number</option>
                  <option value="date">Date</option>
                  <option value="select">Select</option>
                  <option value="checkbox">Checkbox</option>
                  <option value="url">URL</option>
                  <option value="rating">Rating</option>
                </select>
                <div className="sm:col-span-4">
                  {field.type === 'select' ? (
                    <input
                      type="text"
                      value={field.optionsText}
                      onChange={(e) =>
                        setFieldDrafts((prev) =>
                          prev.map((item, i) =>
                            i === idx
                              ? { ...item, optionsText: e.target.value }
                              : item
                          )
                        )
                      }
                      placeholder="Opt 1, Opt 2, Opt 3"
                      className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  ) : (
                    <span className="text-xs text-slate-400">No extra options</span>
                  )}
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={fieldDrafts.length <= 1}
                    onClick={() =>
                      setFieldDrafts((prev) => prev.filter((_, i) => i !== idx))
                    }
                    aria-label="Remove field"
                    className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </form>
      </Modal>

      {/* Destructive Delete Module Data Confirmation (Auto-downloads backup first) */}
      <ConfirmDialog
        open={Boolean(clearDataTarget)}
        onClose={() => setClearDataTarget(null)}
        onConfirm={() => {
          if (clearDataTarget) {
            deleteModuleData(clearDataTarget.id);
            showToast(
              `Backup downloaded and data cleared for "${clearDataTarget.displayName}".`,
              { variant: 'info' }
            );
          }
        }}
        title={`Delete Data — ${clearDataTarget?.displayName ?? ''}`}
        description="PrepOS will automatically download a full JSON backup before clearing all items stored in this module. The module itself stays available."
        confirmLabel="Backup & Delete Data"
        requireTypedText="DELETE"
        destructive
      />

      {/* Delete Custom Tracker Confirmation */}
      <ConfirmDialog
        open={Boolean(removeTrackerTarget)}
        onClose={() => setRemoveTrackerTarget(null)}
        onConfirm={() => {
          if (removeTrackerTarget) {
            deleteCustomTracker(removeTrackerTarget.id);
            showToast(
              `Backup downloaded and custom tracker "${removeTrackerTarget.name}" removed.`,
              { variant: 'info' }
            );
          }
        }}
        title={`Delete Tracker — ${removeTrackerTarget?.name ?? ''}`}
        description="A full JSON backup will download automatically before permanently removing this custom tracker and all of its rows."
        confirmLabel="Backup & Delete Tracker"
        requireTypedText={removeTrackerTarget?.name ?? 'DELETE'}
        destructive
      />

      {/* Import Backup Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingImportJson)}
        onClose={() => setPendingImportJson(null)}
        onConfirm={confirmImportBackup}
        title="Import JSON Backup"
        description="Importing this backup will replace your current PrepOS workspace state with the migrated contents of the selected file. Export a backup first if you want to keep your current state."
        confirmLabel="Import & Replace"
      />
    </div>
  );
}
