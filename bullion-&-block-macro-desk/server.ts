import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { XMLParser } from 'fast-xml-parser';
import { GoogleGenAI, Type } from '@google/genai';
import { buildInitialEconomicCalendar } from './src/data/economicCalendarSeed.ts';
import { normalizeFeedItems } from './src/utils/rssSanitizer.ts';
import type {
  AiMacroPrediction,
  EconomicEvent,
  MarketQuote,
  RssNewsItem,
} from './src/types/macro.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
});

interface FeedSource {
  name: string;
  url: string;
  defaultAsset: 'GOLD' | 'BTC' | 'MACRO';
}

const DEFAULT_RSS_SOURCES: FeedSource[] = [
  {
    name: 'CoinDesk',
    url: 'https://www.coindesk.com/arc/outboundfeeds/rss/',
    defaultAsset: 'BTC',
  },
  {
    name: 'Cointelegraph',
    url: 'https://cointelegraph.com/rss',
    defaultAsset: 'BTC',
  },
  {
    name: 'Yahoo Finance Gold & BTC',
    url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=GC=F,BTC-USD&region=US&lang=en-US',
    defaultAsset: 'GOLD',
  },
  {
    name: 'Yahoo Finance DXY & GLD',
    url: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=DX-Y.NYB,GLD&region=US&lang=en-US',
    defaultAsset: 'GOLD',
  },
  {
    name: 'Federal Reserve',
    url: 'https://www.federalreserve.gov/feeds/press_all.xml',
    defaultAsset: 'MACRO',
  },
];

let calendarStore: EconomicEvent[] = buildInitialEconomicCalendar(new Date());

let marketCache: { expiresAt: number; quotes: MarketQuote[] } | null = null;
let feedCache: {
  expiresAt: number;
  items: RssNewsItem[];
  sources: Array<{ name: string; status: 'live' | 'fallback'; count: number }>;
} | null = null;

function isAllowedPublicFeedUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 4500): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'BullionBlockMacroDesk/1.0',
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(url: string, timeoutMs = 5000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'BullionBlockMacroDesk/1.0 (+https://github.com)',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function extractRssEntries(xmlText: string): Array<{
  title?: string;
  description?: string;
  summary?: string;
  link?: string;
  pubDate?: string;
  published?: string;
  updated?: string;
}> {
  const parsed = xmlParser.parse(xmlText) as Record<string, unknown>;
  const rssChannel = (parsed?.rss as Record<string, unknown> | undefined)?.channel as
    | Record<string, unknown>
    | undefined;
  if (rssChannel?.item) {
    const items = Array.isArray(rssChannel.item) ? rssChannel.item : [rssChannel.item];
    return items.map((entry: Record<string, unknown>) => ({
      title: typeof entry.title === 'string' ? entry.title : String((entry.title as Record<string, unknown>)?.['#text'] ?? ''),
      description:
        typeof entry.description === 'string'
          ? entry.description
          : String((entry.description as Record<string, unknown>)?.['#text'] ?? ''),
      link:
        typeof entry.link === 'string'
          ? entry.link
          : String((entry.link as Record<string, unknown>)?.['@_href'] ?? ''),
      pubDate: typeof entry.pubDate === 'string' ? entry.pubDate : undefined,
    }));
  }

  const atomFeed = parsed?.feed as Record<string, unknown> | undefined;
  if (atomFeed?.entry) {
    const entries = Array.isArray(atomFeed.entry) ? atomFeed.entry : [atomFeed.entry];
    return entries.map((entry: Record<string, unknown>) => {
      const linkObj = Array.isArray(entry.link) ? entry.link[0] : entry.link;
      return {
        title:
          typeof entry.title === 'string'
            ? entry.title
            : String((entry.title as Record<string, unknown>)?.['#text'] ?? ''),
        summary:
          typeof entry.summary === 'string'
            ? entry.summary
            : typeof entry.content === 'string'
              ? entry.content
              : String((entry.summary as Record<string, unknown>)?.['#text'] ?? ''),
        link:
          typeof linkObj === 'string'
            ? linkObj
            : String((linkObj as Record<string, unknown>)?.['@_href'] ?? ''),
        published: typeof entry.published === 'string' ? entry.published : undefined,
        updated: typeof entry.updated === 'string' ? entry.updated : undefined,
      };
    });
  }

  return [];
}

async function fetchYahooChart(symbol: string): Promise<{
  price: number;
  change24hPct: number;
  high24h: number;
  low24h: number;
  sparkline: number[];
} | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1h&range=1d`;
    const data = (await fetchJsonWithTimeout(url, 4000)) as {
      chart?: {
        result?: Array<{
          meta?: {
            regularMarketPrice?: number;
            chartPreviousClose?: number;
            regularMarketDayHigh?: number;
            regularMarketDayLow?: number;
          };
          indicators?: {
            quote?: Array<{ close?: Array<number | null> }>;
          };
        }>;
      };
    };
    const res = data?.chart?.result?.[0];
    const meta = res?.meta;
    if (!meta || typeof meta.regularMarketPrice !== 'number') return null;

    const closes = (res?.indicators?.quote?.[0]?.close ?? []).filter(
      (n): n is number => typeof n === 'number' && Number.isFinite(n)
    );
    const prevClose = meta.chartPreviousClose || meta.regularMarketPrice;
    const changePct =
      prevClose > 0 ? ((meta.regularMarketPrice - prevClose) / prevClose) * 100 : 0;

    return {
      price: Number(meta.regularMarketPrice.toFixed(2)),
      change24hPct: Number(changePct.toFixed(2)),
      high24h: Number((meta.regularMarketDayHigh ?? meta.regularMarketPrice).toFixed(2)),
      low24h: Number((meta.regularMarketDayLow ?? meta.regularMarketPrice).toFixed(2)),
      sparkline: closes.length >= 4 ? closes.slice(-16) : [prevClose, meta.regularMarketPrice],
    };
  } catch {
    return null;
  }
}

async function fetchBtcLive(): Promise<{
  price: number;
  change24hPct: number;
  high24h: number;
  low24h: number;
  sparkline: number[];
  source: string;
} | null> {
  try {
    const data = (await fetchJsonWithTimeout(
      'https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT',
      4000
    )) as {
      lastPrice?: string;
      priceChangePercent?: string;
      highPrice?: string;
      lowPrice?: string;
    };
    if (data?.lastPrice) {
      const price = Number(Number(data.lastPrice).toFixed(2));
      const change = Number(Number(data.priceChangePercent ?? 0).toFixed(2));
      const high = Number(Number(data.highPrice ?? price).toFixed(2));
      const low = Number(Number(data.lowPrice ?? price).toFixed(2));
      return {
        price,
        change24hPct: change,
        high24h: high,
        low24h: low,
        sparkline: [low, (low + price) / 2, price * 0.996, price * 1.002, price],
        source: 'Binance Spot API',
      };
    }
  } catch {
    // Fallback to CoinGecko
  }

  try {
    const cg = (await fetchJsonWithTimeout(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true',
      4000
    )) as {
      bitcoin?: { usd?: number; usd_24h_change?: number };
    };
    if (cg?.bitcoin?.usd) {
      const price = Number(cg.bitcoin.usd.toFixed(2));
      const change = Number((cg.bitcoin.usd_24h_change ?? 0).toFixed(2));
      return {
        price,
        change24hPct: change,
        high24h: Number((price * 1.014).toFixed(2)),
        low24h: Number((price * 0.985).toFixed(2)),
        sparkline: [price * 0.988, price * 0.992, price * 0.997, price * 1.003, price],
        source: 'CoinGecko API',
      };
    }
  } catch {
    // Fallback to Yahoo
  }

  const yahooBtc = await fetchYahooChart('BTC-USD');
  if (yahooBtc) {
    return { ...yahooBtc, source: 'Yahoo Finance BTC-USD' };
  }
  return null;
}

async function getMarketQuotes(): Promise<MarketQuote[]> {
  const now = Date.now();
  if (marketCache && marketCache.expiresAt > now) {
    return marketCache.quotes;
  }

  const [xauYahoo, dxyYahoo, btcLive] = await Promise.all([
    fetchYahooChart('GC=F'),
    fetchYahooChart('DX-Y.NYB'),
    fetchBtcLive(),
  ]);

  const timestamp = new Date().toISOString();

  const quotes: MarketQuote[] = [
    {
      symbol: 'XAU/USD',
      name: 'Gold Spot / Futures',
      price: xauYahoo?.price ?? 2648.4,
      change24hPct: xauYahoo?.change24hPct ?? 0.64,
      high24h: xauYahoo?.high24h ?? 2659.1,
      low24h: xauYahoo?.low24h ?? 2628.5,
      unit: '$',
      source: xauYahoo ? 'Yahoo Finance (GC=F)' : 'Desk Reference Snapshot',
      isLive: Boolean(xauYahoo),
      updatedAt: timestamp,
      sparkline: xauYahoo?.sparkline ?? [2629, 2633, 2638, 2635, 2641, 2644, 2648.4],
    },
    {
      symbol: 'BTC/USD',
      name: 'Bitcoin Spot',
      price: btcLive?.price ?? 96420.0,
      change24hPct: btcLive?.change24hPct ?? 1.82,
      high24h: btcLive?.high24h ?? 97380.0,
      low24h: btcLive?.low24h ?? 94250.0,
      unit: '$',
      source: btcLive?.source ?? 'Desk Reference Snapshot',
      isLive: Boolean(btcLive),
      updatedAt: timestamp,
      sparkline: btcLive?.sparkline ?? [94500, 94920, 95480, 95120, 96010, 96420],
    },
    {
      symbol: 'DXY',
      name: 'US Dollar Index',
      price: dxyYahoo?.price ?? 106.18,
      change24hPct: dxyYahoo?.change24hPct ?? -0.24,
      high24h: dxyYahoo?.high24h ?? 106.64,
      low24h: dxyYahoo?.low24h ?? 105.92,
      unit: '',
      source: dxyYahoo ? 'Yahoo Finance (DXY)' : 'Desk Reference Snapshot',
      isLive: Boolean(dxyYahoo),
      updatedAt: timestamp,
      sparkline: dxyYahoo?.sparkline ?? [106.58, 106.49, 106.42, 106.31, 106.25, 106.18],
    },
  ];

  marketCache = {
    expiresAt: now + 45_000,
    quotes,
  };
  return quotes;
}

function buildFallbackWire(): RssNewsItem[] {
  const now = Date.now();
  const iso = (minsAgo: number) => new Date(now - minsAgo * 60_000).toISOString();
  return [
    {
      id: 'wire-gold-1',
      title: 'Gold holds firm above $2,640 ahead of US Non-Farm Payrolls print',
      summary: 'Bullion traders price heightened two-way volatility as real Treasury yields consolidate prior to Friday BLS labor figures.',
      link: 'https://www.fxstreet.com/news',
      source: 'Macro Desk Wire',
      publishedAt: iso(14),
      asset: 'GOLD',
      impactHint: 'High',
      sentimentHint: 'Bullish',
    },
    {
      id: 'wire-btc-1',
      title: 'Bitcoin spot ETF inflows accelerate as macro desks monitor Fed rate path',
      summary: 'Institutional spot accumulation keeps BTC/USD supported above $95,000 while DXY softens ahead of US employment data.',
      link: 'https://www.coindesk.com/',
      source: 'Macro Desk Wire',
      publishedAt: iso(29),
      asset: 'BTC',
      impactHint: 'High',
      sentimentHint: 'Bullish',
    },
    {
      id: 'wire-macro-1',
      title: 'US ADP private payrolls miss consensus, sharpening focus on BLS NFP',
      summary: 'Softer private hiring cools front-end Treasury yields and opens tactical upside windows for XAU/USD and Bitcoin.',
      link: 'https://www.federalreserve.gov/',
      source: 'Macro Desk Wire',
      publishedAt: iso(55),
      asset: 'MACRO',
      impactHint: 'Extreme',
      sentimentHint: 'Bearish',
    },
  ];
}

async function getRssFeeds(customUrl?: string, forceRefresh = false) {
  const now = Date.now();
  if (!customUrl && !forceRefresh && feedCache && feedCache.expiresAt > now) {
    return {
      items: feedCache.items,
      sources: feedCache.sources,
      cached: true,
    };
  }

  const sourcesToFetch: FeedSource[] = [...DEFAULT_RSS_SOURCES];
  if (customUrl && isAllowedPublicFeedUrl(customUrl)) {
    sourcesToFetch.unshift({
      name: 'Custom RSS Feed',
      url: customUrl,
      defaultAsset: 'MACRO',
    });
  }

  const results = await Promise.all(
    sourcesToFetch.map(async (src) => {
      try {
        const xml = await fetchTextWithTimeout(src.url, 4500);
        const rawEntries = extractRssEntries(xml);
        const normalized = normalizeFeedItems(rawEntries, src.name, src.defaultAsset);
        return {
          name: src.name,
          status: (normalized.length > 0 ? 'live' : 'fallback') as 'live' | 'fallback',
          items: normalized,
        };
      } catch {
        return {
          name: src.name,
          status: 'fallback' as const,
          items: [] as RssNewsItem[],
        };
      }
    })
  );

  const merged = results
    .flatMap((r) => r.items)
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

  const finalItems = merged.length > 0 ? merged.slice(0, 32) : buildFallbackWire();
  const sourceStatus = results.map((r) => ({
    name: r.name,
    status: r.status,
    count: r.items.length,
  }));

  if (!customUrl) {
    feedCache = {
      expiresAt: now + 90_000,
      items: finalItems,
      sources: sourceStatus,
    };
  }

  return {
    items: finalItems,
    sources: sourceStatus,
    cached: false,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Allow Blogger.com gadgets & external embeds to read public macro endpoints
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/market', async (_req, res) => {
    try {
      const quotes = await getMarketQuotes();
      res.json({ quotes, updatedAt: new Date().toISOString() });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to fetch market quotes',
      });
    }
  });

  app.get('/api/feeds', async (req, res) => {
    const customUrl = typeof req.query.customUrl === 'string' ? req.query.customUrl.trim() : undefined;
    const refresh = req.query.refresh === '1';

    if (customUrl && !isAllowedPublicFeedUrl(customUrl)) {
      res.status(400).json({
        error: 'Custom RSS URL must be a valid public https:// feed address.',
      });
      return;
    }

    try {
      const result = await getRssFeeds(customUrl, refresh);
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load RSS feeds',
      });
    }
  });

  app.get('/api/calendar', (_req, res) => {
    res.json({ events: calendarStore, updatedAt: new Date().toISOString() });
  });

  app.post('/api/calendar/:id/actual', (req, res) => {
    const { id } = req.params;
    const rawActual = req.body?.actual;
    const numericActual = Number(rawActual);
    if (!Number.isFinite(numericActual)) {
      res.status(400).json({ error: 'Actual value must be a valid number.' });
      return;
    }

    const idx = calendarStore.findIndex((ev) => ev.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Economic calendar event not found.' });
      return;
    }

    calendarStore[idx] = {
      ...calendarStore[idx],
      actual: numericActual,
      status: 'Released',
    };
    res.json({ event: calendarStore[idx] });
  });

  app.post('/api/analyze', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(400).json({
        error:
          'GEMINI_API_KEY is not configured in the environment. Add it in Settings > Secrets to generate AI predictions.',
      });
      return;
    }

    const {
      eventId = 'custom-macro',
      indicator = 'NFP',
      eventTitle = 'US Macro Release',
      actual,
      forecast,
      previous,
      unit = '',
      headlineContext = '',
      marketQuotes = [],
    } = req.body ?? {};

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = [
        `Analyze this US macroeconomic event / news catalyst for Gold (XAU/USD), US Dollar Index (DXY), and Bitcoin (BTC/USD).`,
        `Event: ${eventTitle} (${indicator})`,
        `Forecast: ${forecast}${unit}, Previous: ${previous}${unit}, Actual: ${actual !== null && actual !== undefined ? `${actual}${unit}` : 'Pending release'}`,
        headlineContext ? `News / RSS Catalyst Context: ${String(headlineContext).slice(0, 600)}` : '',
        Array.isArray(marketQuotes) && marketQuotes.length > 0
          ? `Current Spot Prices: ${marketQuotes
              .map((q: MarketQuote) => `${q.symbol}: ${q.unit}${q.price} (${q.change24hPct >= 0 ? '+' : ''}${q.change24hPct}%)`)
              .join(' | ')}`
          : '',
        `Provide an objective institutional macro assessment with bullish/bearish Gold scenarios, DXY yield drivers, Bitcoin liquidity impact, and conditional BUY/SELL/WAIT trading signals including entry confirmation, invalidation level, and risk warnings. Be concise and quantitative.`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a senior institutional macro, precious metals (XAU/USD), FX (DXY), and Bitcoin strategist. Output strict structured JSON only. Never fabricate guaranteed returns; emphasize conditional confirmation, invalidation, and event-volatility risk warnings.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              economicOutcome: {
                type: Type.STRING,
                enum: ['Positive', 'Negative', 'Neutral'],
              },
              impactScore: {
                type: Type.STRING,
                enum: ['Low', 'Medium', 'High', 'Extreme'],
              },
              headlineSummary: { type: Type.STRING },
              goldPrediction: {
                type: Type.OBJECT,
                properties: {
                  bias: { type: Type.STRING, enum: ['Bullish', 'Bearish', 'Neutral'] },
                  bullishScenario: { type: Type.STRING },
                  bearishScenario: { type: Type.STRING },
                  keyLevels: { type: Type.STRING },
                },
                required: ['bias', 'bullishScenario', 'bearishScenario', 'keyLevels'],
              },
              dxyAnalysis: {
                type: Type.OBJECT,
                properties: {
                  bias: { type: Type.STRING, enum: ['Bullish', 'Bearish', 'Neutral'] },
                  summary: { type: Type.STRING },
                  yieldDriver: { type: Type.STRING },
                },
                required: ['bias', 'summary', 'yieldDriver'],
              },
              bitcoinAnalysis: {
                type: Type.OBJECT,
                properties: {
                  bias: { type: Type.STRING, enum: ['Bullish', 'Bearish', 'Neutral'] },
                  summary: { type: Type.STRING },
                  liquidityDriver: { type: Type.STRING },
                },
                required: ['bias', 'summary', 'liquidityDriver'],
              },
              tradingSignals: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    asset: { type: Type.STRING, enum: ['XAU/USD', 'BTC/USD'] },
                    action: { type: Type.STRING, enum: ['BUY', 'SELL', 'WAIT'] },
                    conditionLabel: { type: Type.STRING },
                    entryConfirmation: { type: Type.STRING },
                    invalidation: { type: Type.STRING },
                    riskWarning: { type: Type.STRING },
                  },
                  required: [
                    'asset',
                    'action',
                    'conditionLabel',
                    'entryConfirmation',
                    'invalidation',
                    'riskWarning',
                  ],
                },
              },
            },
            required: [
              'economicOutcome',
              'impactScore',
              'headlineSummary',
              'goldPrediction',
              'dxyAnalysis',
              'bitcoinAnalysis',
              'tradingSignals',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty prediction payload.' });
        return;
      }

      const parsed = JSON.parse(rawText) as Omit<
        AiMacroPrediction,
        'eventId' | 'indicator' | 'generatedAt' | 'model'
      >;

      const prediction: AiMacroPrediction = {
        eventId: String(eventId),
        indicator,
        generatedAt: new Date().toISOString(),
        model: 'Gemini 4 Hydrogen',
        ...parsed,
      };

      res.json({ prediction });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI analysis failed';
      res.status(502).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bullion & Block Macro Desk listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
