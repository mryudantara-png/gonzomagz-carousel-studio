export interface HookPropertyScore {
  id: 'LENGTH' | 'SPECIFICITY' | 'STAKES' | 'FRONTLOAD' | 'ADDRESS';
  label: string;
  score: number;
  detail: string;
}

export interface HookScoreReport {
  hook: string;
  score: number;
  verdict: 'STRONG' | 'OK' | 'WEAK';
  checks: HookPropertyScore[];
  weakest: HookPropertyScore['id'];
  dealbreakers: string[];
}

const NUMBER_PATTERN =
  /\bRp\.?\s?\d[\d.,]*(?:\s?(?:rb|ribu|jt|juta|miliar))?|\$\s?\d[\d.,]*|\b\d[\d.,]*\s?(?:%|rb|ribu|jt|juta|k|x|jam|hari|minggu|bulan|tahun|detik|menit)?\b/gi;
const PROPER_PATTERN = /(?<!^)\b[A-Z][a-zA-Z0-9]{2,}\b/g;
const HASHTAG_PATTERN = /(?:^|\s)#\w+/;
const EMOJI_PATTERN = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;

const STAKES_WORDS = new Set([
  // Indonesian tension & contrast words
  'stop', 'jangan', 'salah', 'gagal', 'rugi', 'mahal', 'murah', 'bohong',
  'rahasia', 'ternyata', 'bukan', 'tanpa', 'kenapa', 'mengapa', 'aneh',
  'ironis', 'kejam', 'ludes', 'bubar', 'mati', 'kalah', 'menang', 'ancaman',
  'risiko', 'bahaya', 'jebakan', 'bocor', 'hilang', 'berujung', 'mirip',
  'tuduhan', 'dilarang', 'terakhir', 'pertama', 'hanya', 'cuma', 'vs',
  // English stakes
  'never', 'wrong', 'mistake', 'lost', 'cost', 'broke', 'failed', 'nobody',
  'quit', 'killed', 'secret', 'truth', 'why', 'actually', 'without',
]);

const WEAK_OPENERS = [
  'halo', 'hai', 'hello', 'hey', 'hi', 'guys', 'selamat datang', 'welcome',
  'kali ini', 'di video', 'di konten', 'mari kita', 'jadi gini', 'sebenarnya',
  'tahukah kamu', 'apakah kamu', 'pernahkah kamu', 'pada dasarnya',
  'basically', 'honestly', 'today', 'so', 'okay', 'ok',
];

const IMPERATIVES = new Set([
  'stop', 'jangan', 'cek', 'lihat', 'coba', 'simak', 'baca', 'tonton',
  'berhenti', 'tinggalkan', 'hindari', 'curi', 'pakai', 'steal', 'check',
]);

function clamp(n: number): number {
  return Math.max(0, Math.min(100, n));
}

