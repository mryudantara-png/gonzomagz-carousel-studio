import { NextRequest, NextResponse } from 'next/server';
import {
  buildReelsUserPrompt,
  buildRepurposeUserPrompt,
  buildStoryUserPrompt,
  buildUserPrompt,
  GONZOMAGZ_REELS_SYSTEM_PROMPT,
  GONZOMAGZ_REPURPOSE_SYSTEM_PROMPT,
  GONZOMAGZ_STORY_SYSTEM_PROMPT,
  GONZOMAGZ_SYSTEM_PROMPT,
} from '@/lib/prompts/gonzomagzPrompt';
import type {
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

interface GenerateScriptRequestBody {
  mode?: ScriptMode;
  pillar?: string;
  lengthMode?: ScriptLengthMode;
  slideCount?: SlideCountOption;
  targetSeconds?: number;
  frameCount?: number;
  sourceText?: string;
}

const VALID_PILLARS = new Set([
  'Hot Take',
  'Kuda Troya Brand',
  'Kuda Troya',
  'Event Radar',
  'Gonzo Immersion',
]);

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

const DEFAULT_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
];

function parseSlideCount(value: unknown): SlideCountOption | null {
  if (value === 'auto') return 'auto';
  const num = typeof value === 'string' ? Number(value) : value;
  if (typeof num === 'number' && Number.isInteger(num) && num >= 1 && num <= 7) {
    return num as SlideCountOption;
  }
  return null;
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

function normalizeTags(rawTags: unknown): string[] {
  const arr = Array.isArray(rawTags) ? rawTags : [];
  const seen = new Set<string>();
  const out: string[] = [];

  for (const tag of arr) {
    if (typeof tag !== 'string') continue;
    const cleaned = tag.trim();
    if (!cleaned) continue;
    const formatted = cleaned.startsWith('#') ? cleaned : `#${cleaned}`;
    const key = formatted.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(formatted);
    }
    if (out.length >= 5) break; // Respect Instagram 5-hashtag cap
  }
  return out;
}

function normalizeCarouselResponse(parsed: unknown): GeneratedScriptResponse | null {
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.slides) || obj.slides.length === 0) return null;

  const slides: ScriptSlide[] = obj.slides
    .map((entry, idx): ScriptSlide | null => {
      if (!entry || typeof entry !== 'object') return null;
      const item = entry as Record<string, unknown>;
      const text = typeof item.text === 'string' ? item.text.trim() : '';
      if (!text) return null;
      const rawNumber =
        typeof item.slideNumber === 'number' && Number.isFinite(item.slideNumber)
          ? item.slideNumber
          : idx + 1;
      return { slideNumber: rawNumber, text };
    })
    .filter((s): s is ScriptSlide => s !== null)
    .sort((a, b) => a.slideNumber - b.slideNumber)
    .slice(0, 7)
    .map((s, idx) => ({ slideNumber: idx + 1, text: s.text }));

  if (slides.length === 0) return null;

  return {
    slides,
    caption: typeof obj.caption === 'string' ? obj.caption.trim() : '',
    suggestedTags: normalizeTags(obj.suggestedTags),
  };
}

function normalizeReelsResponse(parsed: unknown): GeneratedReelResponse | null {
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.beats) || obj.beats.length === 0) return null;

  const beats: ReelBeatItem[] = obj.beats
    .map((entry, idx): ReelBeatItem | null => {
      if (!entry || typeof entry !== 'object') return null;
      const item = entry as Record<string, unknown>;
      const spokenText =
        typeof item.spokenText === 'string' ? item.spokenText.trim() : '';
      if (!spokenText) return null;
      const visualCue =
        typeof item.visualCue === 'string' && item.visualCue.trim()
          ? item.visualCue.trim()
          : 'A-roll kamera utama / B-roll kontekstual';
      const beatNumber =
        typeof item.beatNumber === 'number' && Number.isFinite(item.beatNumber)
          ? item.beatNumber
          : idx + 1;
      return { beatNumber, spokenText, visualCue };
    })
    .filter((b): b is ReelBeatItem => b !== null)
    .sort((a, b) => a.beatNumber - b.beatNumber)
    .map((b, idx) => ({ ...b, beatNumber: idx + 1 }));

  if (beats.length === 0) return null;

  return {
    beats,
    caption: typeof obj.caption === 'string' ? obj.caption.trim() : '',
    suggestedTags: normalizeTags(obj.suggestedTags),
  };
}

