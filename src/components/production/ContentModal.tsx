'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, FileText, Trash2, X } from 'lucide-react';
import {
  CHECKLIST_ITEMS,
  CONTENT_PILLARS,
  DEFAULT_CHECKLIST,
  KANBAN_COLUMNS,
} from '@/lib/constants';
import { toLocalISODate } from '@/lib/dateUtils';
import type {
  ChecklistKey,
  ContentItem,
  ContentItemInput,
  ContentPillar,
  ContentStatus,
  PublishChecklist,
} from '@/types/content';

interface ContentModalProps {
  isOpen: boolean;
  editingItem: ContentItem | null;
  defaultStatus?: ContentStatus;
  defaultDate?: string;
  onClose: () => void;
  onSave: (input: ContentItemInput, existingId?: string) => void;
  onDelete: (id: string) => void;
}

export function ContentModal({
  isOpen,
  editingItem,
  defaultStatus = 'ide',
  defaultDate,
  onClose,
  onSave,
  onDelete,
}: ContentModalProps) {
  const [title, setTitle] = useState('');
  const [pillar, setPillar] = useState<ContentPillar>('Hot Take');
  const [status, setStatus] = useState<ContentStatus>('ide');
  const [targetDate, setTargetDate] = useState(toLocalISODate(new Date()));
  const [notes, setNotes] = useState('');
  const [checklist, setChecklist] = useState<PublishChecklist>({ ...DEFAULT_CHECKLIST });
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    if (editingItem) {
      setTitle(editingItem.title);
      setPillar(editingItem.pillar);
      setStatus(editingItem.status);
      setTargetDate(editingItem.targetDate);
      setNotes(editingItem.notes ?? '');
      setChecklist({ ...editingItem.checklist });
    } else {
      setTitle('');
      setPillar('Hot Take');
      setStatus(defaultStatus);
      setTargetDate(defaultDate ?? toLocalISODate(new Date()));
      setNotes('');
      setChecklist({ ...DEFAULT_CHECKLIST });
    }
    setConfirmingDelete(false);
    setCopiedScript(false);
    setErrorMessage('');
  }, [isOpen, editingItem, defaultStatus, defaultDate]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleToggleChecklistItem = (key: ChecklistKey) => {
    setChecklist((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleCopySavedScript = async () => {
    if (
      !editingItem?.slides?.length &&
      !editingItem?.reelBeats?.length &&
      !editingItem?.storyFrames?.length &&
      !editingItem?.caption
    ) {
      return;
    }

    let bodyText = '';
    if (editingItem.slides?.length) {
      bodyText = editingItem.slides
        .map((s) => `Slide ${s.slideNumber}\n${s.text}`)
        .join('\n\n');
    } else if (editingItem.reelBeats?.length) {
      bodyText = editingItem.reelBeats
        .map((b) => `Beat ${b.beatNumber} [${b.visualCue}]\n${b.spokenText}`)
        .join('\n\n');
    } else if (editingItem.storyFrames?.length) {
      bodyText = editingItem.storyFrames
        .map(
          (f) =>
            `Frame ${f.frameNumber} [${f.visual}] (${f.sticker})\n${f.text}`
        )
        .join('\n\n');
    }

    const tagsText =
      editingItem.suggestedTags && editingItem.suggestedTags.length > 0
        ? `\n\n${editingItem.suggestedTags.join(' ')}`
        : '';
    const captionText = editingItem.caption
      ? `\n\n---\nCaption:\n${editingItem.caption}${tagsText}`
      : '';
    try {
      await navigator.clipboard.writeText(`${bodyText}${captionText}`.trim());
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMessage('Judul atau hook konten wajib diisi.');
      return;
    }

    onSave(
      {
        title: trimmedTitle,
        pillar,
        status,
        targetDate: targetDate || toLocalISODate(new Date()),
        notes: notes.trim() || undefined,
        checklist,
        format: editingItem?.format,
        slides: editingItem?.slides,
        reelBeats: editingItem?.reelBeats,
        storyFrames: editingItem?.storyFrames,
        caption: editingItem?.caption,
        suggestedTags: editingItem?.suggestedTags,
        scriptVersion: editingItem?.scriptVersion,
      },
      editingItem?.id
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="content-modal-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#111827]/30"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Panel */}
      <div className="studio-scrollbar relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#E5E7EB] bg-white">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5">
          <div>
            <h2
              id="content-modal-title"
              className="text-[15px] font-semibold tracking-tight text-[#111827]"
            >
              {editingItem ? 'Edit Kartu Konten' : 'Konten Baru'}
            </h2>
            <p className="text-[12px] text-[#6B7280]">
              {editingItem
                ? 'Perbarui detail, pindahkan kolom, atau kelola checklist distribusi.'
                : 'Tambahkan ide atau jadwal konten baru ke papan produksi.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
            aria-label="Tutup modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4">
          {/* Judul / Hook */}
          <div>
            <label
              htmlFor="content-title"
              className="block text-[12.5px] font-medium text-[#111827]"
            >
              Judul / Hook
            </label>
            <textarea
              id="content-title"
              rows={2}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errorMessage) setErrorMessage('');
              }}
              placeholder="Contoh: Sepatu IShowSpeed Mirip Sandal Bayi, Kenapa Berujung Tuduhan Illuminati?"
              className="mt-1.5 w-full resize-none rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              autoFocus
            />
            {errorMessage && (
              <p className="mt-1 text-[12px] text-[#DC2626]">{errorMessage}</p>
            )}
          </div>

          {/* Pilar Konten */}
          <div>
            <span className="block text-[12.5px] font-medium text-[#111827]">
              Pilar Konten
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {CONTENT_PILLARS.map((item) => {
                const selected = pillar === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPillar(item.id)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-[12.5px] font-medium transition-colors ${
                      selected
                        ? 'border-[#111827] bg-[#F9FAFB] text-[#111827]'
                        : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${item.dotClass}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Status & Tanggal Target */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="content-status"
                className="block text-[12.5px] font-medium text-[#111827]"
              >
                Kolom Status
              </label>
              <select
                id="content-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ContentStatus)}
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] text-[#111827] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              >
                {KANBAN_COLUMNS.map((col) => (
                  <option key={col.id} value={col.id}>
                    {col.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="content-date"
                className="block text-[12.5px] font-medium text-[#111827]"
              >
                Tanggal Target
              </label>
              <input
                id="content-date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="tabular-nums mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] text-[#111827] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>
          </div>

          {/* 4 Checklist Cepat */}
          <div>
            <span className="block text-[12.5px] font-medium text-[#111827]">
              Checklist Distribusi
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {CHECKLIST_ITEMS.map((entry) => {
                const checked = checklist[entry.key];
                return (
                  <button
                    key={entry.key}
                    type="button"
                    onClick={() => handleToggleChecklistItem(entry.key)}
                    aria-pressed={checked}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-[12.5px] transition-colors ${
                      checked
                        ? 'border-[#111827] bg-[#F9FAFB] font-medium text-[#111827]'
                        : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]'
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        checked
                          ? 'border-[#111827] bg-[#111827] text-white'
                          : 'border-[#D1D5DB] bg-white'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" strokeWidth={2.5} />}
                    </span>
                    <span className="truncate">{entry.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Catatan Singkat */}
          <div>
            <label
              htmlFor="content-notes"
              className="block text-[12.5px] font-medium text-[#111827]"
            >
              Catatan Editorial <span className="font-normal text-[#9CA3AF]">(Opsional)</span>
            </label>
            <textarea
              id="content-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Angle, referensi visual, atau akun brand yang perlu di-tag..."
              className="mt-1.5 w-full resize-none rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
            />
          </div>

          {/* Naskah Tersimpan (dari Script Studio: Carousel / Reels / Story) */}
          {editingItem &&
            ((editingItem.slides && editingItem.slides.length > 0) ||
              (editingItem.reelBeats && editingItem.reelBeats.length > 0) ||
              (editingItem.storyFrames && editingItem.storyFrames.length > 0) ||
              editingItem.caption) && (
            <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-[#4B5563]" />
                  <span className="text-[12px] font-semibold text-[#111827]">
                    Naskah Tersimpan
                  </span>
                  {editingItem.slides && editingItem.slides.length > 0 && (
                    <span className="tabular-nums text-[11px] text-[#6B7280]">
                      ({editingItem.slides.length} slide)
                    </span>
                  )}
                  {editingItem.reelBeats && editingItem.reelBeats.length > 0 && (
                    <span className="tabular-nums text-[11px] text-[#6B7280]">
                      (Reels · {editingItem.reelBeats.length} beat)
                    </span>
                  )}
                  {editingItem.storyFrames && editingItem.storyFrames.length > 0 && (
                    <span className="tabular-nums text-[11px] text-[#6B7280]">
                      (Story · {editingItem.storyFrames.length} frame)
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleCopySavedScript}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2 py-1 text-[11px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
                >
                  {copiedScript ? (
                    <>
                      <Check className="h-3 w-3 text-[#059669]" />
                      Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Salin Naskah
                    </>
                  )}
                </button>
              </div>

              <div className="studio-scrollbar mt-2.5 max-h-48 space-y-2 overflow-y-auto pr-1">
                {editingItem.slides?.map((slide) => (
                  <div
                    key={slide.slideNumber}
                    className="rounded-md border border-[#E5E7EB] bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                      <span className="tabular-nums font-medium text-[#111827]">
                        Slide {slide.slideNumber}
                      </span>
                      <span className="tabular-nums">
                        {slide.text.trim() ? slide.text.trim().split(/\s+/).length : 0} kata
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-line text-[12px] leading-relaxed text-[#374151]">
                      {slide.text}
                    </p>
                  </div>
                ))}

                {editingItem.reelBeats?.map((beat) => (
                  <div
                    key={beat.beatNumber}
                    className="rounded-md border border-[#E5E7EB] bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                      <span className="tabular-nums font-medium text-[#111827]">
                        Beat {beat.beatNumber}
                      </span>
                      <span className="truncate text-[10.5px]">
                        {beat.visualCue}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-line text-[12px] leading-relaxed text-[#374151]">
                      {beat.spokenText}
                    </p>
                  </div>
                ))}

                {editingItem.storyFrames?.map((frame) => (
                  <div
                    key={frame.frameNumber}
                    className="rounded-md border border-[#E5E7EB] bg-white p-2.5"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#6B7280]">
                      <span className="tabular-nums font-medium text-[#111827]">
                        Frame {frame.frameNumber}
                      </span>
                      <span className="text-[10.5px]">
                        {frame.sticker} · {frame.visual}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-line text-[12px] leading-relaxed text-[#374151]">
                      {frame.text}
                    </p>
                  </div>
                ))}

                {editingItem.caption && (
                  <div className="rounded-md border border-[#E5E7EB] bg-white p-2.5">
                    <span className="block text-[11px] font-medium text-[#111827]">
                      Caption Instagram
                    </span>
                    <p className="mt-1 whitespace-pre-line text-[12px] leading-relaxed text-[#374151]">
                      {editingItem.caption}
                    </p>
                    {editingItem.suggestedTags && editingItem.suggestedTags.length > 0 && (
                      <p className="mt-1.5 text-[11px] text-[#6B7280]">
                        {editingItem.suggestedTags.join(' ')}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Footer actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E7EB] pt-4">
            {editingItem ? (
              confirmingDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onDelete(editingItem.id)}
                    className="rounded-lg bg-[#DC2626] px-3 py-1.5 text-[12.5px] font-medium text-white transition-colors hover:bg-[#B91C1C]"
                  >
                    Konfirmasi Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12.5px] font-medium text-[#4B5563] hover:bg-[#F3F4F6]"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium text-[#DC2626] transition-colors hover:bg-[#FEF2F2]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
              )
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-[13px] font-medium text-[#374151] transition-colors hover:bg-[#F3F4F6]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#111827] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#1F2937]"
              >
                {editingItem ? 'Simpan Perubahan' : 'Buat Konten'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
