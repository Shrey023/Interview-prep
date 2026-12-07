import React, { useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Settings2,
  Star,
  Trash2,
} from 'lucide-react';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  IconRenderer,
  Kanban,
  Modal,
  Table,
  Tabs,
  useToast,
  type KanbanColumnDef,
  type TableColumn,
} from '../../components';
import { usePrepOS } from '../../core/store';
import type {
  CustomFieldType,
  CustomTrackerDef,
  CustomTrackerField,
  CustomTrackerRow,
  CustomTrackerView as TrackerViewMode,
  ModuleViewProps,
} from '../../core/types';

function renderFieldValue(
  field: CustomTrackerField,
  val: string | number | boolean | null | undefined
): React.ReactNode {
  if (val === null || val === undefined || val === '') {
    return <span className="text-slate-400 dark:text-slate-500">—</span>;
  }

  switch (field.type) {
    case 'checkbox':
      return (
        <span
          className={`text-xs font-medium ${
            val ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {val ? 'Done' : 'Open'}
        </span>
      );
    case 'url': {
      const str = String(val);
      const href = /^https?:\/\//i.test(str) ? str : `https://${str}`;
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline max-w-[200px] truncate"
        >
          <span className="truncate">{str.replace(/^https?:\/\//i, '')}</span>
          <ExternalLink className="w-3 h-3 shrink-0" />
        </a>
      );
    }
    case 'rating': {
      const rating = Math.max(0, Math.min(5, Number(val) || 0));
      return (
        <span className="inline-flex items-center gap-0.5 text-amber-500" aria-label={`${rating} out of 5`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Star
              key={n}
              className={`w-3.5 h-3.5 ${
                n <= rating ? 'fill-amber-500 text-amber-500' : 'text-slate-300 dark:text-slate-700'
              }`}
            />
          ))}
        </span>
      );
    }
    case 'number':
    case 'date':
      return <span className="font-mono tabular-nums">{String(val)}</span>;
    default:
      return <span>{String(val)}</span>;
  }
}