function normalizeStoryResponse(parsed: unknown): GeneratedStoryResponse | null {
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.frames) || obj.frames.length === 0) return null;

  const frames: StoryFrameItem[] = obj.frames
    .map((entry, idx): StoryFrameItem | null => {
      if (!entry || typeof entry !== 'object') return null;
      const item = entry as Record<string, unknown>;
      const text = typeof item.text === 'string' ? item.text.trim() : '';
      if (!text) return null;
      const visual =
        typeof item.visual === 'string' && item.visual.trim()
          ? item.visual.trim()
          : 'Foto observasi lapangan';
      const sticker =
        typeof item.sticker === 'string' && item.sticker.trim()
          ? item.sticker.trim()
          : 'None';
      const frameNumber =
        typeof item.frameNumber === 'number' && Number.isFinite(item.frameNumber)
          ? item.frameNumber
          : idx + 1;
      return { frameNumber, visual, text, sticker };
    })
    .filter((f): f is StoryFrameItem => f !== null)
    .sort((a, b) => a.frameNumber - b.frameNumber)
    .map((f, idx) => ({ ...f, frameNumber: idx + 1 }));

  if (frames.length === 0) return null;

  return {
    frames,
    followUpAction:
      typeof obj.followUpAction === 'string' ? obj.followUpAction.trim() : '',
  };
}

function normalizeRepurposePillar(raw: unknown): RepurposePlanItem['pillar'] {
  if (typeof raw === 'string') {
    const low = raw.toLowerCase();
    if (low.includes('kuda')) return 'Kuda Troya Brand';
    if (low.includes('event')) return 'Event Radar';
    if (low.includes('gonzo')) return 'Gonzo Immersion';
  }
  return 'Hot Take';
}

function normalizeRepurposeFormat(raw: unknown): RepurposePlanItem['format'] {
  if (typeof raw === 'string') {
    const low = raw.toLowerCase();
    if (low.includes('reel')) return 'reels';
    if (low.includes('story')) return 'story';
  }
  return 'carousel';
}

function normalizeRepurposeResponse(
  parsed: unknown
): GeneratedRepurposeResponse | null {
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.plan) || obj.plan.length === 0) return null;

  const rawCounts =
    obj.counts && typeof obj.counts === 'object'
      ? (obj.counts as Record<string, unknown>)
      : {};

  const numOrZero = (val: unknown) =>
    typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;

  const plan: RepurposePlanItem[] = obj.plan
    .slice(0, 6)
    .map((entry, idx): RepurposePlanItem | null => {
      if (!entry || typeof entry !== 'object') return null;
      const item = entry as Record<string, unknown>;
      const hook = typeof item.hook === 'string' ? item.hook.trim() : '';
      const angle = typeof item.angle === 'string' ? item.angle.trim() : '';
      if (!hook || !angle) return null;

      return {
        dayLabel:
          typeof item.dayLabel === 'string' && item.dayLabel.trim()
            ? item.dayLabel.trim()
            : `Hari ${idx + 1}`,
        format: normalizeRepurposeFormat(item.format),
        pillar: normalizeRepurposePillar(item.pillar),
        hookFormula:
          typeof item.hookFormula === 'string' && item.hookFormula.trim()
            ? item.hookFormula.trim()
            : 'Observasi Skena',
        hook,
        angle,
        sourceSnippet:
          typeof item.sourceSnippet === 'string' && item.sourceSnippet.trim()
            ? item.sourceSnippet.trim()
            : angle,
      };
    })
    .filter((p): p is RepurposePlanItem => p !== null);

  if (plan.length === 0) return null;

  return {
    counts: {
      claims: numOrZero(rawCounts.claims),
      numbers: numOrZero(rawCounts.numbers),
      stories: numOrZero(rawCounts.stories),
      mechanisms: numOrZero(rawCounts.mechanisms),
      mistakes: numOrZero(rawCounts.mistakes),
      quotableLines: numOrZero(rawCounts.quotableLines),
    },
    plan,
  };
}

