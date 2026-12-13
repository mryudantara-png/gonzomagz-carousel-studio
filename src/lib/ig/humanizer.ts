export interface HumanCheckScore {
  id: 'BURSTINESS' | 'SPECIFICITY' | 'SLOP DENSITY' | 'FINGERPRINT' | 'VOICE';
  label: string;
  score: number;
  detail: string;
}

export interface HumanScoreReport {
  overall: number;
  verdict: 'PASS' | 'REVIEW' | 'FLAGGED';
  checks: HumanCheckScore[];
  weakest: HumanCheckScore['id'];
  slopHits: string[];
  fingerprintCount: number;
}

interface SlopEntry {
  find: string;
  replace: string;
}

const SLOP_LEXICON: SlopEntry[] = [
  // Indonesian editorial & AI-slop banned by Gonzomagz
  { find: 'menandai babak baru', replace: 'mengubah arah' },
  { find: 'titik gesekan tersendiri', replace: 'kontras menarik' },
  { find: 'layak dicatat sebagai arsip', replace: 'menarik dilihat' },
  { find: 'tidak dapat dipungkiri', replace: '' },
  { find: 'tak dapat dipungkiri', replace: '' },
  { find: 'di era digital saat ini', replace: 'hari ini' },
  { find: 'mari kita simak', replace: '' },
  { find: 'jangan lupa like', replace: '' },
  { find: 'jangan lupa komen', replace: '' },
  { find: 'melainkan', replace: 'tapi' },
  { find: 'kendati', replace: 'meski' },
  { find: 'semata', replace: 'saja' },
  { find: 'gue', replace: 'kita' },
  { find: 'lo', replace: 'kamu' },
  // Common English AI-slop
  { find: 'delve into', replace: 'look at' },
  { find: 'dive deep into', replace: 'unpack' },
  { find: 'game-changer', replace: 'shift' },
  { find: 'leverage', replace: 'use' },
  { find: 'elevate', replace: 'raise' },
  { find: 'streamline', replace: 'simplify' },
  { find: 'tapestry', replace: 'mix' },
  { find: 'unlock', replace: 'open' },
  { find: 'stop scrolling', replace: '' },
  { find: "in today's fast-paced world", replace: 'right now' },
  { find: 'without further ado', replace: '' },
];

const INVISIBLE_CHAR_REGEX =
  /[\u200B-\u200F\u202A-\u202E\u2060\u2063\uFEFF\u00AD\u180E\u061C]/g;
const HARD_SPACE_REGEX = /[\u00A0\u202F\u2009\u2007\u2003\u2002]/g;
const CURLY_QUOTES_REGEX = /[‘’“”]/g;
const BULLET_LINE_REGEX = /^\s*[-*•]\s+.+$/gm;
const COLON_TITLE_REGEX = /^[^.!?\n]{4,60}:\s+[^.!?\n]{4,60}$/m;
const NUMBER_REGEX = /\bRp\.?\s?\d+|\$\s?\d|\b\d[\d.,]*%?\b/g;
const PROPER_NOUN_REGEX = /(?<![.!?]\s)(?<!^)\b[A-Z][a-zA-Z]{2,}\b/g;

function clamp(n: number): number {
  return Math.max(0, Math.min(100, n));
}

function scale(value: number, human: number, machine: number): number {
  if (human === machine) return 50;
  return clamp(((value - machine) / (human - machine)) * 100);
}

function splitSentences(text: string): string[] {
  const matches = text.match(/[^.!?\n]+[.!?]*/g) ?? [];
  return matches.map((s) => s.trim()).filter((s) => s.split(/\s+/).length > 2);
}

