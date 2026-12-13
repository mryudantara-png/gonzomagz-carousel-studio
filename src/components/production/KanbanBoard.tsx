'use client';

import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { KANBAN_COLUMNS } from '@/lib/constants';
import type { ChecklistKey, ContentItem, ContentStatus } from '@/types/content';
import { KanbanCard } from './KanbanCard';

interface KanbanBoardProps {
  items: ContentItem[];
  onSelectItem: (item: ContentItem) => void;
  onAddInColumn: (status: ContentStatus) => void;
  onMoveItem: (itemId: string, targetStatus: ContentStatus) => void;
  onToggleChecklist: (itemId: string, key: ChecklistKey) => void;
}

export function KanbanBoard({
  items,
  onSelectItem,
  onAddInColumn,
  onMoveItem,
  onToggleChecklist,
}: KanbanBoardProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<ContentStatus | null>(null);

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, id: string) => {
    setDraggingId(id);
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOverColumn(null);
  };

  const handleDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    columnId: ContentStatus
  ) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverColumn !== columnId) {
      setDragOverColumn(columnId);
    }
  };

  const handleDrop = (
    e: React.DragEvent<HTMLDivElement>,
    targetStatus: ContentStatus
  ) => {
    e.preventDefault();
    const transferredId = e.dataTransfer.getData('text/plain') || draggingId;
    setDraggingId(null);
    setDragOverColumn(null);

    if (transferredId) {
      onMoveItem(transferredId, targetStatus);
    }
  };

  return (
    <section aria-label="Papan Produksi Kanban" className="studio-scrollbar overflow-x-auto pb-2">
      <div className="grid min-w-[1120px] grid-cols-5 gap-3 xl:min-w-0">
        {KANBAN_COLUMNS.map((column) => {
          const columnItems = items.filter((item) => item.status === column.id);
          const isDropTarget = dragOverColumn === column.id;

          return (
            <div
              key={column.id}
              onDragOver={(e) => handleDragOver(e, column.id)}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDragOverColumn((prev) => (prev === column.id ? null : prev));
                }
              }}
              onDrop={(e) => handleDrop(e, column.id)}
              className={`flex min-h-[460px] flex-col rounded-xl border p-2.5 transition-colors ${
                isDropTarget
                  ? 'border-[#2563EB] bg-[#EFF6FF]/40'
                  : 'border-[#E5E7EB] bg-[#F3F4F6]/65'
              }`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between px-1 py-1">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="truncate text-[13px] font-semibold text-[#111827]">
                    {column.label}
                  </h3>
                  <span className="tabular-nums inline-flex h-5 min-w-[20px] items-center justify-center rounded-md border border-[#E5E7EB] bg-white px-1.5 text-[11px] font-medium text-[#4B5563]">
                    {columnItems.length}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onAddInColumn(column.id)}
                  className="rounded-md p-1 text-[#6B7280] transition-colors hover:bg-white hover:text-[#111827]"
                  aria-label={`Tambah konten di kolom ${column.label}`}
                  title={`Tambah ke ${column.label}`}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Cards stack */}
              <div className="mt-2 flex flex-1 flex-col gap-2">
                {columnItems.length > 0 ? (
                  columnItems.map((item) => (
                    <KanbanCard
                      key={item.id}
                      item={item}
                      isDragging={draggingId === item.id}
                      onDragStart={handleDragStart}
                      onDragEnd={handleDragEnd}
                      onSelect={onSelectItem}
                      onToggleChecklist={onToggleChecklist}
                    />
                  ))
                ) : (
                  <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-[#E5E7EB] px-3 py-8 text-center">
                    <p className="text-[12px] text-[#9CA3AF]">
                      Belum ada konten
                    </p>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