function getSchemaForMode(mode: ScriptMode): Record<string, unknown> {
  if (mode === 'reels') {
    return {
      type: 'OBJECT',
      properties: {
        beats: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              beatNumber: { type: 'INTEGER' },
              spokenText: { type: 'STRING' },
              visualCue: { type: 'STRING' },
            },
            required: ['beatNumber', 'spokenText', 'visualCue'],
          },
        },
        caption: { type: 'STRING' },
        suggestedTags: { type: 'ARRAY', items: { type: 'STRING' } },
      },
      required: ['beats', 'caption', 'suggestedTags'],
    };
  }

  if (mode === 'story') {
    return {
      type: 'OBJECT',
      properties: {
        frames: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              frameNumber: { type: 'INTEGER' },
              visual: { type: 'STRING' },
              text: { type: 'STRING' },
              sticker: { type: 'STRING' },
            },
            required: ['frameNumber', 'visual', 'text', 'sticker'],
          },
        },
        followUpAction: { type: 'STRING' },
      },
      required: ['frames', 'followUpAction'],
    };
  }

  if (mode === 'repurpose') {
    return {
      type: 'OBJECT',
      properties: {
        counts: {
          type: 'OBJECT',
          properties: {
            claims: { type: 'INTEGER' },
            numbers: { type: 'INTEGER' },
            stories: { type: 'INTEGER' },
            mechanisms: { type: 'INTEGER' },
            mistakes: { type: 'INTEGER' },
            quotableLines: { type: 'INTEGER' },
          },
          required: [
            'claims',
            'numbers',
            'stories',
            'mechanisms',
            'mistakes',
            'quotableLines',
          ],
        },
        plan: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              dayLabel: { type: 'STRING' },
              format: { type: 'STRING' },
              pillar: { type: 'STRING' },
              hookFormula: { type: 'STRING' },
              hook: { type: 'STRING' },
              angle: { type: 'STRING' },
              sourceSnippet: { type: 'STRING' },
            },
            required: [
              'dayLabel',
              'format',
              'pillar',
              'hookFormula',
              'hook',
              'angle',
              'sourceSnippet',
            ],
          },
        },
      },
      required: ['counts', 'plan'],
    };
  }

  return {
    type: 'OBJECT',
    properties: {
      slides: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            slideNumber: { type: 'INTEGER' },
            text: { type: 'STRING' },
          },
          required: ['slideNumber', 'text'],
        },
      },
      caption: { type: 'STRING' },
      suggestedTags: {
        type: 'ARRAY',
        items: { type: 'STRING' },
      },
    },
    required: ['slides', 'caption', 'suggestedTags'],
  };
}

