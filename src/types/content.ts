export type ContentStatus =
  | 'ide'
  | 'skrip_siap'
  | 'syuting_visual'
  | 'scheduled'
  | 'tayang';

export type ContentPillar =
  | 'Hot Take'
  | 'Kuda Troya'
  | 'Event Radar'
  | 'Gonzo Immersion';

export interface PublishChecklist {
  uploadTiktok: boolean;
  uploadIg: boolean;
  shareStory: boolean;
  tagBrandEo: boolean;
}

export type ChecklistKey = keyof PublishChecklist;

export type ScriptMode = 'carousel' | 'reels' | 'story' | 'repurpose';

export interface ScriptSlide {
  slideNumber: number;
  text: string;
}

export type ScriptLengthMode = 'pendek' | 'panjang';

export type SlideCountOption = 'auto' | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface GeneratedScriptResponse {
  slides: ScriptSlide[];
  caption: string;
  suggestedTags: string[];
}

export interface ReelBeatItem {
  beatNumber: number;
  spokenText: string;
  visualCue: string;
}

export interface GeneratedReelResponse {
  beats: ReelBeatItem[];
  caption: string;
  suggestedTags: string[];
}

export interface StoryFrameItem {
  frameNumber: number;
  visual: string;
  text: string;
  sticker: string;
}

export interface GeneratedStoryResponse {
  frames: StoryFrameItem[];
  followUpAction: string;
}

export interface RepurposeExtractCounts {
  claims: number;
  numbers: number;
  stories: number;
  mechanisms: number;
  mistakes: number;
  quotableLines: number;
}

export interface RepurposePlanItem {
  dayLabel: string;
  format: 'carousel' | 'reels' | 'story';
  pillar: 'Hot Take' | 'Kuda Troya Brand' | 'Event Radar' | 'Gonzo Immersion';
  hookFormula: string;
  hook: string;
  angle: string;
  sourceSnippet: string;
}

export interface GeneratedRepurposeResponse {
  counts: RepurposeExtractCounts;
  plan: RepurposePlanItem[];
}

export interface ContentItem {
  id: string;
  title: string;
  pillar: ContentPillar;
  status: ContentStatus;
  targetDate: string; // Local YYYY-MM-DD
  checklist: PublishChecklist;
  notes?: string;
  format?: 'carousel' | 'reels' | 'story';
  slides?: ScriptSlide[];
  reelBeats?: ReelBeatItem[];
  storyFrames?: StoryFrameItem[];
  caption?: string;
  suggestedTags?: string[];
  scriptVersion?: ScriptLengthMode;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export type ContentItemInput = Omit<
  ContentItem,
  'id' | 'order' | 'createdAt' | 'updatedAt'
>;
