import React, { useMemo, useState } from 'react';
import { ExternalLink, RefreshCw, Rss, Search, Sparkles } from 'lucide-react';
import type { AssetCategory, RssNewsItem } from '../types/macro';

interface RssWirePanelProps {
  items: RssNewsItem[];
  sources: Array<{ name: string; status: 'live' | 'fallback'; count: number }>;
  loading: boolean;
  error: string | null;
  onRefresh: (customUrl?: string) => void;
  onAnalyzeHeadline: (item: RssNewsItem) => void;
}

const ASSET_FILTERS: Array<{ value: AssetCategory; label: string }> = [
  { value: 'ALL', label: 'All Wires' },
  { value: 'GOLD', label: 'Gold (XAU)' },
  { value: 'BTC', label: 'Bitcoin (BTC)' },
  { value: 'MACRO', label: 'US Macro' },
];

export const RssWirePanel: React.FC<RssWirePanelProps> = ({
  items,
  sources,
  loading,
  error,
  onRefresh,
  onAnalyzeHeadline,
}) => {
  const [assetFilter, setAssetFilter] = useState<AssetCategory>('ALL');
  const [query, setQuery] = useState('');
  const [customFeedUrl, setCustomFeedUrl] = useState('');
  const [customUrlError, setCustomUrlError] = useState<string | null>(null);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (assetFilter !== 'ALL' && item.asset !== assetFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q)
      );
    });
  }, [items, assetFilter, query]);

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customFeedUrl.trim();
    if (!trimmed) {
      setCustomUrlError('Enter an https:// RSS or Atom feed URL.');
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') {
        setCustomUrlError('Only secure https:// feed URLs are supported.');
        return;
      }
      setCustomUrlError(null);
      onRefresh(trimmed);
    } catch {
      setCustomUrlError('Enter a valid URL starting with https://');
    }
  };

  return (
    <section
      aria-label="Real-time RSS News Wire"
      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
    >
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Real-Time Gold, Bitcoin &amp; Macro RSS Wire
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Aggregated feeds from CoinDesk, Cointelegraph, Yahoo Finance, FXStreet, and Federal Reserve
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRefresh(customFeedUrl.trim() || undefined)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            {loading ? 'Syncing Feeds...' : 'Sync RSS Feeds'}
          </button>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Filter news by asset"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit"
          >
            {ASSET_FILTERS.map((tab) => {
              const active = assetFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setAssetFilter(tab.value)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="rss-search" className="sr-only">
                Search RSS headlines
              </label>
              <input
                id="rss-search"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search gold, ETF, CPI..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 w-full sm:w-52"
              />
            </div>

            <form onSubmit={handleCustomSubmit} className="flex items-center gap-1.5">
              <label htmlFor="custom-rss-url" className="sr-only">
                Custom RSS feed URL
              </label>
              <input
                id="custom-rss-url"
                type="url"
                value={customFeedUrl}
                onChange={(e) => setCustomFeedUrl(e.target.value)}
                placeholder="Custom https:// RSS URL"
                className="px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40 w-full sm:w-52"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-amber-600 text-white hover:bg-slate-800 dark:hover:bg-amber-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Rss className="w-3 h-3" aria-hidden="true" />
                Add Feed
              </button>
            </form>
          </div>
        </div>

        {customUrlError && (
          <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
            {customUrlError}
          </p>
        )}

        {error && (
          <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
            {error}
          </p>
        )}

        {sources.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-300">Feed status:</span>
            {sources.map((src, idx) => (
              <React.Fragment key={src.name}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <span>
                  {src.name}: {src.status === 'live' ? `${src.count} live` : 'fallback'}
                </span>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>

      {loading && items.length === 0 ? (
        <div className="p-4 space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-16 rounded-md bg-slate-100 dark:bg-slate-800/60 animate-pulse"
            />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="p-8 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No headlines match your current filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setAssetFilter('ALL');
              setQuery('');
            }}
            className="mt-3 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {filteredItems.slice(0, 14).map((item) => {
            const sentimentColor =
              item.sentimentHint === 'Bullish'
                ? 'text-emerald-600 dark:text-emerald-400'
                : item.sentimentHint === 'Bearish'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-600 dark:text-slate-400';

            const impactColor =
              item.impactHint === 'Extreme'
                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                : item.impactHint === 'High'
                  ? 'text-amber-600 dark:text-amber-400 font-medium'
                  : 'text-slate-500 dark:text-slate-400';

            return (
              <li
                key={item.id}
                className="p-4 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {item.asset}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.source}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(item.publishedAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={impactColor}>{item.impactHint} Impact</span>
                    <span aria-hidden="true">·</span>
                    <span className={sentimentColor}>{item.sentimentHint} Tone</span>
                  </div>

                  <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                    {item.summary}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onAnalyzeHeadline(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    Analyze
                  </button>
                  {item.link !== '#' && (
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Read source article: ${item.title}`}
                      className="inline-flex items-center justify-center p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