export async function POST(req: NextRequest) {
  let body: GenerateScriptRequestBody;
  try {
    body = (await req.json()) as GenerateScriptRequestBody;
  } catch {
    return NextResponse.json(
      { error: 'Format body JSON tidak valid.' },
      { status: 400 }
    );
  }

  const mode: ScriptMode =
    body.mode === 'reels' ||
    body.mode === 'story' ||
    body.mode === 'repurpose' ||
    body.mode === 'carousel'
      ? body.mode
      : 'carousel';

  const pillarLabel =
    typeof body.pillar === 'string' && VALID_PILLARS.has(body.pillar)
      ? body.pillar
      : mode === 'repurpose'
        ? 'Hot Take'
        : null;

  const sourceText =
    typeof body.sourceText === 'string' ? body.sourceText.trim() : '';

  if (!pillarLabel) {
    return NextResponse.json(
      { error: 'Pilar konten tidak valid.' },
      { status: 400 }
    );
  }

  const minSourceChars = mode === 'repurpose' ? 40 : 10;
  if (sourceText.length < minSourceChars) {
    return NextResponse.json(
      {
        error:
          mode === 'repurpose'
            ? 'Untuk mode Repurpose, tempel artikel atau transkrip minimal 40 karakter.'
            : 'Bahan catatan lapangan, berita, atau transkrip minimal 10 karakter.',
      },
      { status: 400 }
    );
  }

  let systemPrompt = GONZOMAGZ_SYSTEM_PROMPT;
  let userPrompt = '';

  if (mode === 'carousel') {
    const lengthMode =
      body.lengthMode === 'pendek' || body.lengthMode === 'panjang'
        ? body.lengthMode
        : null;
    const slideCount = parseSlideCount(body.slideCount);

    if (!lengthMode) {
      return NextResponse.json(
        { error: 'Versi panjang harus bernilai "pendek" atau "panjang".' },
        { status: 400 }
      );
    }
    if (slideCount === null) {
      return NextResponse.json(
        { error: 'Jumlah slide harus "auto" atau angka 1 sampai 7.' },
        { status: 400 }
      );
    }

    systemPrompt = GONZOMAGZ_SYSTEM_PROMPT;
    userPrompt = buildUserPrompt({
      pillarLabel,
      lengthMode,
      slideCount,
      sourceText,
    });
  } else if (mode === 'reels') {
    const targetSeconds =
      typeof body.targetSeconds === 'number' &&
      body.targetSeconds >= 15 &&
      body.targetSeconds <= 90
        ? body.targetSeconds
        : 30;
    systemPrompt = GONZOMAGZ_REELS_SYSTEM_PROMPT;
    userPrompt = buildReelsUserPrompt({
      pillarLabel,
      targetSeconds,
      sourceText,
    });
  } else if (mode === 'story') {
    const frameCount =
      typeof body.frameCount === 'number' &&
      body.frameCount >= 3 &&
      body.frameCount <= 7
        ? Math.round(body.frameCount)
        : 5;
    systemPrompt = GONZOMAGZ_STORY_SYSTEM_PROMPT;
    userPrompt = buildStoryUserPrompt({
      pillarLabel,
      frameCount,
      sourceText,
    });
  } else {
    systemPrompt = GONZOMAGZ_REPURPOSE_SYSTEM_PROMPT;
    userPrompt = buildRepurposeUserPrompt({ sourceText });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    return NextResponse.json(
      {
        error:
          'GEMINI_API_KEY belum dikonfigurasi. Tambahkan GEMINI_API_KEY di file .env.local lalu restart server.',
      },
      { status: 503 }
    );
  }

  const geminiPayload = {
    systemInstruction: {
      parts: [{ text: systemPrompt }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature: 0.72,
      responseMimeType: 'application/json',
      responseSchema: getSchemaForMode(mode),
    },
  };

  const candidateModels = Array.from(
    new Set(
      [process.env.GEMINI_MODEL?.trim(), ...DEFAULT_FALLBACK_MODELS].filter(
        (m): m is string => Boolean(m)
      )
    )
  );

  try {
    let lastErrorStatus = 502;
    let lastErrorMessage = 'Gagal menghubungi Gemini API.';
    let rawResponseData: {
      error?: { message?: string };
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
        finishReason?: string;
      }>;
    } | null = null;

    for (let i = 0; i < candidateModels.length; i++) {
      const model = candidateModels[i];
      const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;

      for (let attempt = 0; attempt < 2; attempt++) {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify(geminiPayload),
        });

        const data = (await response.json()) as {
          error?: { message?: string };
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
            finishReason?: string;
          }>;
        };

        if (response.ok) {
          rawResponseData = data;
          break;
        }

        lastErrorStatus =
          response.status >= 400 && response.status < 600 ? response.status : 502;
        lastErrorMessage =
          data?.error?.message ||
          `Gemini API merespons dengan status ${response.status}.`;

        if (response.status === 503 && attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 1200));
          continue;
        }

        const shouldRetryNextModel =
          (response.status === 404 || response.status === 503) &&
          i < candidateModels.length - 1;
        if (shouldRetryNextModel) {
          break;
        }
        return NextResponse.json(
          { error: `Gagal menghasilkan naskah: ${lastErrorMessage}` },
          { status: lastErrorStatus }
        );
      }

      if (rawResponseData) {
        break;
      }
    }

    if (!rawResponseData) {
      return NextResponse.json(
        { error: `Gagal menghasilkan naskah: ${lastErrorMessage}` },
        { status: lastErrorStatus }
      );
    }

    const candidateText =
      rawResponseData?.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? '')
        .join('') ?? '';

    if (!candidateText.trim()) {
      return NextResponse.json(
        {
          error:
            'Gemini tidak mengembalikan teks naskah. Coba ulangi dengan bahan yang lebih jelas.',
        },
        { status: 502 }
      );
    }

    const cleanedJson = stripMarkdownFences(candidateText);
    const parsedJson: unknown = JSON.parse(cleanedJson);

    let normalized: unknown = null;
    if (mode === 'carousel') normalized = normalizeCarouselResponse(parsedJson);
    else if (mode === 'reels') normalized = normalizeReelsResponse(parsedJson);
    else if (mode === 'story') normalized = normalizeStoryResponse(parsedJson);
    else normalized = normalizeRepurposeResponse(parsedJson);

    if (!normalized) {
      return NextResponse.json(
        { error: 'Format respons Gemini tidak sesuai skema yang diharapkan.' },
        { status: 502 }
      );
    }

    return NextResponse.json(normalized);
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Terjadi kesalahan jaringan saat menghubungi Gemini API.';
    return NextResponse.json(
      { error: `Gagal memproses permintaan Gemini: ${message}` },
      { status: 502 }
    );
  }
}
