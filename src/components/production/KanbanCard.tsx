'use client';

import React from 'react';
import { Calendar, Check, FileText, Film, Smartphone } from 'lucide-react';
import { CHECKLIST_ITEMS, PILLAR_STYLE_MAP } from '@/lib/constants';
import { formatShortDateId } from '@/lib/dateUtils';
import type { ChecklistKey, ContentItem } from '@/types/content';

interface KanbanCardProps {
  item: ContentItem;
  isDragging: boolean;
  onDragStart: (e: React.DragEvent<HTMLDivElement>, id: string) => void;
  onDragEnd: () => void;
  onSelect: (item: ContentItem) => void;
  onToggleChecklist: (itemId: string, key: ChecklistKey) => void;
}

export function KanbanCard({
  item,
  isDragging,
  onDragStart,
  onDragEnd,
  onSelect,
  onToggleChecklist,
}: KanbanCardProps) {
  const pillarStyle = PILLAR_STYLE_MAP[item.pillar];
  const completedCount = CHECKLIST_ITEMS.filter(
    (entry) => item.checklist[entry.key]
  ).length;

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, item.id)}
      onDragEnd={onDragEnd}
      onClick={() => onSelect(item)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(item);
        }
      }}
      role="button"
      tabIndex={0}
      aria-label={`Edit konten: ${item.title}`}
      className={`group cursor-pointer rounded-lg border bg-white p-3 transition-colors select-none focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 ${
        isDragging
          ? 'border-[#2563EB] opacity-50'
          : 'border-[#E5E7EB] hover:border-[#D1D5DB]'
      }`}
    >
      {/* Top row: Pillar badge + Target date */}
      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${pillarStyle.badgeClass}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${pillarStyle.dotClass}`} />
          {item.pillar}
        </span>

        <span className="tabular-nums inline-flex items-center gap-1 text-[11px] text-[#6B7280]">
          <Calendar className="h-3 w-3 text-[#9CA3AF]" />
          {formatShortDateId(item.targetDate)}
        </span>
      </div>

      {/* Title / Hook */}
      <h3 className="mt-2.5 text-[13px] font-medium leading-snug text-[#111827] group-hover:text-[#000000]">
        {item.title}
      </h3>

      {/* Attached script / format metadata pill */}
      {((item.slides && item.slides.length > 0) ||
        (item.reelBeats && item.reelBeats.length > 0) ||
        (item.storyFrames && item.storyFrames.length > 0)) && (
        <div className="mt-2 flex items-center gap-1.5">
          {item.reelBeats && item.reelBeats.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-1.5 py-0.5 text-[10.5px] font-medium text-[#4B5563]">
              <Film className="h-3 w-3 text-[#6B7280]" />
              <span className="tabular-nums">
                Reels · {item.reelBeats.length} beat
              </span>
            </span>
          ) : item.storyFrames && item.storyFrames.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-1.5 py-0.5 text-[10.5px] font-medium text-[#4B5563]">
              <Smartphone className="h-3 w-3 text-[#6B7280]" />
              <span className="tabular-nums">
                Story · {item.storyFrames.length} frame
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-1.5 py-0.5 text-[10.5px] font-medium text-[#4B5563]">
              <FileText className="h-3 w-3 text-[#6B7280]" />
              <span className="tabular-nums">{item.slides?.length} slide</span>
              {item.scriptVersion && (
                <span className="text-[#9CA3AF]">
                  · {item.scriptVersion === 'pendek' ? 'Pendek' : 'Panjang'}
                </span>
              )}
            </span>
          )}
        </div>
      )}

      {/* 4 quick checklist */}
      <div className="mt-3 border-t border-[#F3F4F6] pt-2.5">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[10.5px] font-medium text-[#9CA3AF]">
            Distribusi
          </span>
          <span className="tabular-nums text-[10.5px] font-medium text-[#6B7280]">
            {completedCount}/4
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1">
          {CHECKLIST_ITEMS.map((entry) => {
            const checked = item.checklist[entry.key];
            return (
              <button
                key={entry.key}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleChecklist(item.id, entry.key);
                }}
                aria-pressed={checked}
                className={`flex items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[11px] transition-colors ${
                  checked
                    ? 'bg-[#F3F4F6] text-[#111827]'
                    : 'text-[#6B7280] hover:bg-[#F9FAFB] hover:text-[#374151]'
                }`}
              >
                <span
                  className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border transition-colors ${
                    checked
                      ? 'border-[#111827] bg-[#111827] text-white'
                      : 'border-[#D1D5DB] bg-white'
                  }`}
                >
                  {checked && <Check className="h-2.5 w-2.5" strokeWidth={2.5} />}
                </span>
                <span className={`truncate ${checked ? 'line-through text-[#6B7280]' : ''}`}>
                  {entry.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
