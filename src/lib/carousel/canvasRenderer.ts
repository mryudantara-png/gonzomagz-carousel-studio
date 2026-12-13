import type {
  CarouselRenderOptions,
  CarouselSlideState,
  TextAlign,
  TextPosition,
  TextScaleMode,
} from '@/types/carousel';

export const CANVAS_WIDTH = 1080;
export const CANVAS_HEIGHT = 1350;

const SANS_FONT = '"Inter Variable", "Inter", system-ui, -apple-system, sans-serif';
const SERIF_FONT = 'Georgia, "Times New Roman", serif';
const CONDENSED_FONT =
  '"Barlow Condensed", "Inter Variable", "Helvetica Neue", Arial, sans-serif';

export const ARCHIVE_PALETTE = {
  warmPaper: '#F4F3EF',
  inkBlack: '#141414',
  signalOrange: '#FF3B00',
  concreteGrey: '#8A8985',
  forestGreen: '#1B4332',
} as const;

const IMAGE_CACHE = new Map<string, HTMLImageElement>();

export async function loadImage(url: string): Promise<HTMLImageElement> {
  const cached = IMAGE_CACHE.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return cached;
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      IMAGE_CACHE.set(url, img);
      resolve(img);
    };
    img.onerror = () => {
      reject(new Error('Gagal memuat gambar lokal.'));
    };
    img.src = url;
  });
}

export function evictCachedImage(url: string): void {
  IMAGE_CACHE.delete(url);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tracking: number,
  align: 'left' | 'right' = 'left'
): void {
  const chars = Array.from(text);
  if (chars.length === 0) return;

  const totalWidth =
    chars.reduce((acc, ch) => acc + ctx.measureText(ch).width, 0) +
    tracking * Math.max(0, chars.length - 1);

  let cursorX = align === 'right' ? x - totalWidth : x;
  const previousAlign = ctx.textAlign;
  ctx.textAlign = 'left';

  for (const ch of chars) {
    ctx.fillText(ch, cursorX, y);
    cursorX += ctx.measureText(ch).width + tracking;
  }

  ctx.textAlign = previousAlign;
}

function breakLongWord(
  ctx: CanvasRenderingContext2D,
  word: string,
  maxWidth: number
): string[] {
  const parts: string[] = [];
  let current = '';
  for (const ch of Array.from(word)) {
    const candidate = current + ch;
    if (ctx.measureText(candidate).width > maxWidth && current.length > 0) {
      parts.push(current);
      current = ch;
    } else {
      current = candidate;
    }
  }
  if (current) parts.push(current);
  return parts;
}

function wrapParagraphs(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const rawLines = text.split(/\r?\n/);
  const lines: string[] = [];

  for (let pIdx = 0; pIdx < rawLines.length; pIdx++) {
    const paragraph = rawLines[pIdx].trim();
    if (!paragraph) {
      if (lines.length > 0 && lines[lines.length - 1] !== '') {
        lines.push('');
      }
      continue;
    }

    const words = paragraph.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      if (ctx.measureText(word).width > maxWidth) {
        if (currentLine) {
          lines.push(currentLine);
          currentLine = '';
        }
        const chunks = breakLongWord(ctx, word, maxWidth);
        for (let i = 0; i < chunks.length - 1; i++) {
          lines.push(chunks[i]);
        }
        currentLine = chunks[chunks.length - 1] ?? '';
        continue;
      }

      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) lines.push(currentLine);
        currentLine = word;
      }
    }

    if (currentLine) {
      lines.push(currentLine);
    }

    if (pIdx < rawLines.length - 1 && lines[lines.length - 1] !== '') {
      lines.push('');
    }
  }

  while (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }

  return lines;
}

interface TextFitResult {
  fontSize: number;
  lineHeight: number;
  lines: string[];
  totalHeight: number;
}

function fitTextInBox(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxHeight: number,
  fontFamily: string,
  fontWeight: number | string,
  maxFontSize: number,
  minFontSize: number,
  lineHeightMultiplier: number
): TextFitResult {
  const safeText = text.trim() || 'Tulis atau pilih teks slide untuk melihat preview.';

  for (let size = maxFontSize; size >= minFontSize; size -= 2) {
    ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
    const lines = wrapParagraphs(ctx, safeText, maxWidth);
    const lineHeight = Math.round(size * lineHeightMultiplier);
    const totalHeight = lines.reduce(
      (sum, line) => sum + (line === '' ? Math.round(lineHeight * 0.55) : lineHeight),
      0
    );

    if (totalHeight <= maxHeight) {
      return { fontSize: size, lineHeight, lines, totalHeight };
    }
  }

  ctx.font = `${fontWeight} ${minFontSize}px ${fontFamily}`;
  const lines = wrapParagraphs(ctx, safeText, maxWidth);
  const lineHeight = Math.round(minFontSize * lineHeightMultiplier);
  const totalHeight = lines.reduce(
    (sum, line) => sum + (line === '' ? Math.round(lineHeight * 0.55) : lineHeight),
    0
  );
  return { fontSize: minFontSize, lineHeight, lines, totalHeight };
}

function drawCroppedPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  zoom: number,
  offsetX: number,
  offsetY: number
): void {
  const imgW = img.naturalWidth || img.width;
  const imgH = img.naturalHeight || img.height;
  if (!imgW || !imgH) return;

  const baseScale = Math.max(boxW / imgW, boxH / imgH);
  const scale = baseScale * Math.max(1, zoom);
  const drawW = imgW * scale;
  const drawH = imgH * scale;

  const extraX = Math.max(0, drawW - boxW);
  const extraY = Math.max(0, drawH - boxH);

  const drawX = boxX - extraX / 2 + (offsetX / 100) * extraX;
  const drawY = boxY - extraY / 2 + (offsetY / 100) * extraY;

  ctx.save();
  ctx.beginPath();
  ctx.rect(boxX, boxY, boxW, boxH);
  ctx.clip();
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  ctx.restore();
}

function drawFittedLines(
  ctx: CanvasRenderingContext2D,
  fit: TextFitResult,
  boxX: number,
  boxWidth: number,
  startY: number,
  fontFamily: string,
  fontWeight: number | string,
  color: string,
  align: TextAlign = 'left'
): void {
  ctx.font = `${fontWeight} ${fit.fontSize}px ${fontFamily}`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  ctx.textAlign = align;

  const anchorX =
    align === 'center'
      ? boxX + boxWidth / 2
      : align === 'right'
        ? boxX + boxWidth
        : boxX;

  let cursorY = startY;
  for (const line of fit.lines) {
    if (line === '') {
      cursorY += Math.round(fit.lineHeight * 0.55);
      continue;
    }
    ctx.fillText(line, anchorX, cursorY);
    cursorY += fit.lineHeight;
  }
  ctx.textAlign = 'left';
}

function computeVerticalStartY(
  position: TextPosition,
  boxTop: number,
  boxHeight: number,
  contentHeight: number
): number {
  if (position === 'top') return boxTop;
  if (position === 'bottom') {
    return boxTop + Math.max(0, boxHeight - contentHeight);
  }
  return boxTop + Math.max(0, (boxHeight - contentHeight) / 2);
}

function splitHeadlineAndBody(rawText: string): {
  headline: string;
  body: string;
} {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { headline: 'THE ARCHIVE ERA', body: '' };
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length >= 2) {
    return {
      headline: lines[0],
      body: lines.slice(1).join('\n'),
    };
  }

  const sentences = trimmed
    .split(/(?<=[.?!])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length >= 2) {
    return {
      headline: sentences[0].replace(/[.]+$/, ''),
      body: sentences.slice(1).join(' '),
    };
  }

  return { headline: trimmed, body: '' };
}

interface EditorialBlockConfig {
  text: string;
  subtitle?: string;
  scaleMode: TextScaleMode;
  position: TextPosition;
  align: TextAlign;
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  headlineFont: string;
  bodyFont: string;
  primaryColor: string;
  secondaryColor: string;
  compact?: boolean;
}

