import React from 'react';

export interface KanbanColumnDef<T> {
  id: string;
  title: string;
  items: T[];
}

export interface KanbanProps<T> {
  columns: KanbanColumnDef<T>[];
  itemKey: (item: T) => string;
  renderCard: (item: T, columnId: string) => React.ReactNode;
  onMoveItem?: (itemId: string, toColumnId: string) => void;
  emptyColumnText?: string;
}

export function Kanban<T>({
  columns,
  itemKey,
  renderCard,
  onMoveItem,
  emptyColumnText = 'No items',
}: KanbanProps<T>) {
  return (
    <div className="flex gap-4 overflow-x-auto pb-2">
      {columns.map((col) => (
        <div
          key={col.id}
          onDragOver={
            onMoveItem
              ? (e) => {
                  e.preventDefault();
                }
              : undefined
          }
          onDrop={
            onMoveItem
              ? (e) => {
                  e.preventDefault();
                  const draggedId = e.dataTransfer.getData('text/plain');
                  if (draggedId) onMoveItem(draggedId, col.id);
                }
              : undefined
          }
          className="w-72 shrink-0 flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50"
        >
          <div className="flex items-center justify-between px-3.5 py-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
              {col.title}
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {col.items.length}
            </span>
          </div>

          <div className="p-2.5 space-y-2.5 flex-1 min-h-[120px]">
            {col.items.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                {emptyColumnText}
              </p>
            ) : (
              col.items.map((item) => {
                const id = itemKey(item);
                return (
                  <div
                    key={id}
                    draggable={Boolean(onMoveItem)}
                    onDragStart={
                      onMoveItem
                        ? (e) => {
                            e.dataTransfer.setData('text/plain', id);
                          }
                        : undefined
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 transition-colors hover:border-slate-300 dark:hover:border-slate-700"
                  >
                    {renderCard(item, col.id)}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