function extractWords(text: string): string[] {
  return text.match(/[A-Za-zÀ-ÖØ-öø-ÿ0-9'-]+/g) ?? [];
}

function stdDev(nums: number[]): number {
  if (nums.length === 0) return 0;
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const variance =
    nums.reduce((sum, n) => sum + (n - mean) ** 2, 0) / nums.length;
  return Math.sqrt(variance);
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function analyzeHumanScore(text: string): HumanScoreReport {
  const trimmed = text.trim();
  const words = extractWords(trimmed);
  const wordCount = words.length;

  // 1. Burstiness (variasi panjang kalimat)
  const sentences = splitSentences(trimmed);
  let burstinessScore = 50;
  let burstinessDetail = 'Teks masih terlalu pendek untuk diukur ritmenya.';
  if (sentences.length >= 3) {
    const lens = sentences.map((s) => s.split(/\s+/).length);
    const mean = lens.reduce((a, b) => a + b, 0) / lens.length;
    const cv = mean > 0 ? stdDev(lens) / mean : 0;
    burstinessScore = scale(cv, 0.65, 0.2);
    burstinessDetail = `Variasi panjang ${cv.toFixed(2)} di ${sentences.length} kalimat (target 0.50+).`;
  }

  // 2. Specificity (angka, harga, nama konkret)
  let specificityScore = 50;
  let specificityDetail = 'Tambahkan minimal 25 kata untuk cek kekonkretan.';
  if (wordCount >= 15) {
    const numHits = (trimmed.match(NUMBER_REGEX) ?? []).length;
    const properHits = new Set(trimmed.match(PROPER_NOUN_REGEX) ?? []).size;
    const totalHits = numHits + properHits;
    const density = (totalHits * 100) / wordCount;
    specificityScore = scale(density, 6.0, 0.5);
    specificityDetail = `${totalHits} detail konkret (${density.toFixed(1)} per 100 kata).`;
  }

  // 3. Slop density
  const slopHits: string[] = [];
  let slopCount = 0;
  for (const entry of SLOP_LEXICON) {
    const regex = new RegExp(`\\b${escapeRegExp(entry.find)}\\b`, 'gi');
    const matches = trimmed.match(regex);
    if (matches && matches.length > 0) {
      slopCount += matches.length;
      slopHits.push(entry.find);
    }
  }
  const slopDensity = wordCount > 0 ? (slopCount * 100) / wordCount : 0;
  const slopScore = wordCount > 0 ? scale(slopDensity, 0, 3.5) : 100;
  const slopDetail =
    slopCount === 0
      ? 'Bebas diksi kaku & frasa AI-slop.'
      : `${slopCount} frasa terlarang terdeteksi (${slopHits.slice(0, 3).join(', ')}).`;

  // 4. Typographic fingerprint
  const invisibleCount = (trimmed.match(INVISIBLE_CHAR_REGEX) ?? []).length;
  const hardSpaceCount = (trimmed.match(HARD_SPACE_REGEX) ?? []).length;
  const curlyCount = (trimmed.match(CURLY_QUOTES_REGEX) ?? []).length;
  const emDashCount = (trimmed.match(/—/g) ?? []).length;
  const fingerprintCount =
    invisibleCount + hardSpaceCount + curlyCount + Math.max(0, emDashCount - 2);
  const weightedFp =
    invisibleCount * 4 + hardSpaceCount + curlyCount + Math.max(0, emDashCount - 2) * 2;
  const per1k = (weightedFp * 1000) / Math.max(trimmed.length, 1);
  const fingerprintScore = scale(per1k, 0, 12);
  const fingerprintDetail =
    fingerprintCount === 0
      ? 'Bersih dari karakter tersembunyi & tanda kutip tipografis.'
      : `${invisibleCount} invisible, ${curlyCount} curly quote, ${emDashCount} em-dash, ${hardSpaceCount} hard space.`;

  // 5. Voice & structure tells
  const bulletLines = trimmed.match(BULLET_LINE_REGEX) ?? [];
  const hasColonTitle = COLON_TITLE_REGEX.test(trimmed.split(/\r?\n/)[0] ?? '');
  let voiceScore = 100;
  const voiceNotes: string[] = [];
  if (bulletLines.length > 0) {
    voiceScore -= Math.min(45, bulletLines.length * 15);
    voiceNotes.push(`${bulletLines.length} baris bullet point`);
  }
  if (hasColonTitle) {
    voiceScore -= 25;
    voiceNotes.push('judul titik dua akademis');
  }
  voiceScore = clamp(voiceScore);
  const voiceDetail =
    voiceNotes.length === 0
      ? 'Mengalir sebagai paragraf naratif tanpa format makalah/daftar.'
      : `Terdeteksi: ${voiceNotes.join(', ')}.`;

  const checks: HumanCheckScore[] = [
    { id: 'BURSTINESS', label: 'Ritme Kalimat', score: Math.round(burstinessScore), detail: burstinessDetail },
    { id: 'SPECIFICITY', label: 'Detail Konkret', score: Math.round(specificityScore), detail: specificityDetail },
    { id: 'SLOP DENSITY', label: 'Anti AI-Slop', score: Math.round(slopScore), detail: slopDetail },
    { id: 'FINGERPRINT', label: 'Kebersihan Teks', score: Math.round(fingerprintScore), detail: fingerprintDetail },
    { id: 'VOICE', label: 'Struktur Naratif', score: Math.round(voiceScore), detail: voiceDetail },
  ];

  const scores = checks.map((c) => c.score);
  const meanScore = scores.reduce((a, b) => a + b, 0) / scores.length;
  const minScore = Math.min(...scores);
  const overall = Math.round(meanScore * 0.6 + minScore * 0.4);
  const verdict =
    overall >= 70 && minScore >= 55
      ? 'PASS'
      : overall >= 50
        ? 'REVIEW'
        : 'FLAGGED';

  const weakest = checks.reduce((lowest, current) =>
    current.score < lowest.score ? current : lowest
  ).id;

  return {
    overall,
    verdict,
    checks,
    weakest,
    slopHits,
    fingerprintCount,
  };
}

export function cleanTextFingerprints(text: string): string {
  let cleaned = text
    .replace(INVISIBLE_CHAR_REGEX, '')
    .replace(HARD_SPACE_REGEX, ' ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...');

  for (const entry of SLOP_LEXICON) {
    const regex = new RegExp(`\\b${escapeRegExp(entry.find)}\\b`, 'gi');
    cleaned = cleaned.replace(regex, entry.replace);
  }

  return cleaned
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .trim();
}
