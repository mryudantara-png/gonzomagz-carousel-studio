'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Clock,
  Copy,
  FileText,
  Film,
  Layers,
  Loader2,
  Plus,
  Radar,
  Repeat,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DEFAULT_CHECKLIST } from '@/lib/constants';
import { addDays, toLocalISODate } from '@/lib/dateUtils';
import { analyzeReelBeats } from '@/lib/ig/beatTimer';
import { cleanTextFingerprints } from '@/lib/ig/humanizer';
import { SCRIPT_DRAFT_SESSION_KEY } from '@/lib/radar/defaultSources';
import { localStorageContentRepository } from '@/lib/storage/contentRepository';
import type {
  ContentPillar,
  GeneratedReelResponse,
  GeneratedRepurposeResponse,
  GeneratedScriptResponse,
  GeneratedStoryResponse,
  ReelBeatItem,
  RepurposePlanItem,
  ScriptLengthMode,
  ScriptMode,
  ScriptSlide,
  SlideCountOption,
  StoryFrameItem,
} from '@/types/content';
import type { ScriptStudioDraft } from '@/types/radar';
import { EditorialQualityPanel } from './EditorialQualityPanel';

interface ScriptPillarOption {
  label: string;
  boardPillar: ContentPillar;
}

const SCRIPT_PILLAR_OPTIONS: ScriptPillarOption[] = [
  { label: 'Hot Take', boardPillar: 'Hot Take' },
  { label: 'Kuda Troya Brand', boardPillar: 'Kuda Troya' },
  { label: 'Event Radar', boardPillar: 'Event Radar' },
  { label: 'Gonzo Immersion', boardPillar: 'Gonzo Immersion' },
];

const SLIDE_COUNT_OPTIONS: SlideCountOption[] = ['auto', 1, 2, 3, 4, 5, 6, 7];
const REELS_DURATION_OPTIONS = [15, 30, 45, 60];
const STORY_FRAME_OPTIONS = [4, 5, 6];

const MODE_OPTIONS: Array<{
  id: ScriptMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'carousel', label: 'Carousel', icon: Layers },
  { id: 'reels', label: 'Reels', icon: Film },
  { id: 'story', label: 'Story', icon: Smartphone },
  { id: 'repurpose', label: 'Repurpose', icon: Repeat },
];

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function getSlideRoleLabel(index: number, total: number): string {
  if (total === 1) return 'Single Post';
  if (index === 0) return 'Hook';
  if (index === total - 1) return 'Penutup';
  return 'Isi';
}

function mapPillarLabelToBoard(label: string): ContentPillar {
  return (
    SCRIPT_PILLAR_OPTIONS.find((opt) => opt.label === label)?.boardPillar ??
    'Hot Take'
  );
}

