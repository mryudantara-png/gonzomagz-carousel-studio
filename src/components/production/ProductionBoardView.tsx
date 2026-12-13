'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { CONTENT_PILLARS } from '@/lib/constants';
import { addDays, getMondayOfWeek, getWeekDays, toLocalISODate } from '@/lib/dateUtils';
import { localStorageContentRepository } from '@/lib/storage/contentRepository';
import type {
  ChecklistKey,
  ContentItem,
  ContentItemInput,
  ContentPillar,
  ContentStatus,
} from '@/types/content';
import { ContentModal } from './ContentModal';
import { KanbanBoard } from './KanbanBoard';
import { SlotTracker } from './SlotTracker';

type PillarFilter = 'Semua' | ContentPillar;

export function ProductionBoardView() {
  const [items, setItems] = useState<ContentItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [pillarFilter, setPillarFilter] = useState<PillarFilter>('Semua');
  const [weekOffset, setWeekOffset] = useState(0);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ContentItem | null>(null);
  const [defaultStatus, setDefaultStatus] = useState<ContentStatus>('ide');
  const [defaultDate, setDefaultDate] = useState<string | undefined>(undefined);

  useEffect(() => {
    let active = true;
    localStorageContentRepository.getAll().then((loaded) => {
      if (active) {
        setItems(loaded);
        setHydrated(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const weekReferenceDate = useMemo(() => {
    const monday = getMondayOfWeek(new Date());
    return addDays(monday, weekOffset * 7);
  }, [weekOffset]);

  const weekDays = useMemo(
    () => getWeekDays(weekReferenceDate),
    [weekReferenceDate]
  );

  const filteredItems = useMemo(() => {
    if (pillarFilter === 'Semua') return items;
    return items.filter((item) => item.pillar === pillarFilter);
  }, [items, pillarFilter]);

  const openCreateModal = useCallback(
    (status: ContentStatus = 'ide', targetDate?: string) => {
      setEditingItem(null);
      setDefaultStatus(status);
      setDefaultDate(targetDate ?? toLocalISODate(new Date()));
      setModalOpen(true);
    },
    []
  );

  const openEditModal = useCallback((item: ContentItem) => {
    setEditingItem(item);
    setDefaultStatus(item.status);
    setDefaultDate(item.targetDate);
    setModalOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setEditingItem(null);
  }, []);

  const handleSaveItem = async (input: ContentItemInput, existingId?: string) => {
    if (existingId) {
      const updated = await localStorageContentRepository.update(existingId, input);
      if (updated) {
        setItems((prev) =>
          prev.map((item) => (item.id === existingId ? updated : item))
        );
      }
    } else {
      const created = await localStorageContentRepository.create(input);
      setItems((prev) => [created, ...prev]);
    }
    closeModal();
  };

  const handleDeleteItem = async (id: string) => {
    await localStorageContentRepository.remove(id);
    setItems((prev) => prev.filter((item) => item.id !== id));
    closeModal();
  };

  const handleMoveItem = async (itemId: string, targetStatus: ContentStatus) => {
    const current = items.find((item) => item.id === itemId);
    if (!current || current.status === targetStatus) return;

    const optimisticTime = new Date().toISOString();
    setItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, status: targetStatus, updatedAt: optimisticTime }
          : item
      )
    );

    await localStorageContentRepository.update(itemId, { status: targetStatus });
  };

  const handleToggleChecklist = async (itemId: string, key: ChecklistKey) => {
    const current = items.find((item) => item.id === itemId);
    if (!current) return;

    const nextChecklist = {
      ...current.checklist,
      [key]: !current.checklist[key],
    };
    const optimisticTime = new Date().toISOString();

    setItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, checklist: nextChecklist, updatedAt: optimisticTime }
          : item
      )
    );

    await localStorageContentRepository.update(itemId, {
      checklist: nextChecklist,
    });
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[#111827]">
            Production Board
          </h1>
          <p className="mt-0.5 text-[13px] text-[#6B7280]">
            Pantau slot harian Senin–Minggu dan kelola progres konten dari ide hingga tayang.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openCreateModal('ide')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#1F2937]"
          >
            <Plus className="h-4 w-4" />
            Konten Baru
          </button>
        </div>
      </div>

      {!hydrated ? (
        <div className="space-y-4">
          <div className="h-36 animate-pulse rounded-xl border border-[#E5E7EB] bg-white" />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-[420px] animate-pulse rounded-xl border border-[#E5E7EB] bg-white/70"
              />
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* 7-Day Slot Tracker */}
          <SlotTracker
            weekDays={weekDays}
            items={items}
            isCurrentWeek={weekOffset === 0}
            onPrevWeek={() => setWeekOffset((prev) => prev - 1)}
            onNextWeek={() => setWeekOffset((prev) => prev + 1)}
            onResetWeek={() => setWeekOffset(0)}
            onSelectEmptyDay={(isoDate) => openCreateModal('ide', isoDate)}
            onSelectItem={openEditModal}
          />

          {/* Pillar Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter Pilar Konten">
              <button
                type="button"
                onClick={() => setPillarFilter('Semua')}
                className={`rounded-lg border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                  pillarFilter === 'Semua'
                    ? 'border-[#111827] bg-[#111827] text-white'
                    : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]'
                }`}
              >
                Semua Pilar
              </button>
              {CONTENT_PILLARS.map((pillar) => {
                const active = pillarFilter === pillar.id;
                return (
                  <button
                    key={pillar.id}
                    type="button"
                    onClick={() => setPillarFilter(pillar.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                      active
                        ? 'border-[#111827] bg-[#111827] text-white'
                        : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        active ? 'bg-white' : pillar.dotClass
                      }`}
                    />
                    {pillar.label}
                  </button>
                );
              })}
            </div>

            <span className="tabular-nums text-[12px] text-[#6B7280]">
              Menampilkan {filteredItems.length} dari {items.length} konten
            </span>
          </div>

          {/* 5-Column Kanban Board */}
          <KanbanBoard
            items={filteredItems}
            onSelectItem={openEditModal}
            onAddInColumn={(colStatus) => openCreateModal(colStatus)}
            onMoveItem={handleMoveItem}
            onToggleChecklist={handleToggleChecklist}
          />
        </>
      )}

      {/* Create / Edit Modal */}
      <ContentModal
        isOpen={modalOpen}
        editingItem={editingItem}
        defaultStatus={defaultStatus}
        defaultDate={defaultDate}
        onClose={closeModal}
        onSave={handleSaveItem}
        onDelete={handleDeleteItem}
      />
    </div>
  );
}
