import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { RadarCacheData } from '@/types/radar';

const WORKSPACE_CACHE_PATH = path.join(process.cwd(), '.radar-cache.json');
const TMP_CACHE_PATH = path.join(os.tmpdir(), 'gonzomagz-radar-cache.json');

const EMPTY_CACHE: RadarCacheData = {
  trends: [],
  processedUrls: [],
  lastRefreshedAt: null,
};

let memoryCache: RadarCacheData | null = null;

function isValidCacheObject(data: unknown): data is RadarCacheData {
  if (!data || typeof data !== 'object') return false;
  const record = data as Record<string, unknown>;
  return Array.isArray(record.trends) && Array.isArray(record.processedUrls);
}

export async function readRadarCache(): Promise<RadarCacheData> {
  if (memoryCache) {
    return memoryCache;
  }

  for (const filePath of [WORKSPACE_CACHE_PATH, TMP_CACHE_PATH]) {
    try {
      const raw = await fs.readFile(filePath, 'utf-8');
      const parsed: unknown = JSON.parse(raw);
      if (isValidCacheObject(parsed)) {
        memoryCache = parsed;
        return parsed;
      }
    } catch {
      // File doesn't exist yet or unreadable
    }
  }

  return EMPTY_CACHE;
}

export async function writeRadarCache(data: RadarCacheData): Promise<void> {
  memoryCache = data;
  const serialized = JSON.stringify(data, null, 2);

  try {
    await fs.writeFile(WORKSPACE_CACHE_PATH, serialized, 'utf-8');
    return;
  } catch {
    // Fallback to tmpdir on read-only serverless filesystems
  }

  try {
    await fs.writeFile(TMP_CACHE_PATH, serialized, 'utf-8');
  } catch {
    // Keep memoryCache as last resort
  }
}