export function ScriptStudioView() {
  const [mode, setMode] = useState<ScriptMode>('carousel');
  const [pillarLabel, setPillarLabel] = useState<string>('Hot Take');
  const [lengthMode, setLengthMode] = useState<ScriptLengthMode>('pendek');
  const [slideCount, setSlideCount] = useState<SlideCountOption>('auto');
  const [targetSeconds, setTargetSeconds] = useState<number>(30);
  const [frameCount, setFrameCount] = useState<number>(5);
  const [sourceText, setSourceText] = useState<string>('');

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Carousel result state
  const [slides, setSlides] = useState<ScriptSlide[]>([]);
  const [generatedVersion, setGeneratedVersion] =
    useState<ScriptLengthMode>('pendek');

  // Reels result state
  const [beats, setBeats] = useState<ReelBeatItem[]>([]);

  // Story result state
  const [storyFrames, setStoryFrames] = useState<StoryFrameItem[]>([]);
  const [storyFollowUp, setStoryFollowUp] = useState<string>('');

  // Repurpose result state
  const [repurposeResult, setRepurposeResult] =
    useState<GeneratedRepurposeResponse | null>(null);

  // Shared Caption & Tags (Carousel + Reels)
  const [caption, setCaption] = useState<string>('');
  const [suggestedTags, setSuggestedTags] = useState<string[]>([]);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [radarDraftTitle, setRadarDraftTitle] = useState<string | null>(null);

  useEffect(() => {
    try {
      const rawDraft = window.sessionStorage.getItem(SCRIPT_DRAFT_SESSION_KEY);
      if (!rawDraft) return;
      const draft = JSON.parse(rawDraft) as ScriptStudioDraft;
      window.sessionStorage.removeItem(SCRIPT_DRAFT_SESSION_KEY);

      if (!draft?.title) return;

      const formatLower = (draft.recommendedFormat || '').toLowerCase();
      if (formatLower.includes('reel') || formatLower.includes('video')) {
        setMode('reels');
      } else if (formatLower.includes('story')) {
        setMode('story');
      } else {
        setMode('carousel');
      }

      if (formatLower.includes('kuda troya')) {
        setPillarLabel('Kuda Troya Brand');
      } else if (
        formatLower.includes('event') ||
        draft.pillar === 'Running Culture' ||
        draft.pillar === 'Musik & Konser'
      ) {
        setPillarLabel('Event Radar');
      } else if (formatLower.includes('gonzo') || formatLower.includes('liputan')) {
        setPillarLabel('Gonzo Immersion');
      } else if (draft.pillar === 'Fashion & Footwear') {
        setPillarLabel('Kuda Troya Brand');
      } else {
        setPillarLabel('Hot Take');
      }

      const prefilledSource = [
        `TOPIK TREN: ${draft.title}`,
        `PILAR RADAR: ${draft.pillar}`,
        '',
        `RINGKASAN:\n${draft.summary}`,
        '',
        `SUDUT PANDANG GONZOMAGZ:\n${draft.gonzoAngle}`,
        '',
        draft.sourceUrl
          ? `SUMBER: ${draft.sourceTitle} (${draft.sourceUrl})`
          : `SUMBER: ${draft.sourceTitle}`,
      ].join('\n');

      setSourceText(prefilledSource);
      setRadarDraftTitle(draft.title);
    } catch {
      // Ignore invalid session draft
    }
  }, []);

  const sourceWordCount = useMemo(() => countWords(sourceText), [sourceText]);
  const totalSlideWords = useMemo(
    () => slides.reduce((sum, s) => sum + countWords(s.text), 0),
    [slides]
  );

  const beatReport = useMemo(
    () =>
      analyzeReelBeats(
        beats.map((b) => b.spokenText),
        165,
        targetSeconds
      ),
    [beats, targetSeconds]
  );

  const hasResult =
    (mode === 'carousel' && slides.length > 0) ||
    (mode === 'reels' && beats.length > 0) ||
    (mode === 'story' && storyFrames.length > 0) ||
    (mode === 'repurpose' && repurposeResult !== null);

  const markCopied = (key: string) => {
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      markCopied(key);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedSource = sourceText.trim();
    const minChars = mode === 'repurpose' ? 40 : 10;
    if (trimmedSource.length < minChars) {
      setErrorMessage(
        mode === 'repurpose'
          ? 'Untuk mode Repurpose, tempel artikel, newsletter, atau transkrip minimal 40 karakter.'
          : 'Tempel catatan lapangan, berita, atau transkrip minimal 10 karakter terlebih dahulu.'
      );
      return;
    }

    setErrorMessage(null);
    setSavedNotice(null);
    setIsGenerating(true);

    try {
      const response = await fetch('/api/generate-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          pillar: pillarLabel,
          lengthMode,
          slideCount,
          targetSeconds,
          frameCount,
          sourceText: trimmedSource,
        }),
      });

      const data = await response.json();

      if (!response.ok || data.error) {
        setErrorMessage(
          data.error || 'Gagal menghasilkan naskah dari Gemini API.'
        );
        return;
      }

      if (mode === 'carousel') {
        const res = data as GeneratedScriptResponse;
        setSlides(res.slides ?? []);
        setCaption(res.caption ?? '');
        setSuggestedTags(res.suggestedTags ?? []);
        setGeneratedVersion(lengthMode);
      } else if (mode === 'reels') {
        const res = data as GeneratedReelResponse;
        setBeats(res.beats ?? []);
        setCaption(res.caption ?? '');
        setSuggestedTags(res.suggestedTags ?? []);
      } else if (mode === 'story') {
        const res = data as GeneratedStoryResponse;
        setStoryFrames(res.frames ?? []);
        setStoryFollowUp(res.followUpAction ?? '');
      } else {
        setRepurposeResult(data as GeneratedRepurposeResponse);
      }
    } catch {
      setErrorMessage(
        'Tidak dapat terhubung ke server untuk memproses permintaan.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  // Carousel edit helpers
  const handleSlideTextChange = (index: number, nextText: string) => {
    setSavedNotice(null);
    setSlides((prev) =>
      prev.map((s, idx) => (idx === index ? { ...s, text: nextText } : s))
    );
  };

  const handleAddSlide = () => {
    if (slides.length >= 7) return;
    setSavedNotice(null);
    setSlides((prev) => [...prev, { slideNumber: prev.length + 1, text: '' }]);
  };

  const handleRemoveSlide = (index: number) => {
    if (slides.length <= 1) return;
    setSavedNotice(null);
    setSlides((prev) =>
      prev
        .filter((_, idx) => idx !== index)
        .map((slide, idx) => ({ ...slide, slideNumber: idx + 1 }))
    );
  };

  // Reels edit helpers
  const handleBeatChange = (
    index: number,
    patch: Partial<ReelBeatItem>
  ) => {
    setSavedNotice(null);
    setBeats((prev) =>
      prev.map((b, idx) => (idx === index ? { ...b, ...patch } : b))
    );
  };

  // Story edit helpers
  const handleStoryFrameChange = (
    index: number,
    patch: Partial<StoryFrameItem>
  ) => {
    setSavedNotice(null);
    setStoryFrames((prev) =>
      prev.map((f, idx) => (idx === index ? { ...f, ...patch } : f))
    );
  };

  // One-click fingerprint & slop cleaner
  const handleCleanFingerprints = () => {
    setSavedNotice(null);
    if (mode === 'carousel') {
      setSlides((prev) =>
        prev.map((s) => ({ ...s, text: cleanTextFingerprints(s.text) }))
      );
      setCaption((prev) => cleanTextFingerprints(prev));
    } else if (mode === 'reels') {
      setBeats((prev) =>
        prev.map((b) => ({
          ...b,
          spokenText: cleanTextFingerprints(b.spokenText),
        }))
      );
      setCaption((prev) => cleanTextFingerprints(prev));
    } else if (mode === 'story') {
      setStoryFrames((prev) =>
        prev.map((f) => ({ ...f, text: cleanTextFingerprints(f.text) }))
      );
    }
  };

  const handleCopyCaption = () => {
    const tagsLine =
      suggestedTags.length > 0 ? `\n\n${suggestedTags.join(' ')}` : '';
    handleCopyText(`${caption.trim()}${tagsLine}`, 'caption');
  };

  const handleCopyAll = () => {
    if (mode === 'carousel') {
      const formatted = slides
        .map((s, idx) => {
          const role = getSlideRoleLabel(idx, slides.length);
          return `Slide ${s.slideNumber} (${role})\n${s.text.trim()}`;
        })
        .join('\n\n');
      const tags = suggestedTags.length > 0 ? `\n\n${suggestedTags.join(' ')}` : '';
      const cap = caption.trim()
        ? `\n\n---\nCaption Instagram:\n${caption.trim()}${tags}`
        : '';
      handleCopyText(`${formatted}${cap}`, 'all');
    } else if (mode === 'reels') {
      const formatted = beats
        .map((b, idx) => {
          const timing = beatReport.rows[idx];
          const tc = timing ? `${timing.timecode} (${timing.duration.toFixed(1)}s)` : '';
          return `Beat ${b.beatNumber} ${tc} [${b.visualCue}]\n${b.spokenText.trim()}`;
        })
        .join('\n\n');
      const tags = suggestedTags.length > 0 ? `\n\n${suggestedTags.join(' ')}` : '';
      const cap = caption.trim()
        ? `\n\n---\nCaption Instagram:\n${caption.trim()}${tags}`
        : '';
      handleCopyText(`${formatted}${cap}`, 'all');
    } else if (mode === 'story') {
      const formatted = storyFrames
        .map(
          (f) =>
            `Frame ${f.frameNumber} [${f.visual}] (Sticker: ${f.sticker})\n${f.text.trim()}`
        )
        .join('\n\n');
      const follow = storyFollowUp.trim()
        ? `\n\n---\nTindak Lanjut: ${storyFollowUp.trim()}`
        : '';
      handleCopyText(`${formatted}${follow}`, 'all');
    }
  };

  const handleSaveToBoard = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const boardPillar = mapPillarLabelToBoard(pillarLabel);
      const todayIso = toLocalISODate(new Date());

      if (mode === 'carousel' && slides.length > 0) {
        const firstText = slides[0]?.text.trim() || 'Naskah Carousel Gonzomagz';
        const firstSentence = firstText.split(/(?<=[.?!])\s+/)[0] || firstText;
        const cardTitle =
          firstSentence.length > 140
            ? `${firstSentence.slice(0, 137)}...`
            : firstSentence;

        await localStorageContentRepository.create({
          title: cardTitle,
          pillar: boardPillar,
          status: 'skrip_siap',
          targetDate: todayIso,
          checklist: { ...DEFAULT_CHECKLIST },
          notes: `${slides.length} slide (${generatedVersion === 'pendek' ? 'Pendek' : 'Panjang'}) · Script Studio`,
          format: 'carousel',
          slides: slides.map((s, idx) => ({
            slideNumber: idx + 1,
            text: s.text.trim(),
          })),
          caption: caption.trim(),
          suggestedTags,
          scriptVersion: generatedVersion,
        });
        setSavedNotice(
          `Kartu carousel (${slides.length} slide) disimpan ke kolom Skrip Siap.`
        );
      } else if (mode === 'reels' && beats.length > 0) {
        const hookLine = beats[0]?.spokenText.trim() || 'Naskah Reels Gonzomagz';
        const cardTitle =
          hookLine.length > 140 ? `${hookLine.slice(0, 137)}...` : hookLine;

        await localStorageContentRepository.create({
          title: cardTitle,
          pillar: boardPillar,
          status: 'skrip_siap',
          targetDate: todayIso,
          checklist: { ...DEFAULT_CHECKLIST },
          notes: `Reels ${beats.length} beat (~${beatReport.totalSeconds.toFixed(1)}d) · Script Studio`,
          format: 'reels',
          reelBeats: beats.map((b, idx) => ({
            ...b,
            beatNumber: idx + 1,
            spokenText: b.spokenText.trim(),
          })),
          caption: caption.trim(),
          suggestedTags,
        });
        setSavedNotice(
          `Naskah Reels (${beats.length} beat, ~${beatReport.totalSeconds.toFixed(1)}d) disimpan ke kolom Skrip Siap.`
        );
      } else if (mode === 'story' && storyFrames.length > 0) {
        const opener = storyFrames[0]?.text.trim() || 'Rangkaian Story Gonzomagz';
        const cardTitle =
          opener.length > 140 ? `${opener.slice(0, 137)}...` : opener;

        await localStorageContentRepository.create({
          title: cardTitle,
          pillar: boardPillar,
          status: 'skrip_siap',
          targetDate: todayIso,
          checklist: { ...DEFAULT_CHECKLIST },
          notes: `Instagram Story (${storyFrames.length} frame) · ${storyFollowUp}`.trim(),
          format: 'story',
          storyFrames: storyFrames.map((f, idx) => ({
            ...f,
            frameNumber: idx + 1,
            text: f.text.trim(),
          })),
        });
        setSavedNotice(
          `Rangkaian Story (${storyFrames.length} frame) disimpan ke kolom Skrip Siap.`
        );
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleDraftRepurposeItem = (item: RepurposePlanItem) => {
    setSavedNotice(null);
    setMode(item.format);
    setPillarLabel(item.pillar);
    setSourceText(
      [
        `HOOK AWAL (${item.hookFormula}): ${item.hook}`,
        `SUDUT PANDANG: ${item.angle}`,
        '',
        `FAKTA / KUTIPAN SUMBER:\n${item.sourceSnippet}`,
      ].join('\n')
    );
  };

  const handleSendRepurposeWeekToBoard = async () => {
    if (!repurposeResult || repurposeResult.plan.length === 0 || isSaving) return;
    setIsSaving(true);
    try {
      const today = new Date();
      for (let i = 0; i < repurposeResult.plan.length; i++) {
        const planItem = repurposeResult.plan[i];
        await localStorageContentRepository.create({
          title: planItem.hook,
          pillar: mapPillarLabelToBoard(planItem.pillar),
          status: 'ide',
          targetDate: toLocalISODate(addDays(today, i)),
          checklist: { ...DEFAULT_CHECKLIST },
          format: planItem.format,
          notes: `[${planItem.dayLabel} · ${planItem.format.toUpperCase()} · ${planItem.hookFormula}] ${planItem.angle}`,
        });
      }
      setSavedNotice(
        `${repurposeResult.plan.length} rencana konten mingguan telah dikirim ke kolom Ide di Production Board.`
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Quality inspector inputs per active mode
  const inspectorHook =
    mode === 'carousel'
      ? slides[0]?.text ?? ''
      : mode === 'reels'
        ? beats[0]?.spokenText ?? ''
        : mode === 'story'
          ? storyFrames[0]?.text ?? ''
          : '';

  const inspectorFullText =
    mode === 'carousel'
      ? slides.map((s) => s.text).join('\n\n')
      : mode === 'reels'
        ? beats.map((b) => b.spokenText).join('\n\n')
        : mode === 'story'
          ? storyFrames.map((f) => f.text).join('\n\n')
          : '';

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[#111827]">
            Script Studio
          </h1>
          <p className="mt-0.5 text-[13px] text-[#6B7280]">
            Susun Carousel, Beat Sheet Reels, Story, atau pecah materi panjang menjadi rencana mingguan Gonzomagz.
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#4B5563]">
          <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
          Gemini 3.5 Flash Lite
        </span>
      </div>

      {/* Radar Draft Loaded Banner */}
      {radarDraftTitle && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2.5 text-[12.5px] text-[#1E40AF]">
          <div className="flex min-w-0 items-center gap-2">
            <Radar className="h-4 w-4 shrink-0 text-[#2563EB]" />
            <span className="truncate">
              Topik dimuat dari Trend Radar: <strong>{radarDraftTitle}</strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setRadarDraftTitle(null)}
            className="shrink-0 text-[11.5px] font-medium text-[#2563EB] hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 2-Column Desktop Layout (40% Left Input / 60% Right Preview) */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(340px,40%)_minmax(0,1fr)]">
        {/* Left Panel: Mode Switcher + Input Form */}
        <form
          onSubmit={handleGenerate}
          className="space-y-4 rounded-xl border border-[#E5E7EB] bg-white p-5 lg:sticky lg:top-6"
        >
          {/* 4-Mode Segmented Control */}
          <div>
            <span className="block text-[12px] font-medium text-[#6B7280]">
              Format Output
            </span>
            <div
              role="tablist"
              aria-label="Mode Penulisan Script Studio"
              className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg bg-[#F3F4F6] p-1"
            >
              {MODE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setMode(opt.id);
                      setErrorMessage(null);
                      setSavedNotice(null);
                    }}
                    className={`flex flex-col items-center justify-center gap-0.5 rounded-md px-2 py-1.5 text-[11.5px] font-medium transition-colors ${
                      active
                        ? 'border border-[#E5E7EB] bg-white text-[#111827]'
                        : 'border border-transparent text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dropdown Pilar Konten (hidden for Repurpose since Repurpose distributes across pillars) */}
          {mode !== 'repurpose' && (
            <div>
              <label
                htmlFor="script-pillar"
                className="block text-[12.5px] font-medium text-[#111827]"
              >
                Pilar Konten
              </label>
              <select
                id="script-pillar"
                value={pillarLabel}
                onChange={(e) => setPillarLabel(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13px] text-[#111827] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
              >
                {SCRIPT_PILLAR_OPTIONS.map((option) => (
                  <option key={option.label} value={option.label}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Mode-specific parameters */}
          {mode === 'carousel' && (
            <>
              <div>
                <span className="block text-[12.5px] font-medium text-[#111827]">
                  Versi Panjang
                </span>
                <div
                  role="radiogroup"
                  aria-label="Versi Panjang"
                  className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-[#F3F4F6] p-1"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={lengthMode === 'pendek'}
                    onClick={() => setLengthMode('pendek')}
                    className={`rounded-md px-3 py-1.5 text-center transition-colors ${
                      lengthMode === 'pendek'
                        ? 'border border-[#E5E7EB] bg-white text-[#111827]'
                        : 'border border-transparent text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    <span className="block text-[12.5px] font-medium">
                      Pendek
                    </span>
                    <span className="tabular-nums block text-[11px] text-[#6B7280]">
                      25-35 kata/slide
                    </span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    aria-checked={lengthMode === 'panjang'}
                    onClick={() => setLengthMode('panjang')}
                    className={`rounded-md px-3 py-1.5 text-center transition-colors ${
                      lengthMode === 'panjang'
                        ? 'border border-[#E5E7EB] bg-white text-[#111827]'
                        : 'border border-transparent text-[#6B7280] hover:text-[#111827]'
                    }`}
                  >
                    <span className="block text-[12.5px] font-medium">
                      Panjang
                    </span>
                    <span className="tabular-nums block text-[11px] text-[#6B7280]">
                      50-70 kata/slide
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <span className="block text-[12.5px] font-medium text-[#111827]">
                  Jumlah Slide
                </span>
                <div
                  role="radiogroup"
                  aria-label="Jumlah Slide"
                  className="mt-1.5 grid grid-cols-4 gap-1.5 sm:grid-cols-8"
                >
                  {SLIDE_COUNT_OPTIONS.map((option) => {
                    const selected = slideCount === option;
                    return (
                      <button
                        key={String(option)}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => setSlideCount(option)}
                        className={`tabular-nums rounded-lg border py-1.5 text-[12.5px] font-medium transition-colors ${
                          selected
                            ? 'border-[#111827] bg-[#111827] text-white'
                            : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB] hover:text-[#111827]'
                        }`}
                      >
                        {option === 'auto' ? 'Auto' : option}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {mode === 'reels' && (
            <div>
              <span className="block text-[12.5px] font-medium text-[#111827]">
                Target Durasi Reels
              </span>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                {REELS_DURATION_OPTIONS.map((sec) => {
                  const selected = targetSeconds === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setTargetSeconds(sec)}
                      className={`tabular-nums rounded-lg border py-1.5 text-[12.5px] font-medium transition-colors ${
                        selected
                          ? 'border-[#111827] bg-[#111827] text-white'
                          : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]'
                      }`}
                    >
                      {sec}d
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {mode === 'story' && (
            <div>
              <span className="block text-[12.5px] font-medium text-[#111827]">
                Jumlah Frame Story
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {STORY_FRAME_OPTIONS.map((count) => {
                  const selected = frameCount === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setFrameCount(count)}
                      className={`tabular-nums rounded-lg border py-1.5 text-[12.5px] font-medium transition-colors ${
                        selected
                          ? 'border-[#111827] bg-[#111827] text-white'
                          : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]'
                      }`}
                    >
                      {count} Frame
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Source Textarea */}
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="script-source"
                className="block text-[12.5px] font-medium text-[#111827]"
              >
                {mode === 'repurpose'
                  ? 'Artikel / Transkrip Panjang'
                  : 'Bahan Naskah'}
              </label>
              <span className="tabular-nums text-[11.5px] text-[#6B7280]">
                {sourceWordCount} kata
              </span>
            </div>
            <textarea
              id="script-source"
              rows={mode === 'repurpose' ? 12 : 8}
              value={sourceText}
              onChange={(e) => {
                setSourceText(e.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder={
                mode === 'repurpose'
                  ? 'Tempel transkrip podcast, video YouTube, artikel panjang, atau catatan wawancara untuk dipecah menjadi rencana mingguan...'
                  : 'Tempel catatan lapangan, berita rilisan, hasil wawancara, atau transkrip video di sini...'
              }
              className="mt-1.5 w-full resize-y rounded-lg border border-[#E5E7EB] bg-white px-3 py-2.5 text-[13px] leading-relaxed text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
            />
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-[12.5px] text-[#B91C1C]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isGenerating}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#111827] px-4 py-2.5 text-[13.5px] font-medium text-white transition-colors hover:bg-[#1F2937] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Menyusun Naskah...
              </>
            ) : mode === 'repurpose' ? (
              'Pecah Jadi Rencana Mingguan'
            ) : mode === 'reels' ? (
              'Generate Beat Sheet Reels'
            ) : mode === 'story' ? (
              'Generate Rangkaian Story'
            ) : (
              'Generate Naskah'
            )}
          </button>
        </form>

        {/* Right Panel: Mode-Specific Output + Quality Inspector */}
        <div className="space-y-4">
          {isGenerating ? (
            <div className="space-y-3">
              <div className="h-14 animate-pulse rounded-xl border border-[#E5E7EB] bg-white" />
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-32 animate-pulse rounded-xl border border-[#E5E7EB] bg-white"
                />
              ))}
            </div>
          ) : !hasResult ? (
            <div className="flex min-h-[420px] flex-col items-center justify-center rounded-xl border border-dashed border-[#D1D5DB] bg-white px-6 py-12 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#F7F8FA] text-[#4B5563]">
                <FileText className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <h2 className="mt-3.5 text-[14.5px] font-semibold text-[#111827]">
                Preview &amp; Quality Inspector
              </h2>
              <p className="mt-1 max-w-md text-[13px] leading-relaxed text-[#6B7280]">
                Pilih mode <strong>Carousel</strong>, <strong>Reels</strong>, <strong>Story</strong>, atau <strong>Repurpose</strong> di panel kiri. Hasilnya dilengkapi Hook Score, Humanizer Anti AI-Slop, Beat Timer, dan Caption Linter 125 karakter.
              </p>
            </div>
          ) : (
            <>
              {/* Confirmation Banner */}
              {savedNotice && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-[13px] text-[#1E40AF]">
                  <span>{savedNotice}</span>
                  <Link
                    href="/production-board"
                    className="inline-flex items-center gap-1 font-medium text-[#2563EB] hover:underline"
                  >
                    Lihat di Production Board
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}

              {/* MODE 1: CAROUSEL */}
              {mode === 'carousel' && (
                <>
                  <div className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#4B5563]">
                      <span className="font-semibold text-[#111827]">
                        Hasil Carousel
                      </span>
                      <span className="text-[#D1D5DB]">·</span>
                      <span className="tabular-nums">{slides.length} slide</span>
                      <span className="text-[#D1D5DB]">·</span>
                      <span className="tabular-nums">
                        {totalSlideWords} total kata
                      </span>
                      <span className="text-[#D1D5DB]">·</span>
                      <span>
                        Versi{' '}
                        {generatedVersion === 'pendek' ? 'Pendek' : 'Panjang'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyAll}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
                      >
                        {copiedKey === 'all' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#059669]" />
                            Tersalin
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Salin Semua
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleSaveToBoard}
                        disabled={isSaving}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#1F2937] disabled:opacity-60"
                      >
                        Simpan ke Production Board
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {slides.map((slide, index) => {
                      const wordCount = countWords(slide.text);
                      const roleLabel = getSlideRoleLabel(index, slides.length);
                      const copyKey = `slide-${index}`;

                      return (
                        <div
                          key={`slide-${slide.slideNumber}-${index}`}
                          className="rounded-xl border border-[#E5E7EB] bg-white p-4"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="tabular-nums text-[12.5px] font-semibold text-[#111827]">
                                Slide {slide.slideNumber}
                              </span>
                              <span className="rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 text-[11px] font-medium text-[#4B5563]">
                                {roleLabel}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="tabular-nums text-[11.5px] text-[#6B7280]">
                                {wordCount} kata
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText(slide.text, copyKey)
                                }
                                className="rounded-md p-1 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                                aria-label={`Salin Slide ${slide.slideNumber}`}
                              >
                                {copiedKey === copyKey ? (
                                  <Check className="h-3.5 w-3.5 text-[#059669]" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                              {slides.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSlide(index)}
                                  className="rounded-md p-1 text-[#9CA3AF] hover:bg-[#FEF2F2] hover:text-[#DC2626]"
                                  aria-label={`Hapus Slide ${slide.slideNumber}`}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          <textarea
                            rows={index === 0 && slides.length > 1 ? 2 : 4}
                            value={slide.text}
                            onChange={(e) =>
                              handleSlideTextChange(index, e.target.value)
                            }
                            aria-label={`Teks Slide ${slide.slideNumber}`}
                            className="mt-2.5 w-full resize-y rounded-lg border border-[#E5E7EB] bg-[#F9FAFB]/50 px-3 py-2 text-[13.5px] leading-relaxed text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                          />
                        </div>
                      );
                    })}

                    {slides.length < 7 && (
                      <button
                        type="button"
                        onClick={handleAddSlide}
                        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#D1D5DB] bg-white py-2.5 text-[12.5px] font-medium text-[#4B5563] hover:border-[#9CA3AF] hover:bg-[#F9FAFB] hover:text-[#111827]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Tambah Slide ({slides.length}/7)
                      </button>
                    )}
                  </div>
                </>
              )}

              {/* MODE 2: REELS BEAT SHEET */}
              {mode === 'reels' && (
                <>
                  <div className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#4B5563]">
                      <span className="font-semibold text-[#111827]">
                        Beat Sheet Reels
                      </span>
                      <span className="text-[#D1D5DB]">·</span>
                      <span className="tabular-nums">{beats.length} beat</span>
                      <span className="text-[#D1D5DB]">·</span>
                      <span className="tabular-nums inline-flex items-center gap-1 font-medium text-[#111827]">
                        <Clock className="h-3.5 w-3.5 text-[#6B7280]" />
                        ~{beatReport.totalSeconds.toFixed(1)}d / {targetSeconds}d
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyAll}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
                      >
                        {copiedKey === 'all' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#059669]" />
                            Tersalin
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Salin Beat Sheet
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleSaveToBoard}
                        disabled={isSaving}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#1F2937] disabled:opacity-60"
                      >
                        Simpan ke Production Board
                      </button>
                    </div>
                  </div>

                  {/* Beat Pacing Summary Notes */}
                  {beatReport.notes.length > 0 && (
                    <div className="space-y-1 rounded-xl border border-[#E5E7EB] bg-white p-3.5 text-[12px] text-[#4B5563]">
                      <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                        Analisis Ritme &amp; Replay Loop (165 WPM)
                      </span>
                      {beatReport.notes.map((note) => (
                        <p key={note} className="leading-relaxed">
                          · {note}
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="space-y-3">
                    {beats.map((beat, index) => {
                      const timing = beatReport.rows[index];
                      return (
                        <div
                          key={`beat-${beat.beatNumber}-${index}`}
                          className="rounded-xl border border-[#E5E7EB] bg-white p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="tabular-nums rounded bg-[#111827] px-2 py-0.5 text-[11px] font-semibold text-white">
                                {timing?.timecode ?? '0:00.0'}
                              </span>
                              <span className="tabular-nums text-[12.5px] font-semibold text-[#111827]">
                                Beat {beat.beatNumber}
                              </span>
                              {timing?.label && (
                                <span className="rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 text-[10.5px] font-semibold text-[#4B5563]">
                                  {timing.label}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              {timing?.flags.map((flag) => (
                                <span
                                  key={flag}
                                  className="rounded bg-[#FFFBEB] px-1.5 py-0.5 text-[10.5px] font-medium text-[#B45309]"
                                >
                                  {flag}
                                </span>
                              ))}
                              <span className="tabular-nums text-[11.5px] text-[#6B7280]">
                                {timing?.duration.toFixed(1) ?? '0.0'}d ·{' '}
                                {countWords(beat.spokenText)} kata
                              </span>
                            </div>
                          </div>

                          <input
                            type="text"
                            value={beat.visualCue}
                            onChange={(e) =>
                              handleBeatChange(index, {
                                visualCue: e.target.value,
                              })
                            }
                            aria-label={`Visual Beat ${beat.beatNumber}`}
                            placeholder="Arahan visual / B-roll..."
                            className="mt-2.5 w-full rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-[12px] text-[#4B5563] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                          />

                          <textarea
                            rows={2}
                            value={beat.spokenText}
                            onChange={(e) =>
                              handleBeatChange(index, {
                                spokenText: e.target.value,
                              })
                            }
                            aria-label={`Naskah Lisan Beat ${beat.beatNumber}`}
                            className="mt-2 w-full resize-y rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13.5px] leading-relaxed text-[#111827] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                          />
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {/* MODE 3: INSTAGRAM STORY */}
              {mode === 'story' && (
                <>
                  <div className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#4B5563]">
                      <span className="font-semibold text-[#111827]">
                        Rangkaian Story
                      </span>
                      <span className="text-[#D1D5DB]">·</span>
                      <span className="tabular-nums">
                        {storyFrames.length} frame
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyAll}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
                      >
                        {copiedKey === 'all' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#059669]" />
                            Tersalin
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Salin Semua
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleSaveToBoard}
                        disabled={isSaving}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-1.5 text-[12.5px] font-medium text-white hover:bg-[#1F2937] disabled:opacity-60"
                      >
                        Simpan ke Production Board
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {storyFrames.map((frame, index) => (
                      <div
                        key={`frame-${frame.frameNumber}-${index}`}
                        className="rounded-xl border border-[#E5E7EB] bg-white p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="tabular-nums text-[12.5px] font-semibold text-[#111827]">
                              Frame {frame.frameNumber}
                            </span>
                            <span className="rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 text-[11px] font-medium text-[#4B5563]">
                              Sticker: {frame.sticker}
                            </span>
                          </div>
                          <span className="tabular-nums text-[11.5px] text-[#6B7280]">
                            {countWords(frame.text)} kata
                          </span>
                        </div>

                        <input
                          type="text"
                          value={frame.visual}
                          onChange={(e) =>
                            handleStoryFrameChange(index, {
                              visual: e.target.value,
                            })
                          }
                          aria-label={`Visual Frame ${frame.frameNumber}`}
                          className="mt-2.5 w-full rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-1.5 text-[12px] text-[#4B5563] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                        />

                        <textarea
                          rows={2}
                          value={frame.text}
                          onChange={(e) =>
                            handleStoryFrameChange(index, {
                              text: e.target.value,
                            })
                          }
                          aria-label={`Teks Frame ${frame.frameNumber}`}
                          className="mt-2 w-full resize-y rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[13.5px] leading-relaxed text-[#111827] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                        />
                      </div>
                    ))}
                  </div>

                  {storyFollowUp && (
                    <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
                      <span className="block text-[11.5px] font-semibold uppercase tracking-wider text-[#6B7280]">
                        Tindak Lanjut Editorial
                      </span>
                      <p className="mt-1 text-[13px] text-[#111827]">
                        {storyFollowUp}
                      </p>
                    </div>
                  )}
                </>
              )}

              {/* MODE 4: REPURPOSE */}
              {mode === 'repurpose' && repurposeResult && (
                <>
                  <div className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h2 className="text-[14px] font-semibold text-[#111827]">
                        Ekstraksi Materi &amp; Rencana Mingguan
                      </h2>
                      <p className="tabular-nums mt-0.5 text-[12px] text-[#6B7280]">
                        {repurposeResult.counts.claims} klaim ·{' '}
                        {repurposeResult.counts.numbers} angka ·{' '}
                        {repurposeResult.counts.stories} cerita ·{' '}
                        {repurposeResult.counts.mechanisms} mekanisme ·{' '}
                        {repurposeResult.counts.mistakes} blunder ·{' '}
                        {repurposeResult.counts.quotableLines} kutipan
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleSendRepurposeWeekToBoard}
                      disabled={isSaving}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-2 text-[12.5px] font-medium text-white hover:bg-[#1F2937] disabled:opacity-60"
                    >
                      Kirim Semua ke Production Board
                    </button>
                  </div>

                  <div className="space-y-3">
                    {repurposeResult.plan.map((item, idx) => (
                      <div
                        key={`${item.dayLabel}-${idx}`}
                        className="rounded-xl border border-[#E5E7EB] bg-white p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md bg-[#111827] px-2 py-0.5 text-[11px] font-semibold text-white">
                              {item.dayLabel}
                            </span>
                            <span className="rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 text-[11px] font-medium uppercase text-[#374151]">
                              {item.format}
                            </span>
                            <span className="rounded-md border border-[#E5E7EB] bg-white px-2 py-0.5 text-[11px] font-medium text-[#4B5563]">
                              {item.pillar}
                            </span>
                          </div>

                          <span className="text-[11px] font-medium text-[#6B7280]">
                            Formula: {item.hookFormula}
                          </span>
                        </div>

                        <h3 className="mt-2.5 text-[14px] font-semibold text-[#111827]">
                          {item.hook}
                        </h3>
                        <p className="mt-1 text-[12.5px] leading-relaxed text-[#4B5563]">
                          {item.angle}
                        </p>

                        <div className="mt-3 flex items-center justify-end border-t border-[#F3F4F6] pt-2.5">
                          <button
                            type="button"
                            onClick={() => handleDraftRepurposeItem(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#F3F4F6]"
                          >
                            Tulis di Mode {item.format.toUpperCase()}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* Shared Caption Box (Carousel & Reels) */}
              {(mode === 'carousel' || mode === 'reels') && (
                <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-[13.5px] font-semibold text-[#111827]">
                        Caption Instagram
                      </h3>
                      <p className="tabular-nums text-[11.5px] text-[#6B7280]">
                        {countWords(caption)} kata ·{' '}
                        {caption.trim().length}/2200 karakter
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyCaption}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#374151] hover:bg-[#F3F4F6]"
                    >
                      {copiedKey === 'caption' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#059669]" />
                          Caption Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Salin Caption
                        </>
                      )}
                    </button>
                  </div>

                  <textarea
                    rows={4}
                    value={caption}
                    onChange={(e) => {
                      setSavedNotice(null);
                      setCaption(e.target.value);
                    }}
                    aria-label="Caption Instagram"
                    className="mt-2.5 w-full resize-y rounded-lg border border-[#E5E7EB] bg-[#F9FAFB]/50 px-3 py-2 text-[13px] leading-relaxed text-[#111827] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                  />

                  {suggestedTags.length > 0 && (
                    <div className="mt-3 border-t border-[#F3F4F6] pt-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11.5px] font-medium text-[#6B7280]">
                          Suggested Tags (Maks. 5)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(suggestedTags.join(' '), 'tags')
                          }
                          className="text-[11.5px] font-medium text-[#2563EB] hover:underline"
                        >
                          {copiedKey === 'tags'
                            ? 'Tagar Tersalin'
                            : 'Salin Semua Tagar'}
                        </button>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {suggestedTags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => handleCopyText(tag, `tag-${tag}`)}
                            className="rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 text-[11.5px] text-[#4B5563] hover:border-[#D1D5DB] hover:text-[#111827]"
                          >
                            {copiedKey === `tag-${tag}` ? `Tersalin: ${tag}` : tag}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Live Quality Inspector Panel (Carousel, Reels, Story) */}
              {mode !== 'repurpose' && (
                <EditorialQualityPanel
                  hookText={inspectorHook}
                  fullText={inspectorFullText}
                  caption={caption}
                  suggestedTags={suggestedTags}
                  showCaptionTab={mode === 'carousel' || mode === 'reels'}
                  onCleanFingerprints={handleCleanFingerprints}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
