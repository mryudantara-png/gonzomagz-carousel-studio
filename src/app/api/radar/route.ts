import { NextRequest, NextResponse } from 'next/server';
import { DEFAULT_RADAR_SOURCES, RADAR_PILLARS } from '@/lib/radar/defaultSources';
import { readRadarCache, writeRadarCache } from '@/lib/radar/radarCache';
import { fetchFreshFeedItems, type ParsedFeedItem } from '@/lib/radar/rssParser';
import type {
  RadarCacheData,
  RadarMomentum,
  RadarPillar,
  RadarSource,
  TrendCard,
} from '@/types/radar';

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
];

const MAX_CACHED_TRENDS = 24;
const MAX_PROCESSED_URLS = 500;

const RADAR_SYSTEM_PROMPT = `Kamu adalah Kurator Tren & Editor Strategi untuk Gonzomagz, media independen Indonesia yang membahas fashion/streetwear/footwear, running culture, musik/konser, dan fenomena pop culture.

TUGASMU:
Dari daftar maksimal 35 item berita/video terbaru, pilih dan rangkum TEPAT hingga Top 6 tren paling relevan dan potensial untuk audiens Gonzomagz.

ATURAN KURASI & PENULISAN:
- pillar HARUS salah satu dari: "Fashion & Footwear", "Running Culture", "Musik & Konser", "Pop Culture".
- momentum HARUS salah satu dari: "Early Wave" (sinyal awal yang baru mulai dibicarakan skena/komunitas) atau "Peaking" (ramai diperbincangkan saat ini).
- title: Judul tren ringkas, tajam, dan observasional dalam Bahasa Indonesia (maksimal 12 kata).
- summary: Ringkasan faktual 1–2 kalimat padat dalam Bahasa Indonesia rapi tanpa diksi AI-slop.
- gonzoAngle: Sudut pandang khas Gonzomagz yang membaca dinamika budaya pop, psikologi audiens, atau bisnis di balik layar (1–2 kalimat tajam).
- recommendedFormat: Salah satu format yang paling pas, misal "Carousel 5 Slide · Hot Take", "Video Pendek · Event Radar", "Carousel 6 Slide · Kuda Troya", atau "Liputan · Gonzo Immersion".
- sourceUrl & sourceTitle: Gunakan persis URL dan nama sumber dari item yang kamu pilih (JANGAN mengarang URL).

Keluarkan HANYA JSON murni sesuai skema yang diminta.`;

function isVercelCronRequest(req: NextRequest): boolean {
  const hasCronHeader = req.headers.get('x-vercel-cron') !== null;
  const userAgent = req.headers.get('user-agent')?.toLowerCase() ?? '';
  return hasCronHeader || userAgent.includes('vercel-cron');
}

function normalizePillar(raw: unknown): RadarPillar {
  if (typeof raw === 'string') {
    const found = RADAR_PILLARS.find(
      (p) => p.toLowerCase() === raw.trim().toLowerCase()
    );
    if (found) return found;
    const lower = raw.toLowerCase();
    if (lower.includes('run') || lower.includes('lari')) return 'Running Culture';
    if (lower.includes('musik') || lower.includes('konser') || lower.includes('music')) {
      return 'Musik & Konser';
    }
    if (lower.includes('fashion') || lower.includes('sneaker') || lower.includes('footwear')) {
      return 'Fashion & Footwear';
    }
  }
  return 'Pop Culture';
}

function normalizeMomentum(raw: unknown): RadarMomentum {
  if (typeof raw === 'string' && raw.toLowerCase().includes('peak')) {
    return 'Peaking';
  }
  return 'Early Wave';
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }
  return trimmed;
}

function buildRadarUserPrompt(items: ParsedFeedItem[]): string {
  const compactItems = items.map((item, idx) => ({
    index: idx + 1,
    title: item.title,
    description: item.description,
    sourceTitle: item.sourceName,
    sourceUrl: item.url,
    publishedAt: item.publishedAt,
  }));

  return [
    `Berikut ${compactItems.length} item terbaru dari sumber RSS & YouTube.`,
    'Pilih Top 6 tren paling menarik untuk Gonzomagz (atau sebanyak yang relevan jika item sedikit).',
    JSON.stringify(compactItems),
  ].join('\n\n');
}

async function analyzeItemsWithGemini(
  items: ParsedFeedItem[],
  apiKey: string
): Promise<
  { ok: true; trends: TrendCard[] } | { ok: false; error: string; status: number }
