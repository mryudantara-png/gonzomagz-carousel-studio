'use client';

import React from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, CircleDashed, Plus } from 'lucide-react';
import { CONTENT_PILLARS } from '@/lib/constants';
import { formatWeekRangeId, type WeekDay } from '@/lib/dateUtils';
import type { ContentItem, ContentPillar } from '@/types/content';

interface SlotTrackerProps {
  weekDays: WeekDay[];
  items: ContentItem[];
  isCurrentWeek: boolean;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onResetWeek: () => void;
  onSelectEmptyDay: (isoDate: string) => void;
  onSelectItem: (item: ContentItem) => void;
}

export function SlotTracker({
  weekDays,
  items,
  isCurrentWeek,
  onPrevWeek,
  onNextWeek,
  onResetWeek,
  onSelectEmptyDay,
  onSelectItem,
}: SlotTrackerProps) {
  const itemsByDate = new Map<string, ContentItem[]>();
  for (const item of items) {
    const list = itemsByDate.get(item.targetDate);
    if (list) {
      list.push(item);
    } else {
      itemsByDate.set(item.targetDate, [item]);
    }
  }

  const filledCount = weekDays.filter((day) => {
    const dayItems = itemsByDate.get(day.isoDate);
    return dayItems && dayItems.length > 0;
  }).length;

  const progressPercent = Math.round((filledCount / 7) * 100);
  const weekRangeLabel = formatWeekRangeId(weekDays);

  // Weekly pillar balance (adapted from ig-plan)
  const weekDateSet = new Set(weekDays.map((d) => d.isoDate));
  const weekItems = items.filter((item) => weekDateSet.has(item.targetDate));
  const pillarCounts = new Map<ContentPillar, number>();
  for (const pillar of CONTENT_PILLARS) {
    pillarCounts.set(pillar.id, 0);
  }
  for (const item of weekItems) {
    pillarCounts.set(item.pillar, (pillarCounts.get(item.pillar) ?? 0) + 1);
  }
  const dominantEntry =
    weekItems.length >= 3
      ? Array.from(pillarCounts.entries()).find(
          ([, count]) => count / weekItems.length > 0.6
        )
      : undefined;

  return (
    <section
      aria-label="7-Day Slot Tracker"
      className="rounded-xl border border-[#E5E7EB] bg-white p-4"
    >
      {/* Top summary & week controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-[14px] font-semibold tracking-tight text-[#111827]">
            7-Day Slot Tracker
          </h2>
          <span className="tabular-nums text-[12.5px] text-[#6B7280]">
            {weekRangeLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <span className="tabular-nums text-[12.5px] font-medium text-[#111827]">
              {filledCount}/7 slot terisi
            </span>
            <div
              className="h-1.5 w-20 overflow-hidden rounded-full bg-[#E5E7EB]"
              role="progressbar"
              aria-valuenow={filledCount}
              aria-valuemin={0}
              aria-valuemax={7}
              aria-label="Progres slot konten mingguan"
            >
              <div
                className="h-full rounded-full bg-[#111827] transition-[width] duration-200"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>

          <div className="flex items-center rounded-lg border border-[#E5E7EB] bg-white">
            <button
              type="button"
              onClick={onPrevWeek}
              className="rounded-l-lg p-1.5 text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
              aria-label="Minggu sebelumnya"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onResetWeek}
              disabled={isCurrentWeek}
              className={`border-x border-[#E5E7EB] px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                isCurrentWeek
                  ? 'cursor-default text-[#9CA3AF]'
                  : 'text-[#2563EB] hover:bg-[#EFF6FF]'
              }`}
            >
              Minggu Ini
            </button>
            <button
              type="button"
              onClick={onNextWeek}
              className="rounded-r-lg p-1.5 text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
              aria-label="Minggu berikutnya"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 7-day grid */}
      <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {weekDays.map((day) => {
          const dayItems = itemsByDate.get(day.isoDate) ?? [];
          const isFilled = dayItems.length > 0;
          const primaryItem = dayItems[0];

          return (
            <button
              key={day.isoDate}
              type="button"
              onClick={() => {
                if (primaryItem) {
                  onSelectItem(primaryItem);
                } else {
                  onSelectEmptyDay(day.isoDate);
                }
              }}
              className={`group flex min-h-[84px] flex-col justify-between rounded-lg border p-2.5 text-left transition-colors ${
                isFilled
                  ? 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB] hover:bg-[#F9FAFB]'
                  : 'border-dashed border-[#D1D5DB] bg-[#F9FAFB] hover:border-[#9CA3AF] hover:bg-[#F3F4F6]/60'
              } ${day.isToday ? 'ring-1 ring-[#2563EB]/40' : ''}`}
            >
              {/* Day header */}
              <div className="flex w-full items-start justify-between gap-1">
                <div>
                  <span className="block text-[11.5px] font-medium text-[#4B5563]">
                    {day.dayName}
                  </span>
                  <span className="tabular-nums text-[12px] font-semibold text-[#111827]">
                    {day.dayNumber} {day.monthShort}
                  </span>
                </div>
                {day.isToday ? (
                  <span className="rounded bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] font-medium text-[#2563EB]">
                    Hari ini
                  </span>
                ) : isFilled ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                ) : (
                  <CircleDashed className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
                )}
              </div>

              {/* Slot status */}
              {isFilled && primaryItem ? (
                <div className="mt-2 w-full">
                  <p className="line-clamp-1 text-[11.5px] font-medium text-[#111827]">
                    {primaryItem.title}
                  </p>
                  <div className="mt-0.5 flex items-center justify-between">
                    <span className="text-[10.5px] font-medium text-[#059669]">
                      Terisi
                    </span>
                    {dayItems.length > 1 && (
                      <span className="tabular-nums text-[10.5px] text-[#6B7280]">
                        +{dayItems.length - 1} lagi
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-2 flex w-full items-center justify-between text-[#9CA3AF] group-hover:text-[#4B5563]">
                  <span className="text-[11px]">Slot kosong</span>
                  <Plus className="h-3 w-3 opacity-70 group-hover:opacity-100" />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Subtle weekly pillar balance bar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F3F4F6] pt-2.5 text-[11.5px]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#6B7280]">
          <span className="font-medium text-[#4B5563]">
            Keseimbangan Pilar:
          </span>
          {CONTENT_PILLARS.map((pillar) => {
            const count = pillarCounts.get(pillar.id) ?? 0;
            return (
              <span
                key={pillar.id}
                className="tabular-nums inline-flex items-center gap-1.5"
              >
                <span className={`h-1.5 w-1.5 rounded-full ${pillar.dotClass}`} />
                <span>{pillar.label}</span>
                <span className="font-semibold text-[#111827]">{count}</span>
              </span>
            );
          })}
        </div>

        {dominantEntry ? (
          <span className="text-[11px] text-[#B45309]">
            Pilar {dominantEntry[0]} mendominasi ({dominantEntry[1]}/{weekItems.length}) — pertimbangkan selingi pilar lain.
          </span>
        ) : weekItems.length > 0 ? (
          <span className="tabular-nums text-[11px] text-[#9CA3AF]">
            {weekItems.length} konten terjadwal minggu ini
          </span>
        ) : null}
      </div>
    </section>
  );
}
