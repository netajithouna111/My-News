import React from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import type { MarketQuote } from '../types/macro';

interface MarketStripProps {
  quotes: MarketQuote[];
  loading: boolean;
}

function Sparkline({ data, positive }: { data: number[]; positive: boolean }) {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const width = 96;
  const height = 28;
  const points = data
    .map((val, idx) => {
      const x = (idx / (data.length - 1)) * width;
      const y = height - ((val - min) / range) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={positive ? '#16a34a' : '#dc2626'}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export const MarketStrip: React.FC<MarketStripProps> = ({ quotes, loading }) => {
  if (loading && quotes.length === 0) {
    return (
      <section aria-label="Market prices loading" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="h-32 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 animate-pulse"
          />
        ))}
      </section>
    );
  }

  return (
    <section aria-label="Live market quotes" className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {quotes.map((quote) => {
        const isPositive = quote.change24hPct >= 0;
        const formattedPrice =
          quote.symbol === 'DXY'
            ? quote.price.toFixed(2)
            : `${quote.unit}${quote.price.toLocaleString(undefined, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}`;

        return (
          <article
            key={quote.symbol}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {quote.symbol}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{quote.name}</span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2.5">
                  <span className="font-mono tabular-nums text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                    {formattedPrice}
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 font-mono tabular-nums text-xs font-semibold ${
                      isPositive
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {isPositive ? (
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {isPositive ? '+' : ''}
                    {quote.change24hPct.toFixed(2)}%
                  </span>
                </div>
              </div>
              <Sparkline data={quote.sparkline} positive={isPositive} />
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-mono tabular-nums truncate">
                24h {quote.unit}
                {quote.low24h.toLocaleString(undefined, { maximumFractionDigits: 1 })}–{quote.unit}
                {quote.high24h.toLocaleString(undefined, { maximumFractionDigits: 1 })}
              </span>
              <span className="whitespace-nowrap shrink-0">
                {quote.isLive ? 'Live' : 'Snapshot'} · {quote.source.replace(' (GC=F)', '').replace(' (DXY)', '').replace(' Spot API', '')}
              </span>
            </div>
          </article>
        );
      })}
    </section>
  );
};