> {
  const payload = {
    systemInstruction: {
      parts: [{ text: RADAR_SYSTEM_PROMPT }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: buildRadarUserPrompt(items) }],
      },
    ],
    generationConfig: {
      temperature: 0.65,
      responseMimeType: 'application/json',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          trends: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                id: { type: 'STRING' },
                title: { type: 'STRING' },
                pillar: { type: 'STRING' },
                momentum: { type: 'STRING' },
                summary: { type: 'STRING' },
                gonzoAngle: { type: 'STRING' },
                recommendedFormat: { type: 'STRING' },
                sourceUrl: { type: 'STRING' },
                sourceTitle: { type: 'STRING' },
                createdAt: { type: 'STRING' },
              },
              required: [
                'id',
                'title',
                'pillar',
                'momentum',
                'summary',
                'gonzoAngle',
                'recommendedFormat',
                'sourceUrl',
                'sourceTitle',
                'createdAt',
              ],
            },
          },
        },
        required: ['trends'],
      },
    },
  };

  const candidateModels = Array.from(
    new Set(
      [process.env.GEMINI_MODEL?.trim(), ...DEFAULT_FALLBACK_MODELS].filter(
        (m): m is string => Boolean(m)
      )
    )
  );

  let lastStatus = 502;
  let lastError = 'Gagal menghubungi Gemini API.';

  for (let i = 0; i < candidateModels.length; i++) {
    const model = candidateModels[i];
    const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(payload),
        });

        const data = (await response.json()) as {
          error?: { message?: string };
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };

        if (!response.ok) {
          lastStatus =
            response.status >= 400 && response.status < 600 ? response.status : 502;
          lastError =
            data?.error?.message ||
            `Gemini API merespons dengan status ${response.status}.`;

          if (response.status === 503 && attempt === 0) {
            await new Promise((resolve) => setTimeout(resolve, 1200));
            continue;
          }

          const canFallback =
            (response.status === 404 || response.status === 503) &&
            i < candidateModels.length - 1;
          if (canFallback) {
            break;
          }
          return { ok: false, error: lastError, status: lastStatus };
        }

        const rawText =
          data?.candidates?.[0]?.content?.parts
            ?.map((p) => p.text ?? '')
            .join('') ?? '';

        if (!rawText.trim()) {
          return { ok: false, error: 'Gemini mengembalikan respons kosong.', status: 502 };
        }

        const parsed: unknown = JSON.parse(stripMarkdownFences(rawText));
        const obj = parsed as { trends?: unknown };
        if (!obj || !Array.isArray(obj.trends)) {
          return { ok: false, error: 'Skema tren dari Gemini tidak valid.', status: 502 };
        }

        const nowIso = new Date().toISOString();
        const validSourceSet = new Set(items.map((item) => item.url));

        const normalizedTrends: TrendCard[] = obj.trends
          .slice(0, 6)
          .map((entry, idx): TrendCard | null => {
            if (!entry || typeof entry !== 'object') return null;
            const record = entry as Record<string, unknown>;
            const title = typeof record.title === 'string' ? record.title.trim() : '';
            const summary =
              typeof record.summary === 'string' ? record.summary.trim() : '';
            const gonzoAngle =
              typeof record.gonzoAngle === 'string'
                ? record.gonzoAngle.trim()
                : '';
            if (!title || !summary || !gonzoAngle) return null;

            const fallbackItem = items[idx] ?? items[0];
            const rawUrl =
              typeof record.sourceUrl === 'string' ? record.sourceUrl.trim() : '';
            const sourceUrl = validSourceSet.has(rawUrl)
              ? rawUrl
              : fallbackItem?.url ?? '';

            const rawSourceTitle =
              typeof record.sourceTitle === 'string'
                ? record.sourceTitle.trim()
                : '';

            return {
              id: `trend-${Date.now()}-${idx + 1}`,
              title,
              pillar: normalizePillar(record.pillar),
              momentum: normalizeMomentum(record.momentum),
              summary,
              gonzoAngle,
              recommendedFormat:
                typeof record.recommendedFormat === 'string' &&
                record.recommendedFormat.trim()
                  ? record.recommendedFormat.trim()
                  : 'Carousel 5 Slide · Hot Take',
              sourceUrl,
              sourceTitle: rawSourceTitle || fallbackItem?.sourceName || 'Sumber RSS',
              createdAt: nowIso,
            };
          })
          .filter((t): t is TrendCard => t !== null);

        return { ok: true, trends: normalizedTrends };
      } catch (err) {
        lastStatus = 502;
        lastError =
          err instanceof Error ? err.message : 'Gagal memproses respons Gemini.';
        break;
      }
    }
  }

  return { ok: false, error: lastError, status: lastStatus };
}

