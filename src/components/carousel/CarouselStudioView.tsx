'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  EyeOff,
  FolderArchive,
  Image as ImageIcon,
  Loader2,
  Palette,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  ensureCanvasFontsLoaded,
  evictCachedImage,
  loadImage,
  renderSlideToCanvas,
  renderSlideToPngBlob,
} from '@/lib/carousel/canvasRenderer';
import { createZipBlob } from '@/lib/carousel/zipBuilder';
import { localStorageContentRepository } from '@/lib/storage/contentRepository';
import type {
  CarouselChromeVisibility,
  CarouselSlideState,
  CarouselThemeId,
  TextAlign,
  TextPosition,
  TextScaleMode,
} from '@/types/carousel';
import type { ContentItem } from '@/types/content';

interface ThemePresetConfig {
  id: CarouselThemeId;
  label: string;
  description: string;
  swatchClass: string;
}

type MobileInspectorTab = 'style' | 'content' | 'media' | 'layout';

const THEME_PRESETS: ThemePresetConfig[] = [
  {
    id: 'archive-editorial',
    label: 'Archive Editorial',
    description: 'Warm Paper #F4F3EF · Grotesk + Signal Orange',
    swatchClass:
      'bg-[#F4F3EF] border-[#141414] shadow-[inset_0_-6px_0_0_#FF3B00]',
  },
  {
    id: 'warm-editorial',
    label: 'Warm Editorial',
    description: 'Latar #FFFBF8 · Serif kontras tinggi',
    swatchClass: 'bg-[#FFFBF8] border-[#D6CFC7]',
  },
  {
    id: 'dark-zine',
    label: 'Dark Zine',
    description: 'Latar #121212 · Garis tipis #374151',
    swatchClass: 'bg-[#121212] border-[#374151]',
  },
  {
    id: 'photo-overlay',
    label: 'Photo Overlay',
    description: 'Foto full-bleed · Gradasi gelap bersih',
    swatchClass: 'bg-gradient-to-b from-[#52525B] to-[#111827] border-[#3F3F46]',
  },
];

const ARCHIVE_SWATCHES = [
  { name: 'Warm Paper', hex: '#F4F3EF' },
  { name: 'Ink Black', hex: '#141414' },
  { name: 'Signal Orange', hex: '#FF3B00' },
  { name: 'Concrete Grey', hex: '#8A8985' },
  { name: 'Forest Green', hex: '#1B4332' },
];

const DEFAULT_VISIBILITY: CarouselChromeVisibility = {
  showLogo: true,
  showSlideNumber: true,
  showFooterTag: true,
  showSwipeCue: true,
  showDividers: true,
};

function createBlankSlides(): CarouselSlideState[] {
  return [
    {
      id: 'blank-1',
      text: "JAPAN'S COOLEST CLOTHING BRAND DOESN'T DO INTERVIEWS, UNTIL NOW",
      subtitle: '',
      textScaleMode: 'large',
      textPosition: 'center',
      textAlign: 'center',
    },
    {
      id: 'blank-2',
      text: '“COMOLI IS ITS OWN THING [AND] DOES NOT FEEL LIKE ANYTHING ELSE WE CARRY.”',
      subtitle: 'Saager Dilawri, owner of Neighbour, Vancouver',
      textScaleMode: 'large-small',
      textPosition: 'center',
      textAlign: 'center',
      highlightQuote: 'History over hype.',
    },
    {
      id: 'blank-3',
      text: 'Tren outfit lari tidak lagi bicara soal catatan waktu. Yang dijual adalah sinyal gaya hidup di akhir pekan.',
      subtitle: '',
      textScaleMode: 'small',
      textPosition: 'bottom',
      textAlign: 'center',
    },
  ];
}

function pad2(num: number): string {
  return String(num).padStart(2, '0');
}