export function CustomTrackerView({ moduleId, displayName }: ModuleViewProps) {
  const {
    state,
    upsertTrackerRow,
    deleteTrackerRow,
    addTrackerField,
    removeTrackerField,
    updateCustomTracker,
  } = usePrepOS();
  const { showToast } = useToast();

  const tracker: CustomTrackerDef | undefined = state.customTrackers.find(
    (t) => t.id === moduleId
  );
  const rows: CustomTrackerRow[] = state.customTrackerRows[moduleId] ?? [];

  const [viewMode, setViewMode] = useState<TrackerViewMode>(
    tracker?.defaultView ?? 'table'
  );
  const [search, setSearch] = useState('');

  const [rowModalOpen, setRowModalOpen] = useState(false);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [rowValues, setRowValues] = useState<
    Record<string, string | number | boolean | null>
  >({});

  const [fieldsModalOpen, setFieldsModalOpen] = useState(false);
  const [newFieldName, setNewFieldName] = useState('');
  const [newFieldType, setNewFieldType] = useState<CustomFieldType>('text');
  const [newFieldOptions, setNewFieldOptions] = useState('');

  const [deleteRowTarget, setDeleteRowTarget] = useState<CustomTrackerRow | null>(null);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      Object.values(row.values).some(
        (v) => v !== null && v !== undefined && String(v).toLowerCase().includes(q)
      )
    );
  }, [rows, search]);

  if (!tracker) {
    return (
      <EmptyState
        title="Tracker not found"
        description="This custom tracker may have been removed."
      />
    );
  }

  const openAddRow = () => {
    setEditingRowId(null);
    const initial: Record<string, string | number | boolean | null> = {};
    for (const f of tracker.fields) {
      if (f.type === 'checkbox') initial[f.id] = false;
      else if (f.type === 'rating') initial[f.id] = 3;
      else if (f.type === 'select') initial[f.id] = f.options?.[0] ?? '';
      else initial[f.id] = '';
    }
    setRowValues(initial);
    setRowModalOpen(true);
  };

  const openEditRow = (row: CustomTrackerRow) => {
    setEditingRowId(row.id);
    setRowValues({ ...row.values });
    setRowModalOpen(true);
  };

  const handleSaveRow = (e: React.FormEvent) => {
    e.preventDefault();
    upsertTrackerRow(tracker.id, {
      id: editingRowId ?? undefined,
      values: rowValues,
    });
    setRowModalOpen(false);
    showToast(editingRowId ? 'Row updated.' : 'Row added.', { variant: 'success' });
  };

  const handleAddField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFieldName.trim()) {
      showToast('Enter a field name.', { variant: 'error' });
      return;
    }
    const options =
      newFieldType === 'select'
        ? newFieldOptions
            .split(',')
            .map((o) => o.trim())
            .filter(Boolean)
        : undefined;
    if (newFieldType === 'select' && (!options || options.length === 0)) {
      showToast('Add at least one comma-separated option for select fields.', {
        variant: 'error',
      });
      return;
    }

    addTrackerField(tracker.id, {
      name: newFieldName.trim(),
      type: newFieldType,
      options,
    });
    setNewFieldName('');
    setNewFieldOptions('');
    showToast(`Added field "${newFieldName.trim()}". Existing rows were preserved.`, {
      variant: 'success',
    });
  };

  // Identify primary fields for Kanban / Checklist rendering
  const firstSelectField = tracker.fields.find((f) => f.type === 'select');
  const firstCheckboxField = tracker.fields.find((f) => f.type === 'checkbox');
  const primaryTitleField =
    tracker.fields.find((f) => f.type === 'text') ?? tracker.fields[0];

  const tableColumns: TableColumn<CustomTrackerRow>[] = [
    ...tracker.fields.map((field) => ({
      key: field.id,
      header: field.name,
      align: (field.type === 'number' ? 'right' : 'left') as 'left' | 'right',
      render: (row: CustomTrackerRow) => renderFieldValue(field, row.values[field.id]),
    })),
    {
      key: '__actions',
      header: 'Actions',
      align: 'right',
      render: (row: CustomTrackerRow) => (
        <div
          className="inline-flex items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => openEditRow(row)}
            aria-label="Edit row"
            className="p-1.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteRowTarget(row)}
            aria-label="Delete row"
            className="p-1.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ),
    },
  ];

  // Build Kanban columns from first select field or single fallback column
  const kanbanColumns: KanbanColumnDef<CustomTrackerRow>[] = useMemo(() => {
    if (!firstSelectField) {
      return [
        {
          id: '__all',
          title: 'All Items (add a Select field for stages)',
          items: filteredRows,
        },
      ];
    }
    const opts = firstSelectField.options?.length
      ? firstSelectField.options
      : ['Uncategorized'];
    const cols: KanbanColumnDef<CustomTrackerRow>[] = opts.map((opt) => ({
      id: opt,
      title: opt,
      items: filteredRows.filter(
        (r) => String(r.values[firstSelectField.id] ?? '') === opt
      ),
    }));
    const uncategorized = filteredRows.filter(
      (r) => !opts.includes(String(r.values[firstSelectField.id] ?? ''))
    );
    if (uncategorized.length > 0) {
      cols.push({ id: '__other', title: 'Other', items: uncategorized });
    }
    return cols;
  }, [filteredRows, firstSelectField]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 mt-0.5">
            <IconRenderer name={tracker.icon} className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {displayName}
            </h1>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              {tracker.description || 'Custom tracker module'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setFieldsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Settings2 className="w-3.5 h-3.5" />
            Manage Fields ({tracker.fields.length})
          </button>
          <button
            type="button"
            onClick={openAddRow}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Entry
          </button>
        </div>
      </div>

      {/* Controls bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs
          activeTab={viewMode}
          onChange={(id) => {
            const next = id as TrackerViewMode;
            setViewMode(next);
            updateCustomTracker(tracker.id, { defaultView: next });
          }}
          tabs={[
            { id: 'table', label: 'Table' },
            { id: 'kanban', label: 'Kanban' },
            { id: 'checklist', label: 'Checklist' },
          ]}
        />

        <div className="relative sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search entries..."
            aria-label="Search tracker entries"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* Data Views */}
      {rows.length === 0 ? (
        <EmptyState
          icon={<IconRenderer name={tracker.icon} className="w-5 h-5" />}
          title={`No entries in ${displayName} yet`}
          description="Add your first row or customize the fields anytime — existing data stays safe when fields change."
          action={
            <button
              type="button"
              onClick={openAddRow}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              <Plus className="w-4 h-4" />
              Add First Entry
            </button>
          }
        />
      ) : viewMode === 'table' ? (
        <Table
          columns={tableColumns}
          data={filteredRows}
          rowKey={(r) => r.id}
          onRowClick={openEditRow}
        />
      ) : viewMode === 'kanban' ? (
        <Kanban
          columns={kanbanColumns}
          itemKey={(r) => r.id}
          onMoveItem={
            firstSelectField
              ? (rowId, toCol) => {
                  const target = rows.find((r) => r.id === rowId);
                  if (!target || toCol === '__other') return;
                  upsertTrackerRow(tracker.id, {
                    id: target.id,
                    values: { ...target.values, [firstSelectField.id]: toCol },
                  });
                }
              : undefined
          }
          renderCard={(row) => (
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEditRow(row)}
                  className="text-left text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400"
                >
                  {primaryTitleField
                    ? String(row.values[primaryTitleField.id] || 'Untitled')
                    : 'Untitled'}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteRowTarget(row)}
                  aria-label="Delete entry"
                  className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                {tracker.fields
                  .filter(
                    (f) => f.id !== primaryTitleField?.id && f.id !== firstSelectField?.id
                  )
                  .slice(0, 3)
                  .map((f) => (
                    <div key={f.id} className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">{f.name}</span>
                      <span className="truncate">{renderFieldValue(f, row.values[f.id])}</span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        />
      ) : (
        /* Checklist View */
        <Card padding="none" className="divide-y divide-slate-100 dark:divide-slate-800">
          {filteredRows.map((row) => {
            const checkKey = firstCheckboxField ? firstCheckboxField.id : '__checked';
            const checked = Boolean(row.values[checkKey]);

            return (
              <div
                key={row.id}
                className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    aria-label={checked ? 'Mark incomplete' : 'Mark complete'}
                    onClick={() =>
                      upsertTrackerRow(tracker.id, {
                        id: row.id,
                        values: { ...row.values, [checkKey]: !checked },
                      })
                    }
                    className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                      checked
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-slate-300 dark:border-slate-600 hover:border-blue-500'
                    }`}
                  >
                    {checked && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => openEditRow(row)}
                      className={`text-left text-sm font-medium truncate block ${
                        checked
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {primaryTitleField
                        ? String(row.values[primaryTitleField.id] || 'Untitled')
                        : 'Untitled'}
                    </button>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {tracker.fields
                        .filter((f) => f.id !== primaryTitleField?.id && f.id !== checkKey)
                        .slice(0, 3)
                        .map((f, idx) => (
                          <React.Fragment key={f.id}>
                            {idx > 0 && <span aria-hidden="true">·</span>}
                            <span>
                              {f.name}: {renderFieldValue(f, row.values[f.id])}
                            </span>
                          </React.Fragment>
                        ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditRow(row)}
                    aria-label="Edit entry"
                    className="p-1.5 rounded text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteRowTarget(row)}
                    aria-label="Delete entry"
                    className="p-1.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      {/* Add / Edit Row Modal */}
      <Modal
        open={rowModalOpen}
        onClose={() => setRowModalOpen(false)}
        title={editingRowId ? `Edit ${displayName} Entry` : `Add ${displayName} Entry`}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRowModalOpen(false)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="custom-row-form"
              className="px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              {editingRowId ? 'Save Changes' : 'Add Entry'}
            </button>
          </>
        }
      >
        <form id="custom-row-form" onSubmit={handleSaveRow} className="space-y-4">
          {tracker.fields.map((field) => {
            const value = rowValues[field.id];
            return (
              <div key={field.id}>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {field.name}
                </label>

                {field.type === 'checkbox' ? (
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(value)}
                      onChange={(e) =>
                        setRowValues((v) => ({ ...v, [field.id]: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                    />
                    <span>Checked</span>
                  </label>
                ) : field.type === 'select' ? (
                  <select
                    value={String(value ?? '')}
                    onChange={(e) =>
                      setRowValues((v) => ({ ...v, [field.id]: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">Select...</option>
                    {(field.options ?? []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : field.type === 'rating' ? (
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRowValues((v) => ({ ...v, [field.id]: n }))}
                        className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label={`Rate ${n} out of 5`}
                      >
                        <Star
                          className={`w-5 h-5 ${
                            n <= (Number(value) || 0)
                              ? 'fill-amber-500 text-amber-500'
                              : 'text-slate-300 dark:text-slate-700'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                ) : (
                  <input
                    type={
                      field.type === 'number'
                        ? 'number'
                        : field.type === 'date'
                          ? 'date'
                          : field.type === 'url'
                            ? 'url'
                            : 'text'
                    }
                    value={String(value ?? '')}
                    onChange={(e) =>
                      setRowValues((v) => ({
                        ...v,
                        [field.id]:
                          field.type === 'number'
                            ? e.target.value === ''
                              ? ''
                              : Number(e.target.value)
                            : e.target.value,
                      }))
                    }
                    placeholder={field.type === 'url' ? 'https://...' : ''}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                )}
              </div>
            );
          })}
        </form>
      </Modal>

      {/* Manage Fields Modal */}
      <Modal
        open={fieldsModalOpen}
        onClose={() => setFieldsModalOpen(false)}
        title={`Fields — ${displayName}`}
        subtitle="Adding or removing fields never deletes your existing rows."
        size="md"
      >
        <div className="space-y-5">
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
            {tracker.fields.map((field) => (
              <div
                key={field.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
              >
                <div>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {field.name}
                  </span>
                  <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                    · {field.type}
                    {field.options?.length ? ` (${field.options.join(', ')})` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={tracker.fields.length <= 1}
                  onClick={() => {
                    removeTrackerField(tracker.id, field.id);
                    showToast(`Removed field "${field.name}".`, { variant: 'info' });
                  }}
                  aria-label={`Remove ${field.name}`}
                  className="p-1.5 rounded text-slate-400 hover:text-red-600 disabled:opacity-30"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddField}
            className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800"
          >
            <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Add New Field
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={newFieldName}
                onChange={(e) => setNewFieldName(e.target.value)}
                placeholder="Field name (e.g., Company)"
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <select
                value={newFieldType}
                onChange={(e) => setNewFieldType(e.target.value as CustomFieldType)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="text">Text</option>
                <option value="number">Number</option>
                <option value="date">Date</option>
                <option value="select">Select (dropdown / Kanban stages)</option>
                <option value="checkbox">Checkbox</option>
                <option value="url">URL</option>
                <option value="rating">Rating (1–5)</option>
              </select>
            </div>
            {newFieldType === 'select' && (
              <input
                type="text"
                value={newFieldOptions}
                onChange={(e) => setNewFieldOptions(e.target.value)}
                placeholder="Options comma-separated (e.g., To Reach Out, Replied, Referred)"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            )}
            <button
              type="submit"
              className="px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors"
            >
              Add Field
            </button>
          </form>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteRowTarget)}
        onClose={() => setDeleteRowTarget(null)}
        onConfirm={() => {
          if (deleteRowTarget) {
            deleteTrackerRow(tracker.id, deleteRowTarget.id);
            showToast('Entry deleted.', { variant: 'info' });
          }
        }}
        title="Delete Entry"
        description="Remove this entry from the tracker?"
        confirmLabel="Delete"
        destructive
      />
    </div>
  );
}
