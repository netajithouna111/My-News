import type { DirectionalBias, ImpactScore, RssNewsItem } from '../types/macro';

export function stripHtmlTags(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeExternalUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '#';
  } catch {
    return '#';
  }
}

export function classifyNewsItem(
  title: string,
  summary: string,
  defaultAsset: 'GOLD' | 'BTC' | 'MACRO'
): {
  asset: 'GOLD' | 'BTC' | 'MACRO';
  impactHint: ImpactScore;
  sentimentHint: DirectionalBias;
} {
  const text = `${title} ${summary}`.toLowerCase();

  let asset: 'GOLD' | 'BTC' | 'MACRO' = defaultAsset;
  if (/\b(bitcoin|btc|crypto|etf inflows|satoshi|halving|ethereum)\b/.test(text)) {
    asset = 'BTC';
  } else if (/\b(gold|xau|bullion|precious metal|silver)\b/.test(text)) {
    asset = 'GOLD';
  } else if (/\b(fed|fomc|cpi|nfp|payroll|inflation|powell|dxy|dollar|treasury|gdp|ppi)\b/.test(text)) {
    asset = 'MACRO';
  }

  let impactHint: ImpactScore = 'Medium';
  if (/\b(fomc|fed rate|nonfarm|nfp|cpi|powell|emergency|crash|surge|record high)\b/.test(text)) {
    impactHint = 'Extreme';
  } else if (/\b(ppi|gdp|unemployment|etf|yields|dxy|inflation|breakout)\b/.test(text)) {
    impactHint = 'High';
  } else if (/\b(weekly|minor|calm|steady|mixed)\b/.test(text)) {
    impactHint = 'Low';
  }

  let sentimentHint: DirectionalBias = 'Neutral';
  const bullishMatches = (
    text.match(/\b(surge|rally|gains|bullish|climb|soar|rebound|inflows|rate cut|dovish|breakout|safe haven)\b/g) ?? []
  ).length;
  const bearishMatches = (
    text.match(/\b(drop|fall|slump|bearish|selloff|sell-off|hawkish|outflows|plunge|pressure|retreat)\b/g) ?? []
  ).length;

  if (bullishMatches > bearishMatches) {
    sentimentHint = 'Bullish';
  } else if (bearishMatches > bullishMatches) {
    sentimentHint = 'Bearish';
  }

  return { asset, impactHint, sentimentHint };
}

export function normalizeFeedItems(
  rawItems: Array<{
    title?: string;
    description?: string;
    summary?: string;
    link?: string;
    pubDate?: string;
    published?: string;
    updated?: string;
  }>,
  sourceName: string,
  defaultAsset: 'GOLD' | 'BTC' | 'MACRO'
): RssNewsItem[] {
  return rawItems
    .slice(0, 10)
    .map((item, idx) => {
      const cleanTitle = stripHtmlTags(item.title ?? '');
      const cleanSummary = stripHtmlTags(item.description ?? item.summary ?? '').slice(0, 220);
      const safeLink = sanitizeExternalUrl(item.link ?? '');
      const rawDate = item.pubDate ?? item.published ?? item.updated ?? new Date().toISOString();
      const parsedDate = Number.isNaN(Date.parse(rawDate))
        ? new Date().toISOString()
        : new Date(rawDate).toISOString();
      const classification = classifyNewsItem(cleanTitle, cleanSummary, defaultAsset);

      return {
        id: `${sourceName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${idx}-${cleanTitle.slice(0, 16).replace(/[^a-z0-9]+/gi, '')}`,
        title: cleanTitle || 'Market Headline Update',
        summary: cleanSummary || 'Live market wire summary.',
        link: safeLink,
        source: sourceName,
        publishedAt: parsedDate,
        asset: classification.asset,
        impactHint: classification.impactHint,
        sentimentHint: classification.sentimentHint,
      };
    })
    .filter((item) => item.title.length > 4);
}
