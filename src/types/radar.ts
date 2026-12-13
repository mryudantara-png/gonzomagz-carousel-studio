export type RadarPillar =
  | 'Fashion & Footwear'
  | 'Running Culture'
  | 'Musik & Konser'
  | 'Pop Culture';

export type RadarMomentum = 'Early Wave' | 'Peaking';

export type RadarSourceType = 'rss' | 'youtube';

export interface RadarSource {
  id: string;
  name: string;
  type: RadarSourceType;
  url: string;
  channelId?: string;
  enabled: boolean;
}

export interface TrendCard {
  id: string;
  title: string;
  pillar: RadarPillar;
  momentum: RadarMomentum;
  summary: string;
  gonzoAngle: string;
  recommendedFormat: string;
  sourceUrl: string;
  sourceTitle: string;
  createdAt: string;
}

export interface RadarStats {
  sourcesChecked: number;
  rawItemsFetched: number;
  newItemsSentToAi: number;
}

export interface RadarCacheData {
  trends: TrendCard[];
  processedUrls: string[];
  lastRefreshedAt: string | null;
  stats?: RadarStats;
}

export interface ScriptStudioDraft {
  title: string;
  pillar: RadarPillar;
  summary: string;
  gonzoAngle: string;
  recommendedFormat: string;
  sourceUrl: string;
  sourceTitle: string;
}
