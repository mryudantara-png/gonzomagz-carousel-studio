import { DEFAULT_CHECKLIST } from '@/lib/constants';
import { addDays, getMondayOfWeek, toLocalISODate } from '@/lib/dateUtils';
import type { ContentItem, ContentItemInput } from '@/types/content';

export const STORAGE_KEY = 'gonzomagz_studio_contents_v1';

/**
 * Abstraction designed for seamless migration from localStorage to Firebase Firestore.
 */
export interface ContentRepository {
  getAll(): Promise<ContentItem[]>;
  saveAll(items: ContentItem[]): Promise<void>;
  create(input: ContentItemInput): Promise<ContentItem>;
  update(id: string, patch: Partial<ContentItem>): Promise<ContentItem | null>;
  remove(id: string): Promise<void>;
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `gm_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createInitialSeedData(referenceDate: Date = new Date()): ContentItem[] {
  const monday = getMondayOfWeek(referenceDate);
  const nowIso = new Date().toISOString();

  const dayIso = (offset: number) => toLocalISODate(addDays(monday, offset));

  return [
    {
      id: 'seed-01',
      title: 'Kenapa Sepatu Lari Rp 4 Jutaan Mendadak Jadi Seragam Ngopi Akhir Pekan?',
      pillar: 'Hot Take',
      status: 'tayang',
      targetDate: dayIso(0), // Senin
      checklist: {
        uploadTiktok: true,
        uploadIg: true,
        shareStory: true,
        tagBrandEo: true,
      },
      notes: 'Angle observasi kultur lari di SCBD & Kemang. Pakai pacing pendek.',
      order: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'seed-02',
      title: 'Pop-Up Market Weekend Ini: Mana Tenant Lokal yang Layak Disambangi?',
      pillar: 'Event Radar',
      status: 'scheduled',
      targetDate: dayIso(1), // Selasa
      checklist: {
        uploadTiktok: true,
        uploadIg: true,
        shareStory: false,
        tagBrandEo: true,
      },
      notes: 'Pastikan tag akun penyelenggara dan 3 brand lokal kurasi.',
      order: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'seed-03',
      title: 'Di Balik Rilisan Sepatu IShowSpeed: Saat Produk Kalah Cepat dari Meme',
      pillar: 'Kuda Troya',
      status: 'syuting_visual',
      targetDate: dayIso(2), // Rabu
      checklist: {
        uploadTiktok: false,
        uploadIg: false,
        shareStory: false,
        tagBrandEo: false,
      },
      notes: 'Siapkan 5 slide carousel versi pendek + B-roll siluet sepatu foam.',
      order: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'seed-04',
      title: '24 Jam di Belakang Panggung Gigs Independen: Keringat, Kabel, dan Merch Ludes',
      pillar: 'Gonzo Immersion',
      status: 'skrip_siap',
      targetDate: dayIso(3), // Kamis
      checklist: {
        uploadTiktok: false,
        uploadIg: false,
        shareStory: false,
        tagBrandEo: false,
      },
      notes: 'Naskah suara sudah dikunci. Butuh cut foto 4:5 dari dokumentasi lapangan.',
      order: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'seed-05',
      title: 'Jaket Gorpcore di Cuaca 33 Derajat: Fungsional atau Sekadar Kostum Skena?',
      pillar: 'Hot Take',
      status: 'ide',
      targetDate: dayIso(5), // Sabtu (Jumat & Minggu sengaja kosong sebagai slot terbuka)
      checklist: { ...DEFAULT_CHECKLIST },
      notes: 'Bandingkan harga shell jacket outdoor dengan pemakaian harian di Jakarta.',
      order: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'seed-06',
      title: 'Anatomi Drop Kaus Band Vintage: Kenapa Harga Seken Bisa Tembus Dua Digit?',
      pillar: 'Kuda Troya',
      status: 'ide',
      targetDate: dayIso(0),
      checklist: { ...DEFAULT_CHECKLIST },
      notes: 'Backlog cadangan untuk awal minggu atau pengisi slot kosong.',
      order: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

function readFromStorage(): ContentItem[] {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createInitialSeedData();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      const seed = createInitialSeedData();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return parsed as ContentItem[];
  } catch {
    return createInitialSeedData();
  }
}

function writeToStorage(items: ContentItem[]): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export const localStorageContentRepository: ContentRepository = {
  async getAll(): Promise<ContentItem[]> {
    return readFromStorage();
  },

  async saveAll(items: ContentItem[]): Promise<void> {
    writeToStorage(items);
  },

  async create(input: ContentItemInput): Promise<ContentItem> {
    const existing = readFromStorage();
    const sameColumnCount = existing.filter((item) => item.status === input.status).length;
    const nowIso = new Date().toISOString();

    const created: ContentItem = {
      ...input,
      id: generateId(),
      order: sameColumnCount,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const next = [created, ...existing];
    writeToStorage(next);
    return created;
  },

  async update(id: string, patch: Partial<ContentItem>): Promise<ContentItem | null> {
    const existing = readFromStorage();
    let updatedItem: ContentItem | null = null;
    const nowIso = new Date().toISOString();

    const next = existing.map((item) => {
      if (item.id !== id) return item;
      updatedItem = {
        ...item,
        ...patch,
        id: item.id,
        updatedAt: nowIso,
      };
      return updatedItem;
    });

    if (updatedItem) {
      writeToStorage(next);
    }
    return updatedItem;
  },

  async remove(id: string): Promise<void> {
    const existing = readFromStorage();
    const next = existing.filter((item) => item.id !== id);
    writeToStorage(next);
  },
};