function renderEditorialTextBlock(
  ctx: CanvasRenderingContext2D,
  cfg: EditorialBlockConfig
): { startY: number; totalHeight: number } {
  const explicitSub = cfg.subtitle?.trim() ?? '';

  if (cfg.scaleMode === 'large') {
    const mainText = (cfg.text.trim() || 'TULIS HEADLINE SLIDE').toUpperCase();
    const headMax = cfg.compact ? 64 : 92;
    const headMin = cfg.compact ? 34 : 44;

    if (explicitSub) {
      const headFit = fitTextInBox(
        ctx,
        mainText,
        cfg.boxW,
        Math.round(cfg.boxH * 0.72),
        cfg.headlineFont,
        700,
        headMax,
        headMin,
        1.04
      );
      const subFit = fitTextInBox(
        ctx,
        explicitSub,
        cfg.boxW,
        Math.round(cfg.boxH * 0.25),
        cfg.bodyFont,
        400,
        cfg.compact ? 30 : 36,
        20,
        1.36
      );
      const gap = 22;
      const totalHeight = headFit.totalHeight + gap + subFit.totalHeight;
      const startY = computeVerticalStartY(
        cfg.position,
        cfg.boxY,
        cfg.boxH,
        totalHeight
      );
      drawFittedLines(
        ctx,
        headFit,
        cfg.boxX,
        cfg.boxW,
        startY,
        cfg.headlineFont,
        700,
        cfg.primaryColor,
        cfg.align
      );
      drawFittedLines(
        ctx,
        subFit,
        cfg.boxX,
        cfg.boxW,
        startY + headFit.totalHeight + gap,
        cfg.bodyFont,
        400,
        cfg.secondaryColor,
        cfg.align
      );
      return { startY, totalHeight };
    }

    const fit = fitTextInBox(
      ctx,
      mainText,
      cfg.boxW,
      cfg.boxH,
      cfg.headlineFont,
      700,
      headMax,
      headMin,
      1.04
    );
    const startY = computeVerticalStartY(
      cfg.position,
      cfg.boxY,
      cfg.boxH,
      fit.totalHeight
    );
    drawFittedLines(
      ctx,
      fit,
      cfg.boxX,
      cfg.boxW,
      startY,
      cfg.headlineFont,
      700,
      cfg.primaryColor,
      cfg.align
    );
    return { startY, totalHeight: fit.totalHeight };
  }

  if (cfg.scaleMode === 'large-small') {
    const split = splitHeadlineAndBody(cfg.text);
    const headlineText = (
      explicitSub ? cfg.text.trim() : split.headline
    ).toUpperCase();
    const subText = explicitSub || split.body;

    const headFit = fitTextInBox(
      ctx,
      headlineText,
      cfg.boxW,
      subText ? Math.round(cfg.boxH * 0.68) : cfg.boxH,
      cfg.headlineFont,
      700,
      cfg.compact ? 58 : 76,
      cfg.compact ? 32 : 40,
      1.05
    );

    if (!subText) {
      const startY = computeVerticalStartY(
        cfg.position,
        cfg.boxY,
        cfg.boxH,
        headFit.totalHeight
      );
      drawFittedLines(
        ctx,
        headFit,
        cfg.boxX,
        cfg.boxW,
        startY,
        cfg.headlineFont,
        700,
        cfg.primaryColor,
        cfg.align
      );
      return { startY, totalHeight: headFit.totalHeight };
    }

    const subFit = fitTextInBox(
      ctx,
      subText,
      cfg.boxW,
      Math.max(120, cfg.boxH - headFit.totalHeight - 24),
      cfg.bodyFont,
      400,
      cfg.compact ? 32 : 38,
      20,
      1.38
    );
    const gap = 22;
    const totalHeight = headFit.totalHeight + gap + subFit.totalHeight;
    const startY = computeVerticalStartY(
      cfg.position,
      cfg.boxY,
      cfg.boxH,
      totalHeight
    );

    drawFittedLines(
      ctx,
      headFit,
      cfg.boxX,
      cfg.boxW,
      startY,
      cfg.headlineFont,
      700,
      cfg.primaryColor,
      cfg.align
    );
    drawFittedLines(
      ctx,
      subFit,
      cfg.boxX,
      cfg.boxW,
      startY + headFit.totalHeight + gap,
      cfg.bodyFont,
      400,
      cfg.secondaryColor,
      cfg.align
    );
    return { startY, totalHeight };
  }

  // 'small' mode (clean sentence-case paragraph, Reference 3)
  const mainFit = fitTextInBox(
    ctx,
    cfg.text.trim() || 'Tulis paragraf slide di sini.',
    cfg.boxW,
    explicitSub ? Math.round(cfg.boxH * 0.72) : cfg.boxH,
    cfg.bodyFont,
    500,
    cfg.compact ? 36 : 46,
    22,
    1.38
  );

  if (explicitSub) {
    const subFit = fitTextInBox(
      ctx,
      explicitSub,
      cfg.boxW,
      Math.round(cfg.boxH * 0.25),
      cfg.bodyFont,
      400,
      cfg.compact ? 26 : 32,
      18,
      1.38
    );
    const gap = 18;
    const totalHeight = mainFit.totalHeight + gap + subFit.totalHeight;
    const startY = computeVerticalStartY(
      cfg.position,
      cfg.boxY,
      cfg.boxH,
      totalHeight
    );
    drawFittedLines(
      ctx,
      mainFit,
      cfg.boxX,
      cfg.boxW,
      startY,
      cfg.bodyFont,
      500,
      cfg.primaryColor,
      cfg.align
    );
    drawFittedLines(
      ctx,
      subFit,
      cfg.boxX,
      cfg.boxW,
      startY + mainFit.totalHeight + gap,
      cfg.bodyFont,
      400,
      cfg.secondaryColor,
      cfg.align
    );
    return { startY, totalHeight };
  }

  const startY = computeVerticalStartY(
    cfg.position,
    cfg.boxY,
    cfg.boxH,
    mainFit.totalHeight
  );
  drawFittedLines(
    ctx,
    mainFit,
    cfg.boxX,
    cfg.boxW,
    startY,
    cfg.bodyFont,
    500,
    cfg.primaryColor,
    cfg.align
  );
  return { startY, totalHeight: mainFit.totalHeight };
}

function drawSignalQuoteBar(
  ctx: CanvasRenderingContext2D,
  quoteText: string,
  x: number,
  y: number,
  maxWidth: number,
  align: TextAlign = 'left'
): void {
  const clean = quoteText.trim();
  if (!clean) return;

  const display =
    clean.startsWith('"') || clean.startsWith('“') ? clean : `"${clean}"`;

  let fontSize = 31;
  ctx.font = `italic 700 ${fontSize}px ${SERIF_FONT}`;
  while (fontSize > 20 && ctx.measureText(display).width > maxWidth - 36) {
    fontSize -= 2;
    ctx.font = `italic 700 ${fontSize}px ${SERIF_FONT}`;
  }

  const boxWidth = Math.min(maxWidth, ctx.measureText(display).width + 38);
  const boxHeight = 68;
  const boxX =
    align === 'center'
      ? x + (maxWidth - boxWidth) / 2
      : align === 'right'
        ? x + maxWidth - boxWidth
        : x;

  ctx.fillStyle = ARCHIVE_PALETTE.signalOrange;
  ctx.fillRect(boxX, y, boxWidth, boxHeight);

  ctx.fillStyle = ARCHIVE_PALETTE.warmPaper;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(display, boxX + 18, y + boxHeight / 2 + 1);
}

function drawBookmarkIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w / 2, y + h - 16);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function renderArchiveEditorial(
  ctx: CanvasRenderingContext2D,
  slide: CarouselSlideState,
  options: CarouselRenderOptions,
  loadedImage?: HTMLImageElement | null
): void {
  const marginX = 76;
  const contentWidth = CANVAS_WIDTH - marginX * 2;
  const isFirst = options.slideIndex === 0;
  const isLast =
    options.totalSlides > 1 && options.slideIndex === options.totalSlides - 1;
  const slideCounter = `${pad2(options.slideIndex + 1)} / ${pad2(
    Math.max(1, options.totalSlides)
  )}`;
  const pillarUpper = (options.pillarLabel || 'ARCHIVE').toUpperCase();
  const { showLogo, showSlideNumber, showFooterTag, showSwipeCue, showDividers } =
    options.visibility;

  // 1. Warm Paper background + subtle Swiss grid
  ctx.fillStyle = ARCHIVE_PALETTE.warmPaper;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.strokeStyle = 'rgba(20, 20, 20, 0.048)';
  ctx.lineWidth = 1;
  const cols = 5;
  const colStep = contentWidth / cols;
  for (let i = 1; i < cols; i++) {
    const gx = Math.round(marginX + i * colStep);
    ctx.beginPath();
    ctx.moveTo(gx, 108);
    ctx.lineTo(gx, 1220);
    ctx.stroke();
  }

  // 2. Top Masthead
  ctx.textBaseline = 'alphabetic';
  const sectionLabel = isFirst
    ? 'CULTURE REPORT'
    : isLast
      ? 'PERSPECTIVE'
      : options.slideIndex === 1
        ? 'ANALYSIS'
        : 'THE ESSENTIALS';

  if (showLogo) {
    const mastheadLeft = isFirst
      ? `GONZOMAGZ  •  ${sectionLabel}`
      : showSlideNumber
        ? `GONZOMAGZ  •  ${pad2(options.slideIndex + 1)} / ${sectionLabel}`
        : `GONZOMAGZ  •  ${sectionLabel}`;
    ctx.fillStyle = ARCHIVE_PALETTE.inkBlack;
    ctx.font = `600 18px ${SANS_FONT}`;
    drawTrackedText(ctx, mastheadLeft, marginX, 74, 2.2, 'left');
  }

  if (showFooterTag) {
    ctx.fillStyle = isFirst
      ? ARCHIVE_PALETTE.signalOrange
      : ARCHIVE_PALETTE.forestGreen;
    ctx.font = `700 18px ${SANS_FONT}`;
    drawTrackedText(
      ctx,
      `[ ${isFirst ? 'ARCHIVE' : pillarUpper} ]`,
      CANVAS_WIDTH - marginX,
      74,
      2.2,
      'right'
    );
  }

  const hasHeader = showLogo || showFooterTag;
  if (showDividers && hasHeader) {
    ctx.strokeStyle = ARCHIVE_PALETTE.inkBlack;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(marginX, 108);
    ctx.lineTo(CANVAS_WIDTH - marginX, 108);
    ctx.stroke();
  }

  const { headline, body } = splitHeadlineAndBody(slide.text);
  const effectiveSub = slide.subtitle?.trim() || body;
  const bodyTop = hasHeader ? 144 : 84;
  const hasFooter = showSlideNumber || showSwipeCue;
  const bodyBottom = hasFooter ? 1190 : 1266;

  if (isFirst) {
    if (loadedImage && slide.photo) {
      const headFit = fitTextInBox(
        ctx,
        (slide.subtitle?.trim() ? slide.text : headline).toUpperCase(),
        contentWidth,
        320,
        CONDENSED_FONT,
        700,
        92,
        46,
        1.02
      );
      drawFittedLines(
        ctx,
        headFit,
        marginX,
        contentWidth,
        bodyTop,
        CONDENSED_FONT,
        700,
        ARCHIVE_PALETTE.inkBlack,
        options.textAlign
      );

      const splitTop = Math.max(460, bodyTop + headFit.totalHeight + 30);
      const splitHeight = bodyBottom - splitTop;
      const leftColW = 428;
      const rightColX = marginX + leftColW + 36;
      const rightColW = CANVAS_WIDTH - marginX - rightColX;

      ctx.fillStyle = ARCHIVE_PALETTE.forestGreen;
      ctx.fillRect(marginX, splitTop + 6, 48, 5);

      const subCopy =
        effectiveSub ||
        slide.highlightQuote?.trim() ||
        `${pillarUpper} — observasi kultur streetwear, musik, dan lifestyle dari ruang redaksi Gonzomagz.`;
      const bodyFit = fitTextInBox(
        ctx,
        subCopy,
        leftColW,
        splitHeight - 110,
        SANS_FONT,
        400,
        32,
        21,
        1.42
      );
      drawFittedLines(
        ctx,
        bodyFit,
        marginX,
        leftColW,
        splitTop + 34,
        SANS_FONT,
        400,
        ARCHIVE_PALETTE.inkBlack,
        options.textAlign
      );

      if (effectiveSub && slide.highlightQuote?.trim()) {
        drawSignalQuoteBar(
          ctx,
          slide.highlightQuote,
          marginX,
          bodyBottom - 76,
          leftColW,
          options.textAlign
        );
      }

      drawCroppedPhoto(
        ctx,
        loadedImage,
        rightColX,
        splitTop,
        rightColW,
        splitHeight,
        slide.photo.zoom,
        slide.photo.offsetX,
        slide.photo.offsetY
      );
      ctx.strokeStyle = ARCHIVE_PALETTE.inkBlack;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rightColX, splitTop, rightColW, splitHeight);
    } else {
      renderEditorialTextBlock(ctx, {
        text: slide.text,
        subtitle: slide.subtitle,
        scaleMode: options.textScaleMode,
        position: options.textPosition,
        align: options.textAlign,
        boxX: marginX,
        boxY: bodyTop + 20,
        boxW: contentWidth,
        boxH: bodyBottom - bodyTop - 60,
        headlineFont: CONDENSED_FONT,
        bodyFont: SANS_FONT,
        primaryColor: ARCHIVE_PALETTE.inkBlack,
        secondaryColor: ARCHIVE_PALETTE.concreteGrey,
      });
    }
  } else if (isLast) {
    const bannerTop = bodyBottom - 172;
    const bannerHeight = 164;

    if (loadedImage && slide.photo) {
      const photoH = 300;
      drawCroppedPhoto(
        ctx,
        loadedImage,
        marginX,
        bodyTop,
        contentWidth,
        photoH,
        slide.photo.zoom,
        slide.photo.offsetX,
        slide.photo.offsetY
      );
      ctx.strokeStyle = ARCHIVE_PALETTE.inkBlack;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(marginX, bodyTop, contentWidth, photoH);

      renderEditorialTextBlock(ctx, {
        text: slide.text,
        subtitle: slide.subtitle,
        scaleMode: options.textScaleMode,
        position: options.textPosition,
        align: options.textAlign,
        boxX: marginX,
        boxY: bodyTop + photoH + 28,
        boxW: contentWidth,
        boxH: bannerTop - (bodyTop + photoH + 48),
        headlineFont: CONDENSED_FONT,
        bodyFont: SANS_FONT,
        primaryColor: ARCHIVE_PALETTE.inkBlack,
        secondaryColor: ARCHIVE_PALETTE.concreteGrey,
        compact: true,
      });
    } else {
      renderEditorialTextBlock(ctx, {
        text: slide.text,
        subtitle: slide.subtitle,
        scaleMode: options.textScaleMode,
        position: options.textPosition,
        align: options.textAlign,
        boxX: marginX,
        boxY: bodyTop + 10,
        boxW: contentWidth,
        boxH: bannerTop - bodyTop - 36,
        headlineFont: CONDENSED_FONT,
        bodyFont: SANS_FONT,
        primaryColor: ARCHIVE_PALETTE.inkBlack,
        secondaryColor: ARCHIVE_PALETTE.concreteGrey,
      });
    }

    ctx.fillStyle = ARCHIVE_PALETTE.signalOrange;
    ctx.fillRect(marginX, bannerTop, contentWidth, bannerHeight);
    drawBookmarkIcon(
      ctx,
      marginX + 36,
      bannerTop + 46,
      42,
      64,
      ARCHIVE_PALETTE.warmPaper
    );
    ctx.fillStyle = ARCHIVE_PALETTE.warmPaper;
    ctx.font = `700 22px ${SANS_FONT}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ['SAVE THIS', 'POST FOR', 'LATER'].forEach((line, idx) => {
      ctx.fillText(line, marginX + 106, bannerTop + 36 + idx * 30);
    });
    ctx.strokeStyle = 'rgba(244, 243, 239, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(marginX + 340, bannerTop + 28);
    ctx.lineTo(marginX + 340, bannerTop + bannerHeight - 28);
    ctx.stroke();
    ctx.fillStyle = ARCHIVE_PALETTE.warmPaper;
    ['FOLLOW @GONZOMAGZ', 'FOR CULTURE &', 'STREETWEAR REPORTS'].forEach(
      (line, idx) => {
        ctx.fillText(line, marginX + 378, bannerTop + 36 + idx * 30);
      }
    );
  } else if (loadedImage && slide.photo) {
    const headFit = fitTextInBox(
      ctx,
      (slide.subtitle?.trim() ? slide.text : headline).toUpperCase(),
      contentWidth,
      250,
      CONDENSED_FONT,
      700,
      78,
      40,
      1.04
    );
    drawFittedLines(
      ctx,
      headFit,
      marginX,
      contentWidth,
      bodyTop,
      CONDENSED_FONT,
      700,
      ARCHIVE_PALETTE.inkBlack,
      options.textAlign
    );

    const splitTop = bodyTop + headFit.totalHeight + 28;
    const splitHeight = bodyBottom - splitTop;
    const leftColW = 428;
    const rightColX = marginX + leftColW + 36;
    const rightColW = CANVAS_WIDTH - marginX - rightColX;
    const quoteReserve = slide.highlightQuote?.trim() ? 96 : 0;

    if (effectiveSub) {
      const bodyFit = fitTextInBox(
        ctx,
        effectiveSub,
        leftColW,
        splitHeight - quoteReserve - 16,
        SANS_FONT,
        400,
        32,
        21,
        1.42
      );
      const textStart = computeVerticalStartY(
        options.textPosition,
        splitTop,
        splitHeight - quoteReserve,
        bodyFit.totalHeight
      );
      drawFittedLines(
        ctx,
        bodyFit,
        marginX,
        leftColW,
        textStart,
        SANS_FONT,
        400,
        ARCHIVE_PALETTE.inkBlack,
        options.textAlign
      );
    }

    if (slide.highlightQuote?.trim()) {
      drawSignalQuoteBar(
        ctx,
        slide.highlightQuote,
        marginX,
        bodyBottom - 76,
        leftColW + 80,
        options.textAlign
      );
    }

    drawCroppedPhoto(
      ctx,
      loadedImage,
      rightColX,
      splitTop,
      rightColW,
      splitHeight,
      slide.photo.zoom,
      slide.photo.offsetX,
      slide.photo.offsetY
    );
    ctx.strokeStyle = ARCHIVE_PALETTE.inkBlack;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(rightColX, splitTop, rightColW, splitHeight);
  } else {
    const quoteReserve = slide.highlightQuote?.trim() ? 108 : 0;
    renderEditorialTextBlock(ctx, {
      text: slide.text,
      subtitle: slide.subtitle,
      scaleMode: options.textScaleMode,
      position: options.textPosition,
      align: options.textAlign,
      boxX: marginX,
      boxY: bodyTop + 10,
      boxW: contentWidth,
      boxH: bodyBottom - bodyTop - quoteReserve - 20,
      headlineFont: CONDENSED_FONT,
      bodyFont: SANS_FONT,
      primaryColor: ARCHIVE_PALETTE.inkBlack,
      secondaryColor: ARCHIVE_PALETTE.concreteGrey,
    });

    if (slide.highlightQuote?.trim()) {
      drawSignalQuoteBar(
        ctx,
        slide.highlightQuote,
        marginX,
        bodyBottom - 84,
        contentWidth,
        options.textAlign
      );
    }
  }

  // 3. Footer
  if (showDividers && hasFooter) {
    ctx.strokeStyle = ARCHIVE_PALETTE.inkBlack;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(marginX, 1220);
    ctx.lineTo(CANVAS_WIDTH - marginX, 1220);
    ctx.stroke();
  }

  ctx.textBaseline = 'alphabetic';
  if (showSlideNumber) {
    ctx.fillStyle = ARCHIVE_PALETTE.inkBlack;
    ctx.font = `600 20px ${SANS_FONT}`;
    drawTrackedText(ctx, slideCounter, marginX, 1272, 2.5, 'left');
  }

  if (showSwipeCue) {
    ctx.fillStyle = isLast
      ? ARCHIVE_PALETTE.forestGreen
      : ARCHIVE_PALETTE.inkBlack;
    ctx.font = `600 18px ${SANS_FONT}`;
    drawTrackedText(
      ctx,
      isLast ? '@GONZOMAGZ' : 'SWIPE FOR MORE →',
      CANVAS_WIDTH - marginX,
      1272,
      2.4,
      'right'
    );
  }
}

export function renderSlideToCanvas(
  canvas: HTMLCanvasElement,
  slide: CarouselSlideState,
  options: CarouselRenderOptions,
  loadedImage?: HTMLImageElement | null
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;

  const marginX = 84;
  const contentWidth = CANVAS_WIDTH - marginX * 2;
  const isLastSlide = options.slideIndex === options.totalSlides - 1;
  const slideCounter = `${pad2(options.slideIndex + 1)}/${pad2(
    Math.max(1, options.totalSlides)
  )}`;
  const footerLeft = (options.pillarLabel || 'EDITORIAL').toUpperCase();
  const footerRight = isLastSlide ? '@GONZOMAGZ' : 'SWIPE →';
  const {
    showLogo,
    showSlideNumber,
    showFooterTag,
    showSwipeCue,
    showDividers,
  } = options.visibility;

  if (options.theme === 'archive-editorial') {
    renderArchiveEditorial(ctx, slide, options, loadedImage);
    return;
  }

  if (options.theme === 'warm-editorial') {
    ctx.fillStyle = '#FFFBF8';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    const hasHeader = showLogo || showSlideNumber;
    if (showLogo) {
      ctx.fillStyle = '#111827';
      ctx.font = `600 22px ${SANS_FONT}`;
      ctx.textBaseline = 'alphabetic';
      drawTrackedText(ctx, 'GONZOMAGZ', marginX, 82, 4.5, 'left');
    }
    if (showSlideNumber) {
      ctx.fillStyle = '#6B7280';
      ctx.font = `500 22px ${SANS_FONT}`;
      ctx.textBaseline = 'alphabetic';
      drawTrackedText(ctx, slideCounter, CANVAS_WIDTH - marginX, 82, 2.5, 'right');
    }
    if (showDividers && hasHeader) {
      ctx.strokeStyle = '#E5DDD5';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(marginX, 114);
      ctx.lineTo(CANVAS_WIDTH - marginX, 114);
      ctx.stroke();
    }

    const hasFooter = showFooterTag || showSwipeCue;
    const bodyTop = hasHeader ? 154 : 84;
    const bodyBottom = hasFooter ? 1196 : 1266;

    if (loadedImage && slide.photo) {
      const photoH = 500;
      drawCroppedPhoto(
        ctx,
        loadedImage,
        marginX,
        bodyTop,
        contentWidth,
        photoH,
        slide.photo.zoom,
        slide.photo.offsetX,
        slide.photo.offsetY
      );
      ctx.strokeStyle = '#E5DDD5';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(marginX, bodyTop, contentWidth, photoH);

      renderEditorialTextBlock(ctx, {
        text: slide.text,
        subtitle: slide.subtitle,
        scaleMode: options.textScaleMode,
        position: options.textPosition,
        align: options.textAlign,
        boxX: marginX,
        boxY: bodyTop + photoH + 36,
        boxW: contentWidth,
        boxH: bodyBottom - (bodyTop + photoH + 36),
        headlineFont: CONDENSED_FONT,
        bodyFont: SERIF_FONT,
        primaryColor: '#111827',
        secondaryColor: '#6B7280',
        compact: true,
      });
    } else {
      renderEditorialTextBlock(ctx, {
        text: slide.text,
        subtitle: slide.subtitle,
        scaleMode: options.textScaleMode,
        position: options.textPosition,
        align: options.textAlign,
        boxX: marginX,
        boxY: bodyTop + 20,
        boxW: contentWidth,
        boxH: bodyBottom - bodyTop - 40,
        headlineFont: CONDENSED_FONT,
        bodyFont: SERIF_FONT,
        primaryColor: '#111827',
        secondaryColor: '#6B7280',
      });
    }

    if (showDividers && hasFooter) {
      ctx.strokeStyle = '#E5DDD5';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(marginX, 1226);
      ctx.lineTo(CANVAS_WIDTH - marginX, 1226);
      ctx.stroke();
    }

    ctx.fillStyle = '#6B7280';
    ctx.font = `600 18px ${SANS_FONT}`;
    ctx.textBaseline = 'alphabetic';
    if (showFooterTag) {
      drawTrackedText(ctx, footerLeft, marginX, 1274, 3.2, 'left');
    }
    if (showSwipeCue) {
      drawTrackedText(ctx, footerRight, CANVAS_WIDTH - marginX, 1274, 2.8, 'right');
    }
    return;
  }

  if (options.theme === 'dark-zine') {
    ctx.fillStyle = '#121212';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    if (showDividers) {
      ctx.strokeStyle = '#262626';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(42, 42, CANVAS_WIDTH - 84, CANVAS_HEIGHT - 84);
    }

    const hasHeader = showLogo || showSlideNumber;
    ctx.textBaseline = 'alphabetic';
    if (showLogo) {
      ctx.fillStyle = '#F9FAFB';
      ctx.font = `700 22px ${SANS_FONT}`;
      drawTrackedText(ctx, 'GONZOMAGZ', marginX, 96, 4.5, 'left');
    }
    if (showSlideNumber) {
      ctx.fillStyle = '#9CA3AF';
      ctx.font = `500 22px ${SANS_FONT}`;
      drawTrackedText(ctx, slideCounter, CANVAS_WIDTH - marginX, 96, 2.5, 'right');
    }
    if (showDividers && hasHeader) {
      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(marginX, 126);
      ctx.lineTo(CANVAS_WIDTH - marginX, 126);
      ctx.stroke();
    }

    const hasFooter = showFooterTag || showSwipeCue;
    const bodyTop = hasHeader ? 164 : 96;
    const bodyBottom = hasFooter ? 1190 : 1254;

    if (loadedImage && slide.photo) {
      const photoH = 490;
      drawCroppedPhoto(
        ctx,
        loadedImage,
        marginX,
        bodyTop,
        contentWidth,
        photoH,
        slide.photo.zoom,
        slide.photo.offsetX,
        slide.photo.offsetY
      );
      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(marginX, bodyTop, contentWidth, photoH);

      renderEditorialTextBlock(ctx, {
        text: slide.text,
        subtitle: slide.subtitle,
        scaleMode: options.textScaleMode,
        position: options.textPosition,
        align: options.textAlign,
        boxX: marginX,
        boxY: bodyTop + photoH + 36,
        boxW: contentWidth,
        boxH: bodyBottom - (bodyTop + photoH + 36),
        headlineFont: CONDENSED_FONT,
        bodyFont: SANS_FONT,
        primaryColor: '#F9FAFB',
        secondaryColor: '#9CA3AF',
        compact: true,
      });
    } else {
      renderEditorialTextBlock(ctx, {
        text: slide.text,
        subtitle: slide.subtitle,
        scaleMode: options.textScaleMode,
        position: options.textPosition,
        align: options.textAlign,
        boxX: marginX,
        boxY: bodyTop + 20,
        boxW: contentWidth,
        boxH: bodyBottom - bodyTop - 40,
        headlineFont: CONDENSED_FONT,
        bodyFont: SANS_FONT,
        primaryColor: '#F9FAFB',
        secondaryColor: '#9CA3AF',
      });
    }

    if (showDividers && hasFooter) {
      ctx.strokeStyle = '#374151';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(marginX, 1220);
      ctx.lineTo(CANVAS_WIDTH - marginX, 1220);
      ctx.stroke();
    }

    ctx.fillStyle = '#9CA3AF';
    ctx.font = `600 18px ${SANS_FONT}`;
    ctx.textBaseline = 'alphabetic';
    if (showFooterTag) {
      drawTrackedText(ctx, footerLeft, marginX, 1266, 3.2, 'left');
    }
    if (showSwipeCue) {
      drawTrackedText(ctx, footerRight, CANVAS_WIDTH - marginX, 1266, 2.8, 'right');
    }
    return;
  }

  // Theme 4: photo-overlay (Reset to clean monochrome dark-gradient aesthetic + adjustable black scrim)
  if (loadedImage && slide.photo) {
    drawCroppedPhoto(
      ctx,
      loadedImage,
      0,
      0,
      CANVAS_WIDTH,
      CANVAS_HEIGHT,
      slide.photo.zoom,
      slide.photo.offsetX,
      slide.photo.offsetY
    );
  } else {
    ctx.fillStyle = '#18181B';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }

  const hasHeader = showLogo || showSlideNumber;
  const hasFooter = showFooterTag || showSwipeCue;
  const strength = Math.min(0.92, Math.max(0.35, options.overlayOpacity));

  if (hasHeader) {
    const topScrim = ctx.createLinearGradient(0, 0, 0, 260);
    topScrim.addColorStop(0, 'rgba(0, 0, 0, 0.56)');
    topScrim.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = topScrim;
    ctx.fillRect(0, 0, CANVAS_WIDTH, 260);
  }

  if (options.textPosition === 'bottom') {
    const bottomScrim = ctx.createLinearGradient(0, 420, 0, CANVAS_HEIGHT);
    bottomScrim.addColorStop(0, 'rgba(0, 0, 0, 0)');
    bottomScrim.addColorStop(0.42, `rgba(0, 0, 0, ${(strength * 0.55).toFixed(2)})`);
    bottomScrim.addColorStop(1, `rgba(0, 0, 0, ${strength.toFixed(2)})`);
    ctx.fillStyle = bottomScrim;
    ctx.fillRect(0, 420, CANVAS_WIDTH, CANVAS_HEIGHT - 420);
  } else if (options.textPosition === 'top') {
    const upperScrim = ctx.createLinearGradient(0, 0, 0, 920);
    upperScrim.addColorStop(0, `rgba(0, 0, 0, ${strength.toFixed(2)})`);
    upperScrim.addColorStop(0.65, `rgba(0, 0, 0, ${(strength * 0.55).toFixed(2)})`);
    upperScrim.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = upperScrim;
    ctx.fillRect(0, 0, CANVAS_WIDTH, 920);

    if (hasFooter) {
      const footerScrim = ctx.createLinearGradient(0, 1140, 0, CANVAS_HEIGHT);
      footerScrim.addColorStop(0, 'rgba(0, 0, 0, 0)');
      footerScrim.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
      ctx.fillStyle = footerScrim;
      ctx.fillRect(0, 1140, CANVAS_WIDTH, CANVAS_HEIGHT - 1140);
    }
  } else {
    // Center-weighted smooth black scrim
    const centerScrim = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
    centerScrim.addColorStop(0, 'rgba(0, 0, 0, 0.12)');
    centerScrim.addColorStop(0.28, `rgba(0, 0, 0, ${(strength * 0.65).toFixed(2)})`);
    centerScrim.addColorStop(0.5, `rgba(0, 0, 0, ${(strength * 0.78).toFixed(2)})`);
    centerScrim.addColorStop(0.72, `rgba(0, 0, 0, ${(strength * 0.65).toFixed(2)})`);
    centerScrim.addColorStop(1, hasFooter ? 'rgba(0, 0, 0, 0.52)' : 'rgba(0, 0, 0, 0.16)');
    ctx.fillStyle = centerScrim;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }

  // Header
  ctx.textBaseline = 'alphabetic';
  if (showLogo) {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 22px ${SANS_FONT}`;
    drawTrackedText(ctx, 'GONZOMAGZ', marginX, 82, 4.5, 'left');
  }
  if (showSlideNumber) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.font = `500 22px ${SANS_FONT}`;
    drawTrackedText(ctx, slideCounter, CANVAS_WIDTH - marginX, 82, 2.5, 'right');
  }
  if (showDividers && hasHeader) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(marginX, 114);
    ctx.lineTo(CANVAS_WIDTH - marginX, 114);
    ctx.stroke();
  }

  // Main Overlay Typography (Barlow Condensed + Inter Variable)
  const overlayTop = hasHeader ? 164 : 96;
  const overlayBottom = hasFooter ? 1184 : 1254;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 2;

  renderEditorialTextBlock(ctx, {
    text: slide.text,
    subtitle: slide.subtitle,
    scaleMode: options.textScaleMode,
    position: options.textPosition,
    align: options.textAlign,
    boxX: marginX,
    boxY: overlayTop,
    boxW: contentWidth,
    boxH: overlayBottom - overlayTop,
    headlineFont: CONDENSED_FONT,
    bodyFont: SANS_FONT,
    primaryColor: '#FFFFFF',
    secondaryColor: 'rgba(255, 255, 255, 0.88)',
  });
  ctx.restore();

  // Bottom footer
  if (showDividers && hasFooter) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(marginX, 1226);
    ctx.lineTo(CANVAS_WIDTH - marginX, 1226);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
  ctx.font = `600 18px ${SANS_FONT}`;
  ctx.textBaseline = 'alphabetic';
  if (showFooterTag) {
    drawTrackedText(ctx, footerLeft, marginX, 1274, 3.2, 'left');
  }
  if (showSwipeCue) {
    drawTrackedText(ctx, footerRight, CANVAS_WIDTH - marginX, 1274, 2.8, 'right');
  }
}

export async function ensureCanvasFontsLoaded(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await Promise.allSettled([
      document.fonts.load('700 64px "Barlow Condensed"'),
      document.fonts.load('600 48px "Barlow Condensed"'),
      document.fonts.load('400 32px "Inter Variable"'),
      document.fonts.load('500 32px "Inter Variable"'),
      document.fonts.load('700 32px "Inter Variable"'),
    ]);
    await document.fonts.ready;
  } catch {
    // Ignore font loader rejections cleanly
  }
}

export async function renderSlideToPngBlob(
  slide: CarouselSlideState,
  options: CarouselRenderOptions
): Promise<Blob> {
  await ensureCanvasFontsLoaded();

  let loadedImage: HTMLImageElement | null = null;
  if (slide.photo?.objectUrl) {
    try {
      loadedImage = await loadImage(slide.photo.objectUrl);
    } catch {
      loadedImage = null;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  renderSlideToCanvas(canvas, slide, options, loadedImage);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal mengonversi slide ke format PNG.'));
          return;
        }
        resolve(blob);
      },
      'image/png',
      1
    );
  });
}
