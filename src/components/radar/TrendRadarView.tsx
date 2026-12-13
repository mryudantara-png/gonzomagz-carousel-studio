'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  ExternalLink,
  EyeOff,
  Loader2,
  Radar,
  RefreshCw,
  RotateCcw,
  Rss,
} from 'lucide-react';
import {
  DEFAULT_RADAR_SOURCES,
  RADAR_CACHE_STORAGE_KEY,
  RADAR_DISMISSED_STORAGE_KEY,
  RADAR_PILLARS,
  RADAR_SOURCES_STORAGE_KEY,
  SCRIPT_DRAFT_SESSION_KEY,
} from '@/lib/radar/defaultSources';
import type {
  RadarCacheData,
  RadarPillar,
  RadarSource,
  ScriptStudioDraft,
  TrendCard,
} from '@/types/radar';
import { ManageSourcesModal } from './ManageSourcesModal';

type PillarFilter = 'Semua' | RadarPillar;
type TimeFilter = 'today' | '7days';

function formatRefreshTimestamp(iso: string | null): string {
  if (!iso) return 'Belum pernah di-refresh';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Belum pernah di-refresh';

  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  const day = date.getDate();
  const month = months[date.getMonth()];
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${month}, ${hh}:${mm}`;
}

function isSameLocalDay(iso: string, refDate: Date): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === refDate.getFullYear() &&
    d.getMonth() === refDate.getMonth() &&
    d.getDate() === refDate.getDate()
  );
}

function isWithinDays(iso: string, days: number, refDate: Date): boolean {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return false;
  const diffMs = refDate.getTime() - ts;
  return diffMs <= days * 24 * 60 * 60 * 1000;
}

function mergeTrendsByUrl(primary: TrendCard[], secondary: TrendCard[]): TrendCard[] {
  const seen = new Set<string>();
  const result: TrendCard[] = [];

  for (const item of [...primary, ...secondary]) {
    const key = item.sourceUrl || item.id;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result.slice(0, 24);
}

export function TrendRadarView() {
  const router = useRouter();

  const [sources, setSources] = useState<RadarSource[]>(DEFAULT_RADAR_SOURCES);
  const [cache, setCache] = useState<RadarCacheData>({
    trends: [],
    processedUrls: [],
    lastRefreshedAt: null,
  });
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const [pillarFilter, setPillarFilter] = useState<PillarFilter>('Semua');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('7days');

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sourcesModalOpen, setSourcesModalOpen] = useState(false);

  useEffect(() => {
    let active = true;

    // 1. Hydrate localStorage state immediately
    let localCache: RadarCacheData = {
      trends: [],
      processedUrls: [],
      lastRefreshedAt: null,
    };

    try {
      const savedSources = window.localStorage.getItem(RADAR_SOURCES_STORAGE_KEY);
      if (savedSources) {
        const parsed = JSON.parse(savedSources);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSources(parsed as RadarSource[]);
        }
      }

      const savedCache = window.localStorage.getItem(RADAR_CACHE_STORAGE_KEY);
      if (savedCache) {
        const parsed = JSON.parse(savedCache) as RadarCacheData;
        if (parsed && Array.isArray(parsed.trends)) {
          localCache = parsed;
          setCache(parsed);
        }
      }

      const savedDismissed = window.localStorage.getItem(
        RADAR_DISMISSED_STORAGE_KEY
      );
      if (savedDismissed) {
        const parsed = JSON.parse(savedDismissed);
        if (Array.isArray(parsed)) {
          setDismissedIds(parsed as string[]);
        }
      }
    } catch {
      // Ignore invalid localStorage
    } finally {
      setHydrated(true);
    }

    // 2. Sync cache-only GET /api/radar (never invokes Gemini on page load)
    fetch('/api/radar')
      .then((res) => (res.ok ? res.json() : null))
      .then((serverCache: RadarCacheData | null) => {
        if (!active || !serverCache || !Array.isArray(serverCache.trends)) return;

        const merged: RadarCacheData = {
          trends: mergeTrendsByUrl(serverCache.trends, localCache.trends),
          processedUrls: Array.from(
            new Set([
              ...(serverCache.processedUrls ?? []),
              ...(localCache.processedUrls ?? []),
            ])
          ).slice(0, 500),
          lastRefreshedAt:
            serverCache.lastRefreshedAt ?? localCache.lastRefreshedAt,
          stats: serverCache.stats ?? localCache.stats,
        };

        setCache(merged);
        try {
          window.localStorage.setItem(
            RADAR_CACHE_STORAGE_KEY,
            JSON.stringify(merged)
          );
        } catch {
          // Ignore quota error
        }
      })
      .catch(() => {
        // Ignore silent background cache sync failure
      });

    return () => {
      active = false;
    };
  }, []);

  const handleUpdateSources = (nextSources: RadarSource[]) => {
    setSources(nextSources);
    try {
      window.localStorage.setItem(
        RADAR_SOURCES_STORAGE_KEY,
        JSON.stringify(nextSources)
      );
    } catch {
      // Ignore storage error
    }
  };

  const handleRefreshRadar = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setErrorMessage(null);
    setStatusNote(null);

    try {
      const response = await fetch('/api/radar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sources,
          clientProcessedUrls: cache.processedUrls,
        }),
      });

      const data = (await response.json()) as RadarCacheData & {
        newlyAddedCount?: number;
        upToDate?: boolean;
        message?: string;
        error?: string;
      };

      if (!response.ok || data.error) {
        setErrorMessage(data.error || 'Gagal memperbarui Trend Radar.');
        return;
      }

      const nextCache: RadarCacheData = {
        trends: mergeTrendsByUrl(data.trends ?? [], cache.trends),
        processedUrls: data.processedUrls ?? cache.processedUrls,
        lastRefreshedAt: data.lastRefreshedAt ?? new Date().toISOString(),
        stats: data.stats,
      };

      setCache(nextCache);
      try {
        window.localStorage.setItem(
          RADAR_CACHE_STORAGE_KEY,
          JSON.stringify(nextCache)
        );
      } catch {
        // Ignore storage error
      }

      if (data.upToDate) {
        setStatusNote(
          data.message ||
            'Semua berita terbaru sudah teranalisis (0 token terpakai).'
        );
      } else {
        setStatusNote(
          `${data.newlyAddedCount ?? 0} kartu tren baru ditambahkan dari ${data.stats?.newItemsSentToAi ?? 0} item segar.`
        );
      }
    } catch {
      setErrorMessage('Tidak dapat terhubung ke server saat me-refresh radar.');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleDismissTrend = (id: string) => {
    const next = Array.from(new Set([...dismissedIds, id]));
    setDismissedIds(next);
    try {
      window.localStorage.setItem(
        RADAR_DISMISSED_STORAGE_KEY,
        JSON.stringify(next)
      );
    } catch {
      // Ignore storage error
    }
  };

  const handleRestoreDismissed = () => {
    setDismissedIds([]);
    try {
      window.localStorage.removeItem(RADAR_DISMISSED_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
  };

  const handleUseTopic = (trend: TrendCard) => {
    const draft: ScriptStudioDraft = {
      title: trend.title,
      pillar: trend.pillar,
      summary: trend.summary,
      gonzoAngle: trend.gonzoAngle,
      recommendedFormat: trend.recommendedFormat,
      sourceUrl: trend.sourceUrl,
      sourceTitle: trend.sourceTitle,
    };

    try {
      window.sessionStorage.setItem(
        SCRIPT_DRAFT_SESSION_KEY,
        JSON.stringify(draft)
      );
    } catch {
      // Ignore sessionStorage error
    }

    router.push('/script-studio?from=radar');
  };

  const dismissedSet = useMemo(() => new Set(dismissedIds), [dismissedIds]);

  const visibleTrends = useMemo(() => {
    const now = new Date();
    return cache.trends.filter((trend) => {
      if (dismissedSet.has(trend.id)) return false;
      if (pillarFilter !== 'Semua' && trend.pillar !== pillarFilter) {
        return false;
      }
      if (timeFilter === 'today') {
        return isSameLocalDay(trend.createdAt, now);
      }
      return isWithinDays(trend.createdAt, 7, now);
    });
  }, [cache.trends, dismissedSet, pillarFilter, timeFilter]);

  const hiddenCount = useMemo(
    () => cache.trends.filter((t) => dismissedSet.has(t.id)).length,
    [cache.trends, dismissedSet]
  );

  const activeSourceCount = sources.filter((s) => s.enabled).length;

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[#111827]">
            Trend Radar
          </h1>
          <p className="mt-0.5 text-[13px] text-[#6B7280]">
            Kurasi sinyal awal fashion, lari, musik, dan kultur pop dari RSS & YouTube.{' '}
            <span className="tabular-nums text-[#4B5563]">
              · Terakhir refresh: {formatRefreshTimestamp(cache.lastRefreshedAt)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSourcesModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-[12.5px] font-medium text-[#374151] transition-colors hover:bg-[#F3F4F6]"
          >
            <Rss className="h-3.5 w-3.5 text-[#6B7280]" />
            Kelola Sumber RSS
            <span className="tabular-nums rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[11px] text-[#4B5563]">
              {activeSourceCount}
            </span>
          </button>

          <button
            type="button"
            onClick={handleRefreshRadar}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-2 text-[12.5px] font-medium text-white transition-colors hover:bg-[#1F2937] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isRefreshing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Memindai Radar...
              </>
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh Radar
              </>
            )}
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Pillar Filters */}
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter Pilar Tren"
        >
          <button
            type="button"
            onClick={() => setPillarFilter('Semua')}
            className={`rounded-lg border px-2.5 py-1 text-[12px] font-medium transition-colors ${
              pillarFilter === 'Semua'
                ? 'border-[#111827] bg-[#111827] text-white'
                : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]'
            }`}
          >
            Semua
          </button>
          {RADAR_PILLARS.map((pillar) => {
            const active = pillarFilter === pillar;
            return (
              <button
                key={pillar}
                type="button"
                onClick={() => setPillarFilter(pillar)}
                className={`rounded-lg border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                  active
                    ? 'border-[#111827] bg-[#111827] text-white'
                    : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]'
                }`}
              >
                {pillar}
              </button>
            );
          })}
        </div>

        {/* Time Filter Segmented Control */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div
            role="radiogroup"
            aria-label="Filter Waktu"
            className="grid grid-cols-2 gap-1 rounded-lg bg-[#F3F4F6] p-0.5"
          >
            <button
              type="button"
              role="radio"
              aria-checked={timeFilter === 'today'}
              onClick={() => setTimeFilter('today')}
              className={`rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
                timeFilter === 'today'
                  ? 'bg-white text-[#111827]'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              Hari Ini
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={timeFilter === '7days'}
              onClick={() => setTimeFilter('7days')}
              className={`tabular-nums rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors ${
                timeFilter === '7days'
                  ? 'bg-white text-[#111827]'
                  : 'text-[#6B7280] hover:text-[#111827]'
              }`}
            >
              7 Hari Terakhir
            </button>
          </div>
        </div>
      </div>

      {/* Feedback banners */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[12.5px] text-[#B91C1C]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {statusNote && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2.5 text-[12.5px] text-[#1E40AF]">
          <span>{statusNote}</span>
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={handleRestoreDismissed}
              className="inline-flex items-center gap-1 font-medium text-[#2563EB] hover:underline"
            >
              <RotateCcw className="h-3 w-3" />
              Pulihkan {hiddenCount} diabaikan
            </button>
          )}
        </div>
      )}

      {!statusNote && hiddenCount > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleRestoreDismissed}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[#2563EB] hover:underline"
          >
            <RotateCcw className="h-3 w-3" />
            Pulihkan {hiddenCount} kartu yang diabaikan
          </button>
        </div>
      )}

      {/* Main Content */}
      {!hydrated ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-60 animate-pulse rounded-xl border border-[#E5E7EB] bg-white"
            />
          ))}
        </div>
      ) : visibleTrends.length === 0 ? (
        <div className="flex min-h-[340px] flex-col items-center justify-center rounded-xl border border-dashed border-[#D1D5DB] bg-white px-6 py-12 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E5E7EB] bg-[#F7F8FA] text-[#4B5563]">
            <Radar className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <h2 className="mt-3.5 text-[14.5px] font-semibold text-[#111827]">
            {cache.trends.length === 0
              ? 'Belum Ada Sinyal Tren Tersimpan'
              : 'Tidak Ada Tren yang Cocok dengan Filter'}
          </h2>
          <p className="mt-1 max-w-md text-[13px] leading-relaxed text-[#6B7280]">
            {cache.trends.length === 0
              ? 'Membuka halaman ini tidak memanggil Gemini API secara otomatis agar hemat token. Tekan "Refresh Radar" untuk memindai sumber RSS & YouTube.'
              : 'Coba ubah filter pilar, ganti rentang waktu ke 7 Hari Terakhir, atau pulihkan kartu yang diabaikan.'}
          </p>
          {cache.trends.length === 0 && (
            <button
              type="button"
              onClick={handleRefreshRadar}
              disabled={isRefreshing}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#1F2937] disabled:opacity-60"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Pindai Sumber Sekarang
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleTrends.map((trend) => {
            const isPeaking = trend.momentum === 'Peaking';
            const momentumBadgeClass = isPeaking
              ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
              : 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]';

            return (
              <article
                key={trend.id}
                className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5"
              >
                <div>
                  {/* Badges row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${momentumBadgeClass}`}
                      >
                        {trend.momentum}
                      </span>
                      <span className="rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 text-[11px] font-medium text-[#4B5563]">
                        {trend.pillar}
                      </span>
                    </div>

                    <span className="text-[11px] font-medium text-[#6B7280]">
                      {trend.recommendedFormat}
                    </span>
                  </div>

                  {/* Title & Summary */}
                  <h2 className="mt-3 text-[15.5px] font-semibold leading-snug text-[#111827]">
                    {trend.title}
                  </h2>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#4B5563]">
                    {trend.summary}
                  </p>

                  {/* Sudut Pandang Gonzomagz highlight box */}
                  <div className="mt-3.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                      Sudut Pandang Gonzomagz
                    </span>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-[#111827]">
                      {trend.gonzoAngle}
                    </p>
                  </div>
                </div>

                {/* Source & Actions */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F3F4F6] pt-3.5">
                  {trend.sourceUrl ? (
                    <a
                      href={trend.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-[220px] items-center gap-1 text-[12px] font-medium text-[#2563EB] hover:underline"
                    >
                      <span className="truncate">{trend.sourceTitle}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ) : (
                    <span className="text-[12px] text-[#6B7280]">
                      {trend.sourceTitle}
                    </span>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDismissTrend(trend.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      Abaikan
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUseTopic(trend)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#1F2937]"
                    >
                      Gunakan Topik Ini
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Manage RSS Sources Modal */}
      <ManageSourcesModal
        isOpen={sourcesModalOpen}
        sources={sources}
        onClose={() => setSourcesModalOpen(false)}
        onUpdateSources={handleUpdateSources}
      />
    </div>
  );
}