async function runRadarPipeline(
  sources: RadarSource[],
  clientProcessedUrls: string[] = []
): Promise<{
  status: number;
  body: RadarCacheData & {
    newlyAddedCount?: number;
    upToDate?: boolean;
    message?: string;
    error?: string;
  };
}> {
  const existingCache = await readRadarCache();
  const processedSet = new Set<string>([
    ...existingCache.processedUrls,
    ...clientProcessedUrls,
  ]);

  const { sourcesChecked, rawItemsFetched, freshItems } =
    await fetchFreshFeedItems(sources, processedSet, 35);

  if (freshItems.length === 0) {
    const nowIso = new Date().toISOString();
    const refreshedMeta: RadarCacheData = {
      ...existingCache,
      lastRefreshedAt: existingCache.lastRefreshedAt ?? nowIso,
      stats: {
        sourcesChecked,
        rawItemsFetched,
        newItemsSentToAi: 0,
      },
    };
    await writeRadarCache(refreshedMeta);
    return {
      status: 200,
      body: {
        ...refreshedMeta,
        newlyAddedCount: 0,
        upToDate: true,
        message:
          rawItemsFetched === 0
            ? 'Tidak ada item yang dapat diambil dari sumber RSS aktif saat ini.'
            : 'Semua item terbaru dari sumber RSS sudah pernah dianalisis (0 token terpakai).',
      },
    };
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    return {
      status: 503,
      body: {
        ...existingCache,
        error:
          'GEMINI_API_KEY belum dikonfigurasi di .env.local untuk menganalisis tren.',
      },
    };
  }

  const aiResult = await analyzeItemsWithGemini(freshItems, apiKey);
  if (!aiResult.ok) {
    return {
      status: aiResult.status,
      body: {
        ...existingCache,
        error: `Gagal menganalisis radar tren: ${aiResult.error}`,
      },
    };
  }

  const nowIso = new Date().toISOString();
  const seenTrendUrls = new Set<string>();
  const mergedTrends: TrendCard[] = [];

  for (const trend of [...aiResult.trends, ...existingCache.trends]) {
    if (trend.sourceUrl && seenTrendUrls.has(trend.sourceUrl)) {
      continue;
    }
    if (trend.sourceUrl) {
      seenTrendUrls.add(trend.sourceUrl);
    }
    mergedTrends.push(trend);
    if (mergedTrends.length >= MAX_CACHED_TRENDS) break;
  }

  const updatedProcessedUrls = Array.from(
    new Set([
      ...freshItems.map((item) => item.url),
      ...Array.from(processedSet),
    ])
  ).slice(0, MAX_PROCESSED_URLS);

  const updatedCache: RadarCacheData = {
    trends: mergedTrends,
    processedUrls: updatedProcessedUrls,
    lastRefreshedAt: nowIso,
    stats: {
      sourcesChecked,
      rawItemsFetched,
      newItemsSentToAi: freshItems.length,
    },
  };

  await writeRadarCache(updatedCache);

  return {
    status: 200,
    body: {
      ...updatedCache,
      newlyAddedCount: aiResult.trends.length,
      upToDate: false,
    },
  };
}

export async function GET(req: NextRequest) {
  if (!isVercelCronRequest(req)) {
    const cache = await readRadarCache();
    return NextResponse.json(cache);
  }

  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const authHeader = req.headers.get('authorization');
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized cron request' }, { status: 401 });
    }
  }

  const result = await runRadarPipeline(DEFAULT_RADAR_SOURCES);
  return NextResponse.json(result.body, { status: result.status });
}

export async function POST(req: NextRequest) {
  let body: { sources?: RadarSource[]; clientProcessedUrls?: string[] } = {};
  try {
    body = (await req.json()) as {
      sources?: RadarSource[];
      clientProcessedUrls?: string[];
    };
  } catch {
    body = {};
  }

  const sources =
    Array.isArray(body.sources) && body.sources.length > 0
      ? body.sources
      : DEFAULT_RADAR_SOURCES;
  const clientProcessedUrls = Array.isArray(body.clientProcessedUrls)
    ? body.clientProcessedUrls.filter((u): u is string => typeof u === 'string')
    : [];

  const result = await runRadarPipeline(sources, clientProcessedUrls);
  return NextResponse.json(result.body, { status: result.status });
}