function tokenize(text: string): string[] {
  return text.match(/[A-Za-zÀ-ÖØ-öø-ÿ0-9$%'-]+/g) ?? [];
}

export function scoreHook(rawHook: string): HookScoreReport {
  const hook = rawHook.trim();
  const words = tokenize(hook);
  const wordCount = words.length;
  const lowerWords = words.map((w) => w.toLowerCase());
  const secs = wordCount / 2.75; // ~165 wpm spoken

  // 1. Length (5-12 kata = optimal <= 3 detik)
  let lengthScore = 100;
  if (wordCount === 0) {
    lengthScore = 0;
  } else if (wordCount < 5) {
    lengthScore = clamp(100 - (5 - wordCount) * 20);
  } else if (wordCount > 12) {
    lengthScore = clamp(100 - (wordCount - 12) * 10);
  }
  if (hook.length > 75) {
    lengthScore = clamp(lengthScore - 12);
  }
  const lengthDetail = `${wordCount} kata · ${hook.length} karakter (~${secs.toFixed(1)}d diucapkan, ideal 5–12 kata)`;

  // 2. Specificity
  const numHits = (hook.match(NUMBER_PATTERN) ?? []).filter((m) => m.trim()).length;
  const properHits = new Set(hook.match(PROPER_PATTERN) ?? []).size;
  const concreteHits = numHits + properHits;
  const specificityScore =
    concreteHits === 0 ? 20 : clamp(48 + concreteHits * 28);
  const specificityDetail =
    concreteHits > 0
      ? `${concreteHits} penanda konkret (angka/harga/nama brand).`
      : 'Belum ada angka, harga, atau nama brand/tokoh yang spesifik.';

  // 3. Stakes / Tension
  const tensionHits = Array.from(
    new Set(lowerWords.filter((w) => STAKES_WORDS.has(w)))
  );
  const hasQuestion = hook.includes('?');
  const totalTension = tensionHits.length + (hasQuestion ? 1 : 0);
  const stakesScore = totalTension === 0 ? 25 : totalTension === 1 ? 72 : 100;
  const stakesDetail =
    totalTension > 0
      ? `${totalTension} pemicu tensi (${[...tensionHits.slice(0, 3), ...(hasQuestion ? ['tanda tanya'] : [])].join(', ')}).`
      : 'Masih terdengar datar; tambahkan kontras, pertanyaan tajam, atau pertaruhan.';

  // 4. Frontload
  const openerSlice = lowerWords.slice(0, 2).join(' ');
  const hitWeakOpener = WEAK_OPENERS.find(
    (weak) => openerSlice.startsWith(weak) || lowerWords[0] === weak
  );
  let payloadIdx = -1;
  for (let i = 0; i < words.length; i++) {
    const token = words[i];
    const low = lowerWords[i];
    if (
      STAKES_WORDS.has(low) ||
      /\d/.test(token) ||
      (i > 0 && /^[A-Z][a-zA-Z0-9]{2,}$/.test(token))
    ) {
      payloadIdx = i;
      break;
    }
  }
  let frontloadBase = 35;
  let frontloadWhere = 'Belum ada kata pemicu di baris pembuka';
  if (payloadIdx >= 0 && payloadIdx <= 3) {
    frontloadBase = 100;
    frontloadWhere = `Pemicu utama muncul cepat di kata ke-${payloadIdx + 1}`;
  } else if (payloadIdx >= 4 && payloadIdx <= 6) {
    frontloadBase = 72;
    frontloadWhere = `Pemicu di kata ke-${payloadIdx + 1}, bisa dimajukan ke depan`;
  } else if (payloadIdx > 6) {
    frontloadBase = 42;
    frontloadWhere = `Pemicu terlalu di belakang (kata ke-${payloadIdx + 1})`;
  }
  const frontloadScore = clamp(frontloadBase - (hitWeakOpener ? 30 : 0));
  const frontloadDetail = hitWeakOpener
    ? `${frontloadWhere}; pembuka lemah "${hitWeakOpener}".`
    : `${frontloadWhere}.`;

  // 5. Address / Reader pull
  let addressScore = 45;
  let addressDetail = 'Sudut pandang orang ketiga; pastikan relevan untuk pembaca.';
  if (/\b(kamu|anda|kalian|kita|mu)\b/i.test(hook)) {
    addressScore = 100;
    addressDetail = 'Menyapa audiens/skena secara langsung.';
  } else if (lowerWords[0] && IMPERATIVES.has(lowerWords[0])) {
    addressScore = 92;
    addressDetail = `Pembuka imperatif tegas ("${words[0]}").`;
  } else if (hasQuestion) {
    addressScore = 85;
    addressDetail = 'Kalimat tanya yang langsung mengajak pembaca berpikir.';
  }

  // Dealbreakers
  const dealbreakers: string[] = [];
  if (/^\s*(?:stop scrolling|jangan scroll)/i.test(hook)) {
    dealbreakers.push('Membuka dengan "stop scrolling" terasa memaksa.');
  }
  if (/^\s*(?:halo|hai|hello|hi|selamat datang)/i.test(hook)) {
    dealbreakers.push('Membuka dengan sapaan membuang 2 detik pertama.');
  }
  if (/^.{4,55}:\s+.{4,55}$/.test(hook)) {
    dealbreakers.push('Format judul titik dua ("X: Y") terkesan kaku ala makalah.');
  }
  if (HASHTAG_PATTERN.test(hook)) {
    dealbreakers.push('Hindari hashtag di dalam kalimat hook.');
  }
  if (EMOJI_PATTERN.test(hook)) {
    dealbreakers.push('Hindari emoji di teks hook utama agar tetap tajam.');
  }

  const checks: HookPropertyScore[] = [
    { id: 'LENGTH', label: 'Panjang (<= 3d)', score: Math.round(lengthScore), detail: lengthDetail },
    { id: 'SPECIFICITY', label: 'Kekonkretan', score: Math.round(specificityScore), detail: specificityDetail },
    { id: 'STAKES', label: 'Tensi / Kontras', score: Math.round(stakesScore), detail: stakesDetail },
    { id: 'FRONTLOAD', label: 'Frontload Pemicu', score: Math.round(frontloadScore), detail: frontloadDetail },
    { id: 'ADDRESS', label: 'Tarikan Pembaca', score: Math.round(addressScore), detail: addressDetail },
  ];

  const scores = checks.map((c) => c.score);
  const meanScore = scores.reduce((a, b) => a + b, 0) / scores.length;
  const minScore = Math.min(...scores);
  const finalScore = Math.round(
    clamp(meanScore * 0.6 + minScore * 0.4 - dealbreakers.length * 15)
  );
  const verdict =
    finalScore >= 70 && minScore >= 55 && dealbreakers.length === 0
      ? 'STRONG'
      : finalScore >= 50
        ? 'OK'
        : 'WEAK';

  const weakest = checks.reduce((lowest, current) =>
    current.score < lowest.score ? current : lowest
  ).id;

  return {
    hook,
    score: finalScore,
    verdict,
    checks,
    weakest,
    dealbreakers,
  };
}
