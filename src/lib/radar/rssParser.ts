import type { RadarSource } from '@/types/radar';

export interface ParsedFeedItem {
  title: string;
  url: string;
  description: string;
  publishedAt: string;
  sourceName: string;
}

const MAX_DESCRIPTION_CHARS = 180;
const FETCH_TIMEOUT_MS = 8000;

function isSafeFeedUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function decodeHtmlEntities(input: string): string {
  const named: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    rsquo: "'",
    lsquo: "'",
    rdquo: '"',
    ldquo: '"',
    ndash: '–',
    mdash: '—',
  };

  return input.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (_, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    }
    return named[entity.toLowerCase()] ?? ' ';
  });
}

export function cleanAndTruncateText(raw: string, maxLength = MAX_DESCRIPTION_CHARS): string {
  if (!raw) return '';
  let text = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  // Decode once before stripping HTML tags (Google News RSS encodes HTML tags inside <description>)
  text = decodeHtmlEntities(text);
  text = text.replace(/<[^>]+>/g, ' ');
  text = decodeHtmlEntities(text);
  text = text.replace(/\s+/g, ' ').trim();

  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength - 3).trimEnd()}...`;
}

function extractTagContent(block: string, tagNames: string[]): string {
  for (const tag of tagNames) {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(
      `<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`,
      'i'
    );
    const match = regex.exec(block);
    if (match && match[1]) {
      return match[1].trim();
    }
  }
  return '';
}

function extractAtomLink(block: string): string {
  const linkTags = block.match(/<link\b[^>]*>/gi) ?? [];
  for (const tag of linkTags) {
    const relMatch = /rel=["']([^"']+)["']/i.exec(tag);
    const hrefMatch = /href=["']([^"']+)["']/i.exec(tag);
    if (hrefMatch?.[1] && (!relMatch || relMatch[1] === 'alternate')) {
      return decodeHtmlEntities(hrefMatch[1].trim());
    }
  }
  const anyHref = /<link\b[^>]*href=["']([^"']+)["']/i.exec(block);
  if (anyHref?.[1]) {
    return decodeHtmlEntities(anyHref[1].trim());
  }
  return '';
}

function parseIsoDateOrNow(rawDate: string): string {
  if (!rawDate) return new Date().toISOString();
  const timestamp = Date.parse(cleanAndTruncateText(rawDate, 100));
  if (Number.isNaN(timestamp)) {
    return new Date().toISOString();
  }
  return new Date(timestamp).toISOString();
}

export function parseFeedXml(xml: string, fallbackSourceName: string): ParsedFeedItem[] {
  const items: ParsedFeedItem[] = [];

  // RSS 2.0 <item>
  const rssMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  for (const block of rssMatches) {
    const rawTitle = extractTagContent(block, ['title']);
    const rawLink = extractTagContent(block, ['link', 'guid']);
    const rawDesc = extractTagContent(block, [
      'description',
      'content:encoded',
      'summary',
    ]);
    const rawDate = extractTagContent(block, [
      'pubDate',
      'dc:date',
      'published',
      'updated',
    ]);
    const rawSource = extractTagContent(block, ['source']);

    const title = cleanAndTruncateText(rawTitle, 160);
    const url = decodeHtmlEntities(
      rawLink.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim()
    );
    if (!title || !url || !isSafeFeedUrl(url)) continue;

    items.push({
      title,
      url,
      description: cleanAndTruncateText(rawDesc, MAX_DESCRIPTION_CHARS),
      publishedAt: parseIsoDateOrNow(rawDate),
      sourceName: cleanAndTruncateText(rawSource, 60) || fallbackSourceName,
    });
  }

  // Atom / YouTube <entry>
  const atomMatches = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? [];
  for (const block of atomMatches) {
    const rawTitle = extractTagContent(block, ['title']);
    const url = extractAtomLink(block) || extractTagContent(block, ['id']);
    const rawDesc = extractTagContent(block, [
      'media:description',
      'summary',
      'content',
    ]);
    const rawDate = extractTagContent(block, ['published', 'updated']);
    const authorName = extractTagContent(block, ['name']);

    const title = cleanAndTruncateText(rawTitle, 160);
    if (!title || !url || !isSafeFeedUrl(url)) continue;

    items.push({
      title,
      url,
      description: cleanAndTruncateText(rawDesc, MAX_DESCRIPTION_CHARS),
      publishedAt: parseIsoDateOrNow(rawDate),
      sourceName: cleanAndTruncateText(authorName, 60) || fallbackSourceName,
    });
  }

  return items;
}

async function fetchSingleSource(source: RadarSource): Promise<ParsedFeedItem[]> {
  if (!source.enabled || !isSafeFeedUrl(source.url)) {
    return [];
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(source.url, {
      method: 'GET',
      headers: {
        'User-Agent': 'GonzomagzStudioRadar/1.0 (+https://gonzomagz.studio)',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
      },
      signal: controller.signal,
      cache: 'no-store',
    });

    if (!response.ok) {
      return [];
    }

    const xml = await response.text();
    return parseFeedXml(xml, source.name);
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchFreshFeedItems(
  sources: RadarSource[],
  processedUrls: Set<string>,
  maxItems = 35
): Promise<{
  sourcesChecked: number;
  rawItemsFetched: number;
  freshItems: ParsedFeedItem[];
}> {
  const activeSources = sources.filter((s) => s.enabled && isSafeFeedUrl(s.url));
  const settled = await Promise.allSettled(
    activeSources.map((source) => fetchSingleSource(source))
  );

  const allRawItems: ParsedFeedItem[] = [];
  for (const res of settled) {
    if (res.status === 'fulfilled') {
      allRawItems.push(...res.value);
    }
  }

  const seenUrls = new Set<string>();
  const unseenItems: ParsedFeedItem[] = [];

  for (const item of allRawItems) {
    const normalizedUrl = item.url.trim();
    if (!normalizedUrl) continue;
    if (processedUrls.has(normalizedUrl) || seenUrls.has(normalizedUrl)) {
      continue;
    }
    seenUrls.add(normalizedUrl);
    unseenItems.push(item);
  }

  unseenItems.sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
  );

  return {
    sourcesChecked: activeSources.length,
    rawItemsFetched: allRawItems.length,
    freshItems: unseenItems.slice(0, maxItems),
  };
}
