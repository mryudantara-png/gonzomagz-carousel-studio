import type { ChecklistKey, ContentPillar, ContentStatus, PublishChecklist } from '@/types/content';

export interface KanbanColumnConfig {
  id: ContentStatus;
  label: string;
  description: string;
}

export const KANBAN_COLUMNS: KanbanColumnConfig[] = [
  { id: 'ide', label: 'Ide', description: 'Gagasan mentah & observasi awal' },
  { id: 'skrip_siap', label: 'Skrip Siap', description: 'Naskah final siap eksekusi' },
  { id: 'syuting_visual', label: 'Syuting/Visual', description: 'Produksi video atau layout slide' },
  { id: 'scheduled', label: 'Scheduled', description: 'Siap tayang di antrean jadwal' },
  { id: 'tayang', label: 'Tayang', description: 'Sudah terbit & terdistribusi' },
];

export interface PillarConfig {
  id: ContentPillar;
  label: ContentPillar;
  badgeClass: string;
  dotClass: string;
}

export const CONTENT_PILLARS: PillarConfig[] = [
  {
    id: 'Hot Take',
    label: 'Hot Take',
    badgeClass: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    dotClass: 'bg-[#DC2626]',
  },
  {
    id: 'Kuda Troya',
    label: 'Kuda Troya',
    badgeClass: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
    dotClass: 'bg-[#2563EB]',
  },
  {
    id: 'Event Radar',
    label: 'Event Radar',
    badgeClass: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    dotClass: 'bg-[#D97706]',
  },
  {
    id: 'Gonzo Immersion',
    label: 'Gonzo Immersion',
    badgeClass: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]',
    dotClass: 'bg-[#7C3AED]',
  },
];

export const PILLAR_STYLE_MAP: Record<ContentPillar, PillarConfig> = {
  'Hot Take': CONTENT_PILLARS[0],
  'Kuda Troya': CONTENT_PILLARS[1],
  'Event Radar': CONTENT_PILLARS[2],
  'Gonzo Immersion': CONTENT_PILLARS[3],
};

export interface ChecklistItemConfig {
  key: ChecklistKey;
  label: string;
}

export const CHECKLIST_ITEMS: ChecklistItemConfig[] = [
  { key: 'uploadTiktok', label: 'Upload TikTok' },
  { key: 'uploadIg', label: 'Upload IG' },
  { key: 'shareStory', label: 'Share Story' },
  { key: 'tagBrandEo', label: 'Tag Brand/EO' },
];

export const DEFAULT_CHECKLIST: PublishChecklist = {
  uploadTiktok: false,
  uploadIg: false,
  shareStory: false,
  tagBrandEo: false,
};

export interface NavItemConfig {
  label: string;
  href: string;
  iconName: 'radar' | 'file-text' | 'kanban' | 'layers';
}

export const NAV_ITEMS: NavItemConfig[] = [
  { label: 'Trend Radar', href: '/trend-radar', iconName: 'radar' },
  { label: 'Script Studio', href: '/script-studio', iconName: 'file-text' },
  { label: 'Production Board', href: '/production-board', iconName: 'kanban' },
  { label: 'Carousel Studio', href: '/carousel-studio', iconName: 'layers' },
];
