export type CheckStatus = 'PASS' | 'WARN' | 'FAIL';

export interface CaptionCheck {
  check: string;
  status: CheckStatus;
  detail: string;
}

export interface CaptionLintReport {
  characters: number;
  limit: number;
  foldCut: number;
  visibleWindow: string;
  truncated: boolean;
  firstLineChars: number;
  hashtags: string[];
  fillerTags: string[];
  links: string[];
  emojiCount: number;
  checks: CaptionCheck[];
  verdict: 'READY' | 'REVIEW' | 'FIX';
}

export const CAPTION_LIMIT = 2200;
export const FOLD_CUT = 125;
export const HASHTAG_LIMIT = 5;

const HASHTAG_REGEX = /(?:^|\s)(#[A-Za-z0-9_]+)/g;
const LINK_REGEX =
  /https?:\/\/\S+|\bwww\.\S+|\b[a-z0-9-]+\.(?:com|co|id|io|net|org|ai|app)\/\S*/gi;
const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu;
const CONCRETE_MARKER_REGEX =
  /\bRp\.?\s?\d+|\$\s?\d|\b\d[\d.,]*\b|(?<!^)\b[A-Z][a-z]{2,}\b/g;

const FILLER_TAGS = new Set([
  '#viral',
  '#fyp',
  '#explore',
  '#explorepage',
  '#foryou',
  '#foryoupage',
  '#trending',
  '#instagood',
  '#love',
  '#follow',
  '#like4like',
  '#reels',
  '#reelsinstagram',
  '#viralreels',
  '#instadaily',
  '#masukberanda',
]);

export function lintCaption(
  rawCaption: string,
  suggestedTags: string[] = [],
  foldCut = FOLD_CUT
): CaptionLintReport {
  const cleanCaption = rawCaption.trim();
  const normalizedTags = suggestedTags
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => (t.startsWith('#') ? t : `#${t}`));

  const combined =
    normalizedTags.length > 0 && !cleanCaption.includes(normalizedTags[0])
      ? `${cleanCaption}\n\n${normalizedTags.join(' ')}`.trim()
      : cleanCaption;

  const chars = combined.length;
  const lines = combined.split(/\r?\n/);
  const firstLine = (lines[0] ?? '').trim();
  const visibleWindow =
    chars <= foldCut ? combined : combined.slice(0, foldCut);
  const truncated = chars > foldCut;

  const tagsFound = Array.from(combined.matchAll(HASHTAG_REGEX), (m) => m[1]);
  const fillerTags = tagsFound.filter((t) => FILLER_TAGS.has(t.toLowerCase()));
  const links = combined.match(LINK_REGEX) ?? [];
  const emojiMatches = combined.match(EMOJI_REGEX) ?? [];
  const concreteInWindow = visibleWindow.match(CONCRETE_MARKER_REGEX) ?? [];

  const checks: CaptionCheck[] = [];
  const add = (check: string, status: CheckStatus, detail: string) => {
    checks.push({ check, status, detail });
  };

  // 1. Total length
  add(
    'PANJANG',
    chars > CAPTION_LIMIT ? 'FAIL' : 'PASS',
    chars > CAPTION_LIMIT
      ? `${chars}/${CAPTION_LIMIT} karakter (${chars - CAPTION_LIMIT} melebihi batas IG)`
      : `${chars}/${CAPTION_LIMIT} karakter`
  );

  // 2. First line before fold
  if (!firstLine) {
    add('BARIS PERTAMA', 'FAIL', 'Caption dibuka dengan baris kosong.');
  } else if (firstLine.startsWith('#') || firstLine.startsWith('@')) {
    add(
      'BARIS PERTAMA',
      'FAIL',
      'Dibuka dengan hashtag atau mention; habiskan posisi paling berharga untuk hook.'
    );
  } else if (firstLine.length > foldCut) {
    add(
      'BARIS PERTAMA',
      'WARN',
      `${firstLine.length} karakter (terpotong di ${foldCut} karakter). Pastikan bagian awalnya sudah menggigit.`
    );
  } else {
    add(
      'BARIS PERTAMA',
      'PASS',
      `${firstLine.length} karakter, tampil utuh sebelum "...more".`
    );
  }

  // 3. Concrete anchor in visible window
  add(
    'HOOK KONKRET',
    concreteInWindow.length > 0 ? 'PASS' : 'WARN',
    concreteInWindow.length > 0
      ? `${concreteInWindow.length} penanda konkret (angka/nama/brand) terlihat sebelum "...more".`
      : 'Belum ada angka, harga, atau nama spesifik di 125 karakter pertama.'
  );

  // 4. Hashtags (Instagram cap of 5)
  if (tagsFound.length > HASHTAG_LIMIT) {
    add(
      'HASHTAGS',
      'FAIL',
      `${tagsFound.length} tagar — melewati batas optimal Instagram (${HASHTAG_LIMIT} tagar).`
    );
  } else if (fillerTags.length > 0) {
    add(
      'HASHTAGS',
      'WARN',
      `${tagsFound.length} tagar, ada ${fillerTags.length} tagar generik (${fillerTags.slice(0, 3).join(', ')}). Ganti ke tagar topik spesifik.`
    );
  } else {
    add(
      'HASHTAGS',
      'PASS',
      tagsFound.length > 0
        ? `${tagsFound.length}/${HASHTAG_LIMIT} tagar spesifik.`
        : 'Tanpa tagar.'
    );
  }

  // 5. Tag placement
  const tagInsideWindow = tagsFound.some((t) => visibleWindow.includes(t));
  if (tagsFound.length === 0) {
    add('POSISI TAGAR', 'PASS', 'Tidak ada tagar di area preview.');
  } else if (tagInsideWindow) {
    add(
      'POSISI TAGAR',
      'WARN',
      'Tagar muncul di 125 karakter pertama; pindahkan ke bagian bawah caption.'
    );
  } else {
    add('POSISI TAGAR', 'PASS', 'Semua tagar aman berada di bawah lipatan "...more".');
  }

  // 6. Dead links
  add(
    'TAUTAN',
    links.length > 0 ? 'WARN' : 'PASS',
    links.length > 0
      ? `${links.length} URL ditemukan; tautan di caption Instagram tidak bisa diklik.`
      : 'Tidak ada tautan mati di badan caption.'
  );

  // 7. Emoji density
  const emojiDensity = (emojiMatches.length * 100) / Math.max(chars, 1);
  add(
    'EMOJI',
    emojiDensity > 4 ? 'WARN' : 'PASS',
    emojiDensity > 4
      ? `${emojiMatches.length} emoji (${emojiDensity.toFixed(1)} per 100 karakter) — terlalu ramai.`
      : `${emojiMatches.length} emoji (bersih & editorial).`
  );

  const failCount = checks.filter((c) => c.status === 'FAIL').length;
  const warnCount = checks.filter((c) => c.status === 'WARN').length;
  const verdict = failCount > 0 ? 'FIX' : warnCount > 0 ? 'REVIEW' : 'READY';

  return {
    characters: chars,
    limit: CAPTION_LIMIT,
    foldCut,
    visibleWindow,
    truncated,
    firstLineChars: firstLine.length,
    hashtags: tagsFound,
    fillerTags,
    links,
    emojiCount: emojiMatches.length,
    checks,
    verdict,
  };
}
