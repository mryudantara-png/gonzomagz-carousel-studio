import type { RadarPillar, RadarSource } from '@/types/radar';

export const RADAR_PILLARS: RadarPillar[] = [
  'Fashion & Footwear',
  'Running Culture',
  'Musik & Konser',
  'Pop Culture',
];

export const RADAR_SOURCES_STORAGE_KEY = 'gonzomagz_radar_sources_v1';
export const RADAR_CACHE_STORAGE_KEY = 'gonzomagz_radar_cache_v1';
export const RADAR_DISMISSED_STORAGE_KEY = 'gonzomagz_radar_dismissed_v1';
export const SCRIPT_DRAFT_SESSION_KEY = 'gonzomagz_studio_script_draft_v1';

export function buildYouTubeFeedUrl(channelId: string): string {
  return `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(
    channelId.trim()
  )}`;
}

export const DEFAULT_RADAR_SOURCES: RadarSource[] = [
  {
    id: 'gnews-fashion-lokal',
    name: 'Google News · Brand Fashion Lokal',
    type: 'rss',
    url: 'https://news.google.com/rss/search?q=%22brand+fashion+lokal%22+OR+streetwear+indonesia&hl=id&gl=ID&ceid=ID:id',
    enabled: true,
  },
  {
    id: 'gnews-event-lari',
    name: 'Google News · Event Lari Indonesia',
    type: 'rss',
    url: 'https://news.google.com/rss/search?q=%22event+lari+indonesia%22+OR+maraton+indonesia&hl=id&gl=ID&ceid=ID:id',
    enabled: true,
  },
  {
    id: 'gnews-konser-musik',
    name: 'Google News · Konser Musik Indonesia',
    type: 'rss',
    url: 'https://news.google.com/rss/search?q=%22konser+musik+indonesia%22+OR+festival+musik+jakarta&hl=id&gl=ID&ceid=ID:id',
    enabled: true,
  },
  {
    id: 'yt-hypebeast',
    name: 'YouTube · Hypebeast',
    type: 'youtube',
    channelId: 'UCmd52DyhaO4E1Cvy4RrHuew',
    url: buildYouTubeFeedUrl('UCmd52DyhaO4E1Cvy4RrHuew'),
    enabled: true,
  },
  {
    id: 'yt-complex',
    name: 'YouTube · Complex',
    type: 'youtube',
    channelId: 'UCE_--R1P5-kfBzHTca0dsnw',
    url: buildYouTubeFeedUrl('UCE_--R1P5-kfBzHTca0dsnw'),
    enabled: true,
  },
];
