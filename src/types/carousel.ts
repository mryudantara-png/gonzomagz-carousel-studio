export type CarouselThemeId =
  | 'archive-editorial'
  | 'warm-editorial'
  | 'dark-zine'
  | 'photo-overlay';

export type TextPosition = 'top' | 'center' | 'bottom';

export type TextAlign = 'left' | 'center' | 'right';

export type TextScaleMode = 'large' | 'large-small' | 'small';

export interface CarouselChromeVisibility {
  showLogo: boolean;
  showSlideNumber: boolean;
  showFooterTag: boolean;
  showSwipeCue: boolean;
  showDividers: boolean;
}

export interface SlidePhotoConfig {
  objectUrl: string;
  fileName: string;
  zoom: number; // 1.0 to 2.5
  offsetX: number; // -50 to 50 (%)
  offsetY: number; // -50 to 50 (%)
}

export interface CarouselSlideState {
  id: string;
  text: string;
  subtitle?: string;
  textScaleMode?: TextScaleMode;
  textPosition?: TextPosition;
  textAlign?: TextAlign;
  highlightQuote?: string;
  photo?: SlidePhotoConfig;
}

export interface CarouselRenderOptions {
  theme: CarouselThemeId;
  slideIndex: number;
  totalSlides: number;
  pillarLabel: string;
  textPosition: TextPosition;
  textAlign: TextAlign;
  textScaleMode: TextScaleMode;
  overlayOpacity: number; // 0.35 to 0.9
  visibility: CarouselChromeVisibility;
}
