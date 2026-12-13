'use client';

import React, { useEffect, useState } from 'react';
import { Plus, RotateCcw, Rss, Trash2, X, Youtube } from 'lucide-react';
import {
  buildYouTubeFeedUrl,
  DEFAULT_RADAR_SOURCES,
} from '@/lib/radar/defaultSources';
import type { RadarSource, RadarSourceType } from '@/types/radar';

interface ManageSourcesModalProps {
  isOpen: boolean;
  sources: RadarSource[];
  onClose: () => void;
  onUpdateSources: (nextSources: RadarSource[]) => void;
}

function extractYouTubeChannelId(input: string): string {
  const trimmed = input.trim();
  const urlMatch = /youtube\.com\/channel\/(UC[a-zA-Z0-9_-]+)/i.exec(trimmed);
  if (urlMatch?.[1]) return urlMatch[1];
  const feedMatch = /channel_id=(UC[a-zA-Z0-9_-]+)/i.exec(trimmed);
  if (feedMatch?.[1]) return feedMatch[1];
  return trimmed;
}

export function ManageSourcesModal({
  isOpen,
  sources,
  onClose,
  onUpdateSources,
}: ManageSourcesModalProps) {
  const [sourceType, setSourceType] = useState<RadarSourceType>('rss');
  const [name, setName] = useState('');
  const [rawInput, setRawInput] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage('');
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAddSource = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedInput = rawInput.trim();

    if (!trimmedName) {
      setErrorMessage('Nama sumber wajib diisi.');
      return;
    }

    if (!trimmedInput) {
      setErrorMessage(
        sourceType === 'rss'
          ? 'URL RSS wajib diisi.'
          : 'ID Channel YouTube wajib diisi.'
      );
      return;
    }

    let finalUrl = trimmedInput;
    let channelId: string | undefined;

    if (sourceType === 'youtube') {
      channelId = extractYouTubeChannelId(trimmedInput);
      if (!/^UC[a-zA-Z0-9_-]{10,}$/.test(channelId)) {
        setErrorMessage(
          'Masukkan ID Channel YouTube yang valid (dimulai dengan "UC...", misal UCmd52DyhaO4E1Cvy4RrHuew).'
        );
        return;
      }
      finalUrl = buildYouTubeFeedUrl(channelId);
    } else {
      try {
        const parsed = new URL(trimmedInput);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          throw new Error('Protocol invalid');
        }
        finalUrl = parsed.toString();
      } catch {
        setErrorMessage('URL RSS harus diawali dengan http:// atau https://');
        return;
      }
    }

    if (sources.some((s) => s.url === finalUrl)) {
      setErrorMessage('Sumber dengan URL tersebut sudah ada di daftar.');
      return;
    }

    const newSource: RadarSource = {
      id: `src-${Date.now()}`,
      name: trimmedName,
      type: sourceType,
      url: finalUrl,
      channelId,
      enabled: true,
    };

    onUpdateSources([newSource, ...sources]);
    setName('');
    setRawInput('');
    setErrorMessage('');
  };

  const handleToggleEnabled = (id: string) => {
    onUpdateSources(
      sources.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s))
    );
  };

  const handleDeleteSource = (id: string) => {
    onUpdateSources(sources.filter((s) => s.id !== id));
  };

  const handleResetDefaults = () => {
    onUpdateSources(DEFAULT_RADAR_SOURCES);
    setErrorMessage('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-sources-title"
    >
      <div
        className="fixed inset-0 bg-[#111827]/30"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="studio-scrollbar relative z-10 max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-[#E5E7EB] bg-white">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5">
          <div>
            <h2
              id="manage-sources-title"
              className="text-[15px] font-semibold tracking-tight text-[#111827]"
            >
              Kelola Sumber RSS
            </h2>
            <p className="text-[12px] text-[#6B7280]">
              Tambah URL RSS berita atau ID Channel YouTube untuk dipantau Trend Radar.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
            aria-label="Tutup modal sumber RSS"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {/* Add source form */}
          <form
            onSubmit={handleAddSource}
            className="space-y-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3.5"
          >
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#E5E7EB]/70 p-1">
              <button
                type="button"
                onClick={() => {
                  setSourceType('rss');
                  setErrorMessage('');
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-[12px] font-medium transition-colors ${
                  sourceType === 'rss'
                    ? 'bg-white text-[#111827]'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <Rss className="h-3.5 w-3.5" />
                URL RSS
              </button>
              <button
                type="button"
                onClick={() => {
                  setSourceType('youtube');
                  setErrorMessage('');
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-[12px] font-medium transition-colors ${
                  sourceType === 'youtube'
                    ? 'bg-white text-[#111827]'
                    : 'text-[#6B7280] hover:text-[#111827]'
                }`}
              >
                <Youtube className="h-3.5 w-3.5" />
                ID Channel YouTube
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="source-name"
                  className="block text-[11.5px] font-medium text-[#374151]"
                >
                  Nama Sumber
                </label>
                <input
                  id="source-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    sourceType === 'rss'
                      ? 'Misal: Sneaker Freaker'
                      : 'Misal: Highsnobiety'
                  }
                  className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="source-value"
                  className="block text-[11.5px] font-medium text-[#374151]"
                >
                  {sourceType === 'rss' ? 'URL Feed RSS' : 'ID Channel (UC...)'}
                </label>
                <input
                  id="source-value"
                  type="text"
                  value={rawInput}
                  onChange={(e) => setRawInput(e.target.value)}
                  placeholder={
                    sourceType === 'rss'
                      ? 'https://.../rss.xml'
                      : 'UCNe161YMUykW264kFe5PWxA'
                  }
                  className="mt-1 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#2563EB] focus:outline-none"
                />
              </div>
            </div>

            {errorMessage && (
              <p className="text-[12px] text-[#DC2626]">{errorMessage}</p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-1.5 text-[12.5px] font-medium text-white transition-colors hover:bg-[#1F2937]"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Sumber
              </button>
            </div>
          </form>

          {/* Existing sources list */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="tabular-nums text-[12px] font-medium text-[#374151]">
                Daftar Sumber ({sources.filter((s) => s.enabled).length}/{sources.length} aktif)
              </span>
              <button
                type="button"
                onClick={handleResetDefaults}
                className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#2563EB] hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Default
              </button>
            </div>

            {sources.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#D1D5DB] px-4 py-6 text-center text-[12.5px] text-[#6B7280]">
                Belum ada sumber RSS. Tambahkan di atas atau tekan Reset Default.
              </div>
            ) : (
              <div className="divide-y divide-[#E5E7EB] rounded-lg border border-[#E5E7EB]">
                {sources.map((source) => (
                  <div
                    key={source.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <input
                        type="checkbox"
                        checked={source.enabled}
                        onChange={() => handleToggleEnabled(source.id)}
                        aria-label={`Aktifkan ${source.name}`}
                        className="h-4 w-4 rounded border-[#D1D5DB] accent-[#111827]"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`truncate text-[13px] font-medium ${
                              source.enabled ? 'text-[#111827]' : 'text-[#9CA3AF]'
                            }`}
                          >
                            {source.name}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-[#F9FAFB] px-1.5 py-0.5 text-[10px] font-medium text-[#6B7280]">
                            {source.type === 'youtube' ? 'YouTube' : 'RSS'}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-[#6B7280]">
                          {source.url}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteSource(source.id)}
                      aria-label={`Hapus ${source.name}`}
                      className="rounded-md p-1.5 text-[#9CA3AF] transition-colors hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
