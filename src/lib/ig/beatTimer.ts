export interface BeatTimingRow {
  beatNumber: number;
  startSeconds: number;
  timecode: string;
  duration: number;
  words: number;
  concreteCount: number;
  label: 'HOOK' | 'MID' | 'CLOSE' | '';
  flags: string[];
}

export interface BeatSheetReport {
  wpm: number;
  targetSeconds?: number;
  totalSeconds: number;
  totalWords: number;
  rows: BeatTimingRow[];
  hasReplayLoop: boolean;
  loopKeywords: string[];
  notes: string[];
}

const HOOK_WINDOW = 3.0;
const MAX_BEAT = 4.0;
const CONCRETE_REGEX =
  /\bRp\.?\s?\d+|\$\s?\d|\b\d[\d.,]*\b|(?<!^)\b[A-Z][a-zA-Z]{2,}\b/g;

const STOPWORDS = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'ini', 'itu', 'untuk', 'dengan', 'pada',
  'atau', 'jadi', 'bukan', 'tidak', 'akan', 'bisa', 'ada', 'juga', 'karena',
  'saat', 'lebih', 'hanya', 'cuma', 'dalam', 'kita', 'kamu', 'mereka', 'the',
  'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was',
]);

function formatTimecode(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toFixed(1).padStart(4, '0')}`;
}

function tokenizeWords(text: string): string[] {
  return text.match(/[A-Za-zÀ-ÖØ-öø-ÿ0-9$%'-]+/g) ?? [];
}

export function analyzeReelBeats(
  beatLines: string[],
  wpm = 165,
  targetSeconds?: number
): BeatSheetReport {
  const wps = wpm / 60;
  const rows: BeatTimingRow[] = [];
  let clock = 0;

  for (let i = 0; i < beatLines.length; i++) {
    const text = beatLines[i].trim();
    const words = tokenizeWords(text);
    const wordCount = words.length;
    const duration = Number((wordCount / wps).toFixed(2));
    const concreteCount = (text.match(CONCRETE_REGEX) ?? []).length;

    rows.push({
      beatNumber: i + 1,
      startSeconds: Number(clock.toFixed(2)),
      timecode: formatTimecode(clock),
      duration,
      words: wordCount,
      concreteCount,
      label: '',
      flags: [],
    });

    clock += duration;
  }

  const totalSeconds = Number(clock.toFixed(1));
  const totalWords = rows.reduce((sum, r) => sum + r.words, 0);

  if (rows.length > 0) {
    for (const row of rows) {
      if (row.beatNumber === 1 || row.startSeconds + row.duration <= HOOK_WINDOW) {
        row.label = 'HOOK';
      }
    }
    rows[rows.length - 1].label = 'CLOSE';
    const half = totalSeconds / 2;
    for (const row of rows) {
      if (!row.label && row.startSeconds <= half && half < row.startSeconds + row.duration) {
        row.label = 'MID';
      }
    }
  }

  const notes: string[] = [];
  if (rows[0] && rows[0].duration > HOOK_WINDOW) {
    rows[0].flags.push(`Hook ${rows[0].duration.toFixed(1)}d (> 3.0d)`);
    notes.push(
      `Beat 1 berdurasi ${rows[0].duration.toFixed(1)} detik. Pangkas ke maksimal ${Math.floor(HOOK_WINDOW * wps)} kata agar hook selesai sebelum jari penonton men-scroll.`
    );
  }

  const slowBeats = rows.filter((r) => r.duration > MAX_BEAT);
  for (const r of slowBeats) {
    r.flags.push(`${r.duration.toFixed(1)}d terlalu panjang`);
  }
  if (slowBeats.length > 0) {
    notes.push(
      `Beat ${slowBeats.map((b) => b.beatNumber).join(', ')} melebihi 4 detik — pecah kalimat atau ganti visual B-roll di tengah beat.`
    );
  }

  // Loop check between beat 1 and final beat
  let loopKeywords: string[] = [];
  if (beatLines.length >= 2) {
    const firstSet = new Set(
      tokenizeWords(beatLines[0])
        .map((w) => w.toLowerCase())
        .filter((w) => w.length >= 4 && !STOPWORDS.has(w))
    );
    const lastSet = new Set(
      tokenizeWords(beatLines[beatLines.length - 1])
        .map((w) => w.toLowerCase())
        .filter((w) => w.length >= 4 && !STOPWORDS.has(w))
    );
    loopKeywords = Array.from(firstSet).filter((w) => lastSet.has(w));
    if (loopKeywords.length > 0) {
      notes.push(
        `Replay loop aktif: beat penutup menggemakan kata "${loopKeywords.slice(0, 2).join(', ')}" dari hook pembuka.`
      );
    } else {
      notes.push(
        'Belum ada replay loop: pertimbangkan mengulang 1 kata kunci dari Beat 1 di kalimat penutup.'
      );
    }
  }

  if (targetSeconds && totalSeconds > 0) {
    const delta = totalSeconds - targetSeconds;
    if (Math.abs(delta) <= targetSeconds * 0.12) {
      notes.push(`Durasi pas (${totalSeconds.toFixed(1)}d vs target ${targetSeconds}d).`);
    } else if (delta > 0) {
      notes.push(
        `Lebih panjang ${delta.toFixed(1)}d dari target ${targetSeconds}d. Potong sekitar ${Math.round(delta * wps)} kata.`
      );
    } else {
      notes.push(
        `Lebih pendek ${(-delta).toFixed(1)}d dari target ${targetSeconds}d (ringkas biasanya lebih kuat).`
      );
    }
  }

  return {
    wpm,
    targetSeconds,
    totalSeconds,
    totalWords,
    rows,
    hasReplayLoop: loopKeywords.length > 0,
    loopKeywords,
    notes,
  };
}