function slugifyFilePart(text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return slug || 'gonzomagz-carousel';
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CarouselStudioView() {
  const [boardItems, setBoardItems] = useState<ContentItem[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string>('blank');

  const [slides, setSlides] = useState<CarouselSlideState[]>(createBlankSlides);
  const [activeIndex, setActiveIndex] = useState<number>(0);

  const [theme, setTheme] = useState<CarouselThemeId>('photo-overlay');
  const [pillarLabel, setPillarLabel] = useState<string>('HOT TAKE');
  const [defaultTextPosition, setDefaultTextPosition] =
    useState<TextPosition>('center');
  const [defaultTextAlign, setDefaultTextAlign] = useState<TextAlign>('center');
  const [defaultTextScaleMode, setDefaultTextScaleMode] =
    useState<TextScaleMode>('large-small');
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.78);
  const [visibility, setVisibility] =
    useState<CarouselChromeVisibility>(DEFAULT_VISIBILITY);

  const [mobileTab, setMobileTab] = useState<MobileInspectorTab>('content');
  const [mobileExportMenuOpen, setMobileExportMenuOpen] = useState(false);

  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);
  const [exportState, setExportState] = useState<{
    mode: 'single' | 'zip' | null;
    progressLabel?: string;
  }>({ mode: null });
  const [exportError, setExportError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const createdUrlsRef = useRef<Set<string>>(new Set());
  const touchStartXRef = useRef<number | null>(null);

  const revokeUrlSafe = useCallback((url?: string) => {
    if (!url) return;
    if (createdUrlsRef.current.has(url)) {
      createdUrlsRef.current.delete(url);
      evictCachedImage(url);
      URL.revokeObjectURL(url);
    }
  }, []);

  const revokeAllPhotos = useCallback(
    (slideList: CarouselSlideState[]) => {
      for (const s of slideList) {
        if (s.photo?.objectUrl) {
          revokeUrlSafe(s.photo.objectUrl);
        }
      }
    },
    [revokeUrlSafe]
  );

  useEffect(() => {
    const urls = createdUrlsRef.current;
    return () => {
      for (const url of urls) {
        evictCachedImage(url);
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  useEffect(() => {
    let active = true;
    localStorageContentRepository.getAll().then((loaded) => {
      if (!active) return;
      const sorted = [...loaded].sort((a, b) => {
        const aHasSlides = a.slides && a.slides.length > 0 ? 1 : 0;
        const bHasSlides = b.slides && b.slides.length > 0 ? 1 : 0;
        if (aHasSlides !== bHasSlides) return bHasSlides - aHasSlides;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
      setBoardItems(sorted);

      const firstWithSlides = sorted.find(
        (item) => item.slides && item.slides.length > 0
      );
      if (firstWithSlides && firstWithSlides.slides) {
        setSelectedSourceId(firstWithSlides.id);
        setPillarLabel(firstWithSlides.pillar.toUpperCase());
        setSlides(
          firstWithSlides.slides.map((s, idx) => ({
            id: `${firstWithSlides.id}-slide-${idx + 1}`,
            text: s.text,
            textScaleMode:
              idx === 0
                ? 'large'
                : idx === firstWithSlides.slides!.length - 1
                  ? 'large-small'
                  : 'small',
            textPosition: idx === 0 ? 'center' : 'bottom',
            textAlign: idx === 0 ? 'center' : 'left',
          }))
        );
        setActiveIndex(0);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const safeActiveIndex = Math.min(activeIndex, Math.max(0, slides.length - 1));
  const activeSlide = slides[safeActiveIndex] ?? slides[0];

  const effectivePosition = activeSlide?.textPosition ?? defaultTextPosition;
  const effectiveAlign = activeSlide?.textAlign ?? defaultTextAlign;
  const effectiveScaleMode = activeSlide?.textScaleMode ?? defaultTextScaleMode;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeSlide) return;

    let cancelled = false;

    const draw = async () => {
      await ensureCanvasFontsLoaded();

      let loadedImg: HTMLImageElement | null = null;
      if (activeSlide.photo?.objectUrl) {
        try {
          loadedImg = await loadImage(activeSlide.photo.objectUrl);
        } catch {
          loadedImg = null;
        }
      }

      if (cancelled) return;
      renderSlideToCanvas(
        canvas,
        activeSlide,
        {
          theme,
          slideIndex: safeActiveIndex,
          totalSlides: slides.length,
          pillarLabel,
          textPosition: effectivePosition,
          textAlign: effectiveAlign,
          textScaleMode: effectiveScaleMode,
          overlayOpacity,
          visibility,
        },
        loadedImg
      );
    };

    draw();
    return () => {
      cancelled = true;
    };
  }, [
    activeSlide,
    safeActiveIndex,
    slides.length,
    theme,
    pillarLabel,
    effectivePosition,
    effectiveAlign,
    effectiveScaleMode,
    overlayOpacity,
    visibility,
  ]);

  const handleSelectSource = (sourceId: string) => {
    setSelectedSourceId(sourceId);
    setExportError(null);
    revokeAllPhotos(slides);

    if (sourceId === 'blank') {
      setSlides(createBlankSlides());
      setPillarLabel('EDITORIAL');
      setActiveIndex(0);
      return;
    }

    const found = boardItems.find((item) => item.id === sourceId);
    if (!found) return;

    setPillarLabel(found.pillar.toUpperCase());
    if (found.slides && found.slides.length > 0) {
      setSlides(
        found.slides.map((s, idx) => ({
          id: `${found.id}-slide-${idx + 1}`,
          text: s.text,
          textScaleMode:
            idx === 0
              ? 'large'
              : idx === found.slides!.length - 1
                ? 'large-small'
                : 'small',
          textPosition: idx === 0 ? 'center' : 'bottom',
          textAlign: idx === 0 ? 'center' : 'left',
        }))
      );
    } else {
      const nextSlides: CarouselSlideState[] = [
        {
          id: `${found.id}-slide-1`,
          text: found.title,
          textScaleMode: 'large',
          textPosition: 'center',
          textAlign: 'center',
        },
      ];
      if (found.notes?.trim()) {
        nextSlides.push({
          id: `${found.id}-slide-2`,
          text: found.notes.trim(),
          textScaleMode: 'small',
          textPosition: 'bottom',
          textAlign: 'left',
        });
      }
      setSlides(nextSlides);
    }
    setActiveIndex(0);
  };

  const updateActiveSlide = (patch: Partial<CarouselSlideState>) => {
    setSlides((prev) =>
      prev.map((slide, idx) =>
        idx === safeActiveIndex ? { ...slide, ...patch } : slide
      )
    );
  };

  const applyLayoutToAllSlides = (
    patch: Partial<
      Pick<CarouselSlideState, 'textPosition' | 'textAlign' | 'textScaleMode'>
    >
  ) => {
    if (patch.textPosition) setDefaultTextPosition(patch.textPosition);
    if (patch.textAlign) setDefaultTextAlign(patch.textAlign);
    if (patch.textScaleMode) setDefaultTextScaleMode(patch.textScaleMode);
    setSlides((prev) => prev.map((slide) => ({ ...slide, ...patch })));
  };

  const handleAddSlide = () => {
    if (slides.length >= 7) return;
    const newSlide: CarouselSlideState = {
      id: `slide-${Date.now()}`,
      text: '',
      textScaleMode: defaultTextScaleMode,
      textPosition: defaultTextPosition,
      textAlign: defaultTextAlign,
    };
    const next = [...slides, newSlide];
    setSlides(next);
    setActiveIndex(next.length - 1);
  };

  const handleRemoveSlide = (indexToRemove: number) => {
    if (slides.length <= 1) return;
    const target = slides[indexToRemove];
    if (target?.photo?.objectUrl) {
      revokeUrlSafe(target.photo.objectUrl);
    }
    const next = slides.filter((_, idx) => idx !== indexToRemove);
    setSlides(next);
    setActiveIndex((prev) => Math.min(prev, next.length - 1));
  };

  const attachPhotoFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setExportError('File harus berupa gambar (PNG, JPG, WEBP).');
      return;
    }
    setExportError(null);

    const objectUrl = URL.createObjectURL(file);
    createdUrlsRef.current.add(objectUrl);

    setSlides((prev) =>
      prev.map((slide, idx) => {
        if (idx !== safeActiveIndex) return slide;
        if (slide.photo?.objectUrl) {
          revokeUrlSafe(slide.photo.objectUrl);
        }
        return {
          ...slide,
          photo: {
            objectUrl,
            fileName: file.name,
            zoom: 1,
            offsetX: 0,
            offsetY: 0,
          },
        };
      })
    );
  };

  const handleRemovePhoto = () => {
    setSlides((prev) =>
      prev.map((slide, idx) => {
        if (idx !== safeActiveIndex) return slide;
        if (slide.photo?.objectUrl) {
          revokeUrlSafe(slide.photo.objectUrl);
        }
        return { ...slide, photo: undefined };
      })
    );
  };

  const handleUpdatePhotoTransform = (
    patch: Partial<{ zoom: number; offsetX: number; offsetY: number }>
  ) => {
    setSlides((prev) =>
      prev.map((slide, idx) => {
        if (idx !== safeActiveIndex || !slide.photo) return slide;
        return {
          ...slide,
          photo: {
            ...slide.photo,
            ...patch,
          },
        };
      })
    );
  };

  const handleDropImage = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setIsDraggingPhoto(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      attachPhotoFile(file);
    }
  };

  const handleCanvasTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleCanvasTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX !== 'number') return;

    const deltaX = endX - touchStartXRef.current;
    touchStartXRef.current = null;

    if (Math.abs(deltaX) < 45) return;
    if (deltaX < 0) {
      setActiveIndex((prev) => Math.min(slides.length - 1, prev + 1));
    } else {
      setActiveIndex((prev) => Math.max(0, prev - 1));
    }
  };

  const fileBaseSlug = useMemo(() => {
    const selectedItem = boardItems.find((item) => item.id === selectedSourceId);
    if (selectedItem) return slugifyFilePart(selectedItem.title);
    return slugifyFilePart(slides[0]?.text ?? 'gonzomagz-carousel');
  }, [boardItems, selectedSourceId, slides]);

  const handleDownloadSingle = async () => {
    if (!activeSlide || exportState.mode) return;
    setMobileExportMenuOpen(false);
    setExportError(null);
    setExportState({ mode: 'single' });

    try {
      const blob = await renderSlideToPngBlob(activeSlide, {
        theme,
        slideIndex: safeActiveIndex,
        totalSlides: slides.length,
        pillarLabel,
        textPosition: effectivePosition,
        textAlign: effectiveAlign,
        textScaleMode: effectiveScaleMode,
        overlayOpacity,
        visibility,
      });
      triggerDownload(
        blob,
        `${fileBaseSlug}-slide-${pad2(safeActiveIndex + 1)}.png`
      );
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Gagal mengekspor slide PNG.'
      );
    } finally {
      setExportState({ mode: null });
    }
  };

  const handleDownloadAllZip = async () => {
    if (slides.length === 0 || exportState.mode) return;
    setMobileExportMenuOpen(false);
    setExportError(null);
    setExportState({ mode: 'zip', progressLabel: `0/${slides.length}` });

    try {
      const entries: Array<{ filename: string; data: Uint8Array }> = [];

      for (let i = 0; i < slides.length; i++) {
        setExportState({
          mode: 'zip',
          progressLabel: `${i + 1}/${slides.length}`,
        });
        const s = slides[i];
        const pngBlob = await renderSlideToPngBlob(s, {
          theme,
          slideIndex: i,
          totalSlides: slides.length,
          pillarLabel,
          textPosition: s.textPosition ?? defaultTextPosition,
          textAlign: s.textAlign ?? defaultTextAlign,
          textScaleMode: s.textScaleMode ?? defaultTextScaleMode,
          overlayOpacity,
          visibility,
        });
        const buffer = await pngBlob.arrayBuffer();
        entries.push({
          filename: `${fileBaseSlug}-slide-${pad2(i + 1)}.png`,
          data: new Uint8Array(buffer),
        });
      }

      const zipBlob = createZipBlob(entries);
      triggerDownload(zipBlob, `${fileBaseSlug}-carousel.zip`);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Gagal membuat arsip ZIP PNG.'
      );
    } finally {
      setExportState({ mode: null });
    }
  };

  const activeWordCount = useMemo(() => {
    const t = activeSlide?.text.trim() ?? '';
    return t ? t.split(/\s+/).length : 0;
  }, [activeSlide?.text]);

  const anyVisible = Object.values(visibility).some(Boolean);

  const toggleAllVisibility = () => {
    const nextVal = !anyVisible;
    setVisibility({
      showLogo: nextVal,
      showSlideNumber: nextVal,
      showFooterTag: nextVal,
      showSwipeCue: nextVal,
      showDividers: nextVal,
    });
  };

  const sourceDropdown = (id: string) => (
    <select
      id={id}
      value={selectedSourceId}
      onChange={(e) => handleSelectSource(e.target.value)}
      className="min-h-[44px] w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-base text-[#111827] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 md:min-h-0 md:max-w-md md:py-1.5 md:text-[13px]"
    >
      <option value="blank">Mulai dari Kanvas Kosong</option>
      {boardItems.map((item) => {
        const slideCount = item.slides?.length ?? 0;
        const suffix =
          slideCount > 0 ? `(${slideCount} slide)` : '(Judul/Catatan)';
        return (
          <option key={item.id} value={item.id}>
            [{item.pillar}] {item.title} {suffix}
          </option>
        );
      })}
    </select>
  );

  // Reusable Inspector Sections (rendered all together on desktop, or tabbed on mobile)
  const styleSection = (
    <div className="space-y-3 p-4">
      <div className="md:hidden">
        <label
          htmlFor="carousel-source-mobile"
          className="mb-1.5 block text-[12px] font-semibold uppercase tracking-wider text-[#6B7280]"
        >
          Sumber Konten
        </label>
        {sourceDropdown('carousel-source-mobile')}
      </div>

      <h2 className="text-[12px] font-semibold uppercase tracking-wider text-[#6B7280]">
        Tema Visual
      </h2>

      <div className="space-y-2 md:space-y-1.5">
        {THEME_PRESETS.map((preset) => {
          const selected = theme === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => setTheme(preset.id)}
              className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors md:min-h-0 ${
                selected
                  ? 'border-[#111827] bg-[#F9FAFB]'
                  : 'border-[#E5E7EB] bg-white hover:bg-[#F9FAFB]'
              }`}
            >
              <span
                className={`h-6 w-6 shrink-0 rounded-md border ${preset.swatchClass}`}
              />
              <div className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium text-[#111827] md:text-[12.5px]">
                  {preset.label}
                </span>
                <span className="block truncate text-[11.5px] text-[#6B7280] md:text-[11px]">
                  {preset.description}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {theme === 'archive-editorial' && (
        <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-2.5">
          <span className="block text-[10.5px] font-medium uppercase tracking-wider text-[#6B7280]">
            Palet Warna Archive
          </span>
          <div className="mt-2 grid grid-cols-5 gap-1.5">
            {ARCHIVE_SWATCHES.map((swatch) => (
              <div
                key={swatch.hex}
                className="flex flex-col items-start gap-1"
                title={`${swatch.name} (${swatch.hex})`}
              >
                <span
                  className="h-4 w-full rounded border border-[#D1D5DB]"
                  style={{ backgroundColor: swatch.hex }}
                />
                <span className="tabular-nums text-[9.5px] text-[#6B7280]">
                  {swatch.hex}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {theme === 'photo-overlay' && (
        <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3">
          <div className="flex items-center justify-between text-[12px] md:text-[11.5px]">
            <span className="font-medium text-[#374151]">Gradasi Gelap</span>
            <span className="tabular-nums text-[#6B7280]">
              {Math.round(overlayOpacity * 100)}%
            </span>
          </div>
          <div className="flex min-h-[44px] items-center md:min-h-0 md:pt-2">
            <input
              type="range"
              min={0.35}
              max={0.9}
              step={0.05}
              value={overlayOpacity}
              onChange={(e) => setOverlayOpacity(Number(e.target.value))}
              aria-label="Intensitas gradasi gelap"
              className="studio-range w-full"
            />
          </div>
        </div>
      )}
    </div>
  );

  const contentSection = (
    <div className="space-y-3.5 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[12px] font-semibold uppercase tracking-wider text-[#6B7280]">
          Konten Slide {pad2(safeActiveIndex + 1)}
        </h2>
        <span className="tabular-nums text-[12px] text-[#6B7280] md:text-[11.5px]">
          {activeWordCount} kata
        </span>
      </div>

      {/* Gaya Ukuran Teks */}
      <div>
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-medium text-[#374151] md:text-[11.5px]">
            Gaya Teks
          </span>
          <button
            type="button"
            onClick={() =>
              applyLayoutToAllSlides({ textScaleMode: effectiveScaleMode })
            }
            className="min-h-[36px] text-[12px] font-medium text-[#2563EB] hover:underline md:min-h-0 md:text-[11px]"
          >
            Terapkan ke semua
          </button>
        </div>
        <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-[#F3F4F6] p-1">
          {(
            [
              { id: 'large', label: 'Besar' },
              { id: 'large-small', label: 'Besar + Kecil' },
              { id: 'small', label: 'Kecil' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => updateActiveSlide({ textScaleMode: item.id })}
              className={`min-h-[44px] rounded-md px-1 text-[12px] font-medium transition-colors md:min-h-0 md:py-1 md:text-[11.5px] ${
                effectiveScaleMode === item.id
                  ? 'bg-white text-[#111827]'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Teks Utama */}
      <div>
        <label
          htmlFor="carousel-main-text"
          className="block text-[12px] font-medium text-[#374151] md:text-[11.5px]"
        >
          Teks Utama
        </label>
        <textarea
          id="carousel-main-text"
          rows={4}
          value={activeSlide?.text ?? ''}
          onChange={(e) => updateActiveSlide({ text: e.target.value })}
          placeholder="Tulis teks utama atau kutipan slide di sini..."
          className="mt-1.5 w-full resize-y rounded-lg border border-[#E5E7EB] bg-white px-3 py-2.5 text-base leading-relaxed text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 md:py-2 md:text-[13px]"
        />
      </div>

      {/* Sub Judul */}
      <div>
        <label
          htmlFor="carousel-subtitle"
          className="block text-[12px] font-medium text-[#374151] md:text-[11.5px]"
        >
          Sub Judul{' '}
          <span className="font-normal text-[#9CA3AF]">(Opsional)</span>
        </label>
        <input
          id="carousel-subtitle"
          type="text"
          value={activeSlide?.subtitle ?? ''}
          onChange={(e) => updateActiveSlide({ subtitle: e.target.value })}
          placeholder="Misal: Saager Dilawri, owner of Neighbour"
          className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-base text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 md:min-h-0 md:py-1.5 md:text-[12.5px]"
        />
      </div>

      {theme === 'archive-editorial' && (
        <div>
          <label
            htmlFor="carousel-highlight-quote"
            className="block text-[12px] font-medium text-[#374151] md:text-[11.5px]"
          >
            Quote Sorotan{' '}
            <span className="font-normal text-[#9CA3AF]">
              (Bar Oranye #FF3B00 · Opsional)
            </span>
          </label>
          <input
            id="carousel-highlight-quote"
            type="text"
            value={activeSlide?.highlightQuote ?? ''}
            onChange={(e) =>
              updateActiveSlide({ highlightQuote: e.target.value })
            }
            placeholder="Misal: History over hype."
            className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-base text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 md:min-h-0 md:py-1.5 md:text-[12.5px]"
          />
        </div>
      )}

      <div>
        <label
          htmlFor="carousel-pillar-label"
          className="block text-[12px] font-medium text-[#374151] md:text-[11.5px]"
        >
          Label Footer / Tag
        </label>
        <input
          id="carousel-pillar-label"
          type="text"
          value={pillarLabel}
          onChange={(e) => setPillarLabel(e.target.value)}
          placeholder="HOT TAKE"
          className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-base text-[#111827] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 md:min-h-0 md:py-1.5 md:text-[12.5px]"
        />
      </div>
    </div>
  );

  const layoutAndVisibilitySection = (
    <div className="space-y-4 p-4">
      {/* Posisi Vertikal */}
      <div>
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-medium text-[#374151] md:text-[11.5px]">
            Posisi Teks
          </span>
          <button
            type="button"
            onClick={() =>
              applyLayoutToAllSlides({ textPosition: effectivePosition })
            }
            className="min-h-[36px] text-[12px] font-medium text-[#2563EB] hover:underline md:min-h-0 md:text-[11px]"
          >
            Terapkan ke semua
          </button>
        </div>
        <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-[#F3F4F6] p-1">
          {(
            [
              { id: 'top', label: 'Atas' },
              { id: 'center', label: 'Tengah' },
              { id: 'bottom', label: 'Bawah' },
            ] as const
          ).map((pos) => (
            <button
              key={pos.id}
              type="button"
              onClick={() => updateActiveSlide({ textPosition: pos.id })}
              className={`min-h-[44px] rounded-md py-1 text-[12px] font-medium transition-colors md:min-h-0 md:text-[11.5px] ${
                effectivePosition === pos.id
                  ? 'bg-white text-[#111827]'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              {pos.label}
            </button>
          ))}
        </div>
      </div>

      {/* Perataan Paragraf */}
      <div>
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-medium text-[#374151] md:text-[11.5px]">
            Rata Paragraf
          </span>
          <button
            type="button"
            onClick={() =>
              applyLayoutToAllSlides({ textAlign: effectiveAlign })
            }
            className="min-h-[36px] text-[12px] font-medium text-[#2563EB] hover:underline md:min-h-0 md:text-[11px]"
          >
            Terapkan ke semua
          </button>
        </div>
        <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-[#F3F4F6] p-1">
          {(
            [
              { id: 'left', label: 'Kiri', Icon: AlignLeft },
              { id: 'center', label: 'Tengah', Icon: AlignCenter },
              { id: 'right', label: 'Kanan', Icon: AlignRight },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => updateActiveSlide({ textAlign: id })}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md py-1 text-[12px] font-medium transition-colors md:min-h-0 md:text-[11.5px] ${
                effectiveAlign === id
                  ? 'bg-white text-[#111827]'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Elemen Tampil (Visibilitas) */}
      <div className="space-y-2.5 border-t border-[#F3F4F6] pt-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[12px] font-semibold uppercase tracking-wider text-[#6B7280]">
            Elemen Tampil
          </h2>
          <button
            type="button"
            onClick={toggleAllVisibility}
            className="inline-flex min-h-[36px] items-center gap-1 text-[12px] font-medium text-[#2563EB] hover:underline md:min-h-0 md:text-[11.5px]"
          >
            {anyVisible ? (
              <>
                <EyeOff className="h-3 w-3" />
                Sembunyikan Semua
              </>
            ) : (
              <>
                <Eye className="h-3 w-3" />
                Tampilkan Semua
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { key: 'showLogo', label: 'Logo (GONZOMAGZ)' },
              { key: 'showSlideNumber', label: 'Nomor Laman' },
              { key: 'showFooterTag', label: 'Tag / Label Footer' },
              { key: 'showSwipeCue', label: 'Petunjuk Swipe' },
              { key: 'showDividers', label: 'Garis Pemisah' },
            ] as const
          ).map((entry) => {
            const active = visibility[entry.key];
            return (
              <button
                key={entry.key}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  setVisibility((prev) => ({
                    ...prev,
                    [entry.key]: !prev[entry.key],
                  }))
                }
                className={`flex min-h-[44px] items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[12px] font-medium transition-colors md:min-h-0 md:text-[11.5px] ${
                  active
                    ? 'border-[#111827] bg-[#F9FAFB] text-[#111827]'
                    : 'border-[#E5E7EB] bg-white text-[#9CA3AF] hover:text-[#4B5563]'
                }`}
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    active ? 'bg-[#111827]' : 'bg-[#D1D5DB]'
                  }`}
                />
                <span className="truncate">{entry.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  const mediaSection = (
    <div className="space-y-3 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[12px] font-semibold uppercase tracking-wider text-[#6B7280]">
          Foto Slide {pad2(safeActiveIndex + 1)}
        </h2>
        {activeSlide?.photo && (
          <button
            type="button"
            onClick={() =>
              handleUpdatePhotoTransform({
                zoom: 1,
                offsetX: 0,
                offsetY: 0,
              })
            }
            className="inline-flex min-h-[36px] items-center gap-1 text-[12px] font-medium text-[#2563EB] hover:underline md:min-h-0 md:text-[11.5px]"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Posisi
          </button>
        )}
      </div>

      {!activeSlide?.photo ? (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingPhoto(true);
          }}
          onDragLeave={() => setIsDraggingPhoto(false)}
          onDrop={handleDropImage}
          className="flex min-h-[110px] w-full flex-col items-center justify-center rounded-lg border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-4 py-5 text-center transition-colors hover:border-[#9CA3AF] hover:bg-[#F3F4F6]/60"
        >
          <Upload className="h-5 w-5 text-[#6B7280] md:h-4 md:w-4" />
          <span className="mt-1.5 text-[13px] font-medium text-[#111827] md:text-[12.5px]">
            Unggah atau drag-and-drop foto
          </span>
          <span className="mt-0.5 text-[11.5px] text-[#6B7280] md:text-[11px]">
            JPG, PNG, atau WEBP dari perangkat
          </span>
        </button>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-2">
            <span className="truncate text-[12.5px] font-medium text-[#111827] md:text-[12px]">
              {activeSlide.photo.fileName}
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] rounded-md border border-[#E5E7EB] bg-white px-3 text-[12px] font-medium text-[#374151] hover:bg-[#F3F4F6] md:min-h-0 md:px-2 md:py-0.5 md:text-[11px]"
              >
                Ganti
              </button>
              <button
                type="button"
                onClick={handleRemovePhoto}
                className="min-h-[44px] rounded-md border border-[#FECACA] bg-white px-3 text-[12px] font-medium text-[#DC2626] hover:bg-[#FEF2F2] md:min-h-0 md:px-2 md:py-0.5 md:text-[11px]"
              >
                Hapus
              </button>
            </div>
          </div>

          {/* Zoom Slider */}
          <div>
            <div className="flex items-center justify-between text-[12px] md:text-[11.5px]">
              <span className="font-medium text-[#374151]">Zoom</span>
              <span className="tabular-nums text-[#6B7280]">
                {Math.round(activeSlide.photo.zoom * 100)}%
              </span>
            </div>
            <div className="flex min-h-[44px] items-center md:min-h-0 md:pt-2">
              <input
                type="range"
                min={1}
                max={2.5}
                step={0.05}
                value={activeSlide.photo.zoom}
                onChange={(e) =>
                  handleUpdatePhotoTransform({
                    zoom: Number(e.target.value),
                  })
                }
                aria-label="Zoom foto"
                className="studio-range w-full"
              />
            </div>
          </div>

          {/* Horizontal Position Slider */}
          <div>
            <div className="flex items-center justify-between text-[12px] md:text-[11.5px]">
              <span className="font-medium text-[#374151]">Posisi X</span>
              <span className="tabular-nums text-[#6B7280]">
                {activeSlide.photo.offsetX > 0
                  ? `+${activeSlide.photo.offsetX}%`
                  : `${activeSlide.photo.offsetX}%`}
              </span>
            </div>
            <div className="flex min-h-[44px] items-center md:min-h-0 md:pt-2">
              <input
                type="range"
                min={-50}
                max={50}
                step={1}
                value={activeSlide.photo.offsetX}
                onChange={(e) =>
                  handleUpdatePhotoTransform({
                    offsetX: Number(e.target.value),
                  })
                }
                aria-label="Posisi horizontal foto"
                className="studio-range w-full"
              />
            </div>
          </div>

          {/* Vertical Position Slider */}
          <div>
            <div className="flex items-center justify-between text-[12px] md:text-[11.5px]">
              <span className="font-medium text-[#374151]">Posisi Y</span>
              <span className="tabular-nums text-[#6B7280]">
                {activeSlide.photo.offsetY > 0
                  ? `+${activeSlide.photo.offsetY}%`
                  : `${activeSlide.photo.offsetY}%`}
              </span>
            </div>
            <div className="flex min-h-[44px] items-center md:min-h-0 md:pt-2">
              <input
                type="range"
                min={-50}
                max={50}
                step={1}
                value={activeSlide.photo.offsetY}
                onChange={(e) =>
                  handleUpdatePhotoTransform({
                    offsetY: Number(e.target.value),
                  })
                }
                aria-label="Posisi vertikal foto"
                className="studio-range w-full"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 md:space-y-5">
      {/* Shared hidden photo file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) attachPhotoFile(file);
          e.target.value = '';
        }}
      />

      {/* Mobile Sticky Compact Header (< 768px) */}
      <div className="sticky top-14 z-20 -mx-4 border-b border-[#E5E7EB] bg-white px-4 py-2.5 md:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <select
              aria-label="Pilih tema visual cepat"
              value={theme}
              onChange={(e) => setTheme(e.target.value as CarouselThemeId)}
              className="min-h-[44px] w-full rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 text-base font-medium text-[#111827] focus:border-[#2563EB] focus:outline-none"
            >
              {THEME_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setMobileExportMenuOpen((prev) => !prev)}
              disabled={exportState.mode !== null}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 text-[13px] font-medium text-white transition-colors hover:bg-[#1F2937] disabled:opacity-60"
            >
              {exportState.mode ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {exportState.mode === 'zip'
                      ? exportState.progressLabel
                      : '...'}
                  </span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  <span>Export</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>

            {mobileExportMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-56 rounded-xl border border-[#E5E7EB] bg-white p-1.5 shadow-sm">
                <button
                  type="button"
                  onClick={handleDownloadSingle}
                  className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left text-[13px] font-medium text-[#111827] hover:bg-[#F3F4F6]"
                >
                  <Download className="h-4 w-4 text-[#4B5563]" />
                  Download Slide Ini (1080px)
                </button>
                <button
                  type="button"
                  onClick={handleDownloadAllZip}
                  className="flex min-h-[44px] w-full items-center gap-2 rounded-lg px-3 text-left text-[13px] font-medium text-[#111827] hover:bg-[#F3F4F6]"
                >
                  <FolderArchive className="h-4 w-4 text-[#4B5563]" />
                  Download Semua PNG (ZIP)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Desktop Page Title (>= 768px) */}
      <div className="hidden flex-col gap-1 md:flex sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[#111827]">
            Carousel Studio
          </h1>
          <p className="mt-0.5 text-[13px] text-[#6B7280]">
            Render teks slide menjadi gambar Instagram rasio 4:5 (1080×1350 px) siap unduh.
          </p>
        </div>
        <span className="tabular-nums inline-flex w-fit items-center rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#4B5563]">
          {CANVAS_WIDTH} × {CANVAS_HEIGHT} px · 4:5
        </span>
      </div>

      {/* Desktop Sync & Export Toolbar (>= 768px) */}
      <div className="hidden flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-white p-3.5 md:flex lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
          <label
            htmlFor="carousel-source"
            className="shrink-0 text-[12.5px] font-medium text-[#374151]"
          >
            Sumber Konten
          </label>
          {sourceDropdown('carousel-source')}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadSingle}
            disabled={exportState.mode !== null}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#111827] transition-colors hover:bg-[#F3F4F6] disabled:opacity-60"
          >
            {exportState.mode === 'single' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Download Slide Ini
          </button>

          <button
            type="button"
            onClick={handleDownloadAllZip}
            disabled={exportState.mode !== null}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-1.5 text-[12.5px] font-medium text-white transition-colors hover:bg-[#1F2937] disabled:opacity-60"
          >
            {exportState.mode === 'zip' ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span className="tabular-nums">
                  Mengekspor {exportState.progressLabel}...
                </span>
              </>
            ) : (
              <>
                <FolderArchive className="h-3.5 w-3.5" />
                Download Semua PNG (ZIP)
              </>
            )}
          </button>
        </div>
      </div>

      {exportError && (
        <div
          role="alert"
          className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[12.5px] text-[#B91C1C]"
        >
          {exportError}
        </div>
      )}

      {/* Main Responsive Studio Workspace */}
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[minmax(0,1fr)_320px] md:gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Left/Upper Stage: Live Canvas Preview + Slide Navigation */}
        <div className="space-y-3.5">
          {/* Artboard Stage */}
          <div className="flex flex-col items-center rounded-xl border border-[#E5E7EB] bg-[#EFEFF2]/70 p-3 sm:p-5">
            <div
              onTouchStart={handleCanvasTouchStart}
              onTouchEnd={handleCanvasTouchEnd}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingPhoto(true);
              }}
              onDragLeave={() => setIsDraggingPhoto(false)}
              onDrop={handleDropImage}
              className={`relative w-full max-w-[360px] touch-pan-y overflow-hidden rounded-lg border transition-colors md:max-w-[400px] ${
                isDraggingPhoto
                  ? 'border-[#2563EB] ring-2 ring-[#2563EB]/25'
                  : 'border-[#E5E7EB]'
              }`}
            >
              <canvas
                ref={canvasRef}
                width={CANVAS_WIDTH}
                height={CANVAS_HEIGHT}
                className="block aspect-[4/5] w-full bg-white"
              />
              {isDraggingPhoto && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#111827]/45 text-[13px] font-medium text-white">
                  Lepas foto untuk dipasang ke Slide {pad2(safeActiveIndex + 1)}
                </div>
              )}
            </div>

            {/* Mobile Tap Slide Switcher Pills (< 768px) */}
            <div className="mt-3 w-full md:hidden">
              <div className="studio-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
                {slides.map((slide, idx) => {
                  const isActive = idx === safeActiveIndex;
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      onClick={() => setActiveIndex(idx)}
                      className={`tabular-nums inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-3.5 text-[13px] font-medium transition-colors ${
                        isActive
                          ? 'border-[#111827] bg-[#111827] text-white'
                          : 'border-[#E5E7EB] bg-white text-[#374151]'
                      }`}
                    >
                      <span>Slide {idx + 1}</span>
                      {slide.photo && (
                        <ImageIcon
                          className={`h-3.5 w-3.5 ${
                            isActive ? 'text-white/80' : 'text-[#6B7280]'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
                {slides.length < 7 && (
                  <button
                    type="button"
                    onClick={handleAddSlide}
                    aria-label="Tambah Slide"
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg border border-dashed border-[#D1D5DB] bg-white px-3 text-[13px] font-medium text-[#2563EB]"
                  >
                    <Plus className="h-4 w-4" />
                    Slide
                  </button>
                )}
              </div>
            </div>

            {/* Desktop Slide Switcher Controls (>= 768px) */}
            <div className="mt-4 hidden items-center gap-2 rounded-lg border border-[#E5E7EB] bg-white px-2 py-1 md:flex">
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((prev) => Math.max(0, prev - 1))
                }
                disabled={safeActiveIndex === 0}
                className="rounded-md p-1 text-[#4B5563] transition-colors hover:bg-[#F3F4F6] disabled:opacity-40"
                aria-label="Slide sebelumnya"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="tabular-nums px-2 text-[12.5px] font-medium text-[#111827]">
                Slide {pad2(safeActiveIndex + 1)} / {pad2(slides.length)}
              </span>
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((prev) =>
                    Math.min(slides.length - 1, prev + 1)
                  )
                }
                disabled={safeActiveIndex === slides.length - 1}
                className="rounded-md p-1 text-[#4B5563] transition-colors hover:bg-[#F3F4F6] disabled:opacity-40"
                aria-label="Slide berikutnya"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Desktop Slide Filmstrip (>= 768px) */}
          <div className="hidden rounded-xl border border-[#E5E7EB] bg-white p-3 md:block">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[11.5px] font-medium text-[#6B7280]">
                Urutan Slide ({slides.length}/7)
              </span>
              {slides.length < 7 && (
                <button
                  type="button"
                  onClick={handleAddSlide}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#2563EB] hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah Slide
                </button>
              )}
            </div>

            <div className="studio-scrollbar flex gap-2 overflow-x-auto pb-1">
              {slides.map((slide, idx) => {
                const isActive = idx === safeActiveIndex;
                return (
                  <div
                    key={slide.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveIndex(idx)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveIndex(idx);
                      }
                    }}
                    className={`group relative flex w-36 shrink-0 cursor-pointer flex-col justify-between rounded-lg border p-2.5 text-left transition-colors ${
                      isActive
                        ? 'border-[#2563EB] bg-[#EFF6FF]/60'
                        : 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB] hover:bg-[#F9FAFB]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`tabular-nums text-[11px] font-semibold ${
                          isActive ? 'text-[#2563EB]' : 'text-[#4B5563]'
                        }`}
                      >
                        {pad2(idx + 1)}
                      </span>
                      <div className="flex items-center gap-1">
                        {slide.photo && (
                          <ImageIcon className="h-3 w-3 text-[#6B7280]" />
                        )}
                        {slides.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveSlide(idx);
                            }}
                            aria-label={`Hapus Slide ${idx + 1}`}
                            className="rounded p-0.5 text-[#9CA3AF] opacity-0 transition-opacity hover:bg-[#FEF2F2] hover:text-[#DC2626] group-hover:opacity-100"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-snug text-[#374151]">
                      {slide.text.trim() || 'Slide kosong...'}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Mobile Tabbed Inspector (< 768px) */}
        <section
          aria-label="Kontrol Editor Mobile"
          className="rounded-xl border border-[#E5E7EB] bg-white md:hidden"
        >
          <div
            role="tablist"
            aria-label="Tab Properti Slide"
            className="grid grid-cols-4 gap-1 border-b border-[#E5E7EB] bg-[#F9FAFB] p-1.5"
          >
            {(
              [
                { id: 'style', label: 'Style', Icon: Palette },
                { id: 'content', label: 'Content', Icon: Type },
                { id: 'media', label: 'Media', Icon: ImageIcon },
                { id: 'layout', label: 'Layout', Icon: Sliders },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = mobileTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMobileTab(id)}
                  className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg text-[11.5px] font-medium transition-colors ${
                    active
                      ? 'border border-[#E5E7EB] bg-white text-[#111827]'
                      : 'border border-transparent text-[#6B7280]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {mobileTab === 'style' && styleSection}
          {mobileTab === 'content' && (
            <div>
              {contentSection}
              {slides.length > 1 && (
                <div className="border-t border-[#E5E7EB] px-4 py-3">
                  <button
                    type="button"
                    onClick={() => handleRemoveSlide(safeActiveIndex)}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#FECACA] bg-white text-[13px] font-medium text-[#DC2626] hover:bg-[#FEF2F2]"
                  >
                    <Trash2 className="h-4 w-4" />
                    Hapus Slide {safeActiveIndex + 1}
                  </button>
                </div>
              )}
            </div>
          )}
          {mobileTab === 'media' && mediaSection}
          {mobileTab === 'layout' && layoutAndVisibilitySection}
        </section>

        {/* Desktop Right Column Property Inspector (>= 768px) */}
        <aside
          aria-label="Inspektor Properti Slide"
          className="hidden divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white md:block md:sticky md:top-6"
        >
          {styleSection}
          {contentSection}
          {layoutAndVisibilitySection}
          {mediaSection}
        </aside>
      </div>
    </div>
  );
}
