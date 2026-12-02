import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BookmarkPlus, Sparkles } from 'lucide-react';
import type {
  AccuracyRecord,
  AiMacroPrediction,
  EconomicEvent,
  IndicatorCode,
  MarketQuote,
} from '../types/macro';
import { calculateMacroSurprise } from '../utils/macroEngine';

interface PredictionEngineViewProps {
  events: EconomicEvent[];
  quotes: MarketQuote[];
  selectedEvent: EconomicEvent | null;
  headlineContext: string;
  onHeadlineContextChange: (val: string) => void;
  onLogPrediction: (record: AccuracyRecord) => void;
}

const INDICATOR_OPTIONS: Array<{ value: IndicatorCode; label: string; unit: string }> = [
  { value: 'NFP', label: 'US Non-Farm Payrolls (NFP)', unit: 'K' },
  { value: 'CPI', label: 'US CPI Inflation (YoY)', unit: '%' },
  { value: 'PPI', label: 'US Producer Price Index (MoM)', unit: '%' },
  { value: 'ADP', label: 'ADP Nonfarm Employment', unit: 'K' },
  { value: 'FOMC', label: 'FOMC Rate Decision', unit: '%' },
  { value: 'GDP', label: 'US GDP Growth Rate (QoQ)', unit: '%' },
  { value: 'UNEMPLOYMENT', label: 'US Unemployment Rate', unit: '%' },
  { value: 'JOBLESS_CLAIMS', label: 'US Initial Jobless Claims', unit: 'K' },
];

export const PredictionEngineView: React.FC<PredictionEngineViewProps> = ({
  events,
  quotes,
  selectedEvent,
  headlineContext,
  onHeadlineContextChange,
  onLogPrediction,
}) => {
  const [indicator, setIndicator] = useState<IndicatorCode>(selectedEvent?.indicator ?? 'NFP');
  const [eventTitle, setEventTitle] = useState<string>(
    selectedEvent?.title ?? 'US Non-Farm Payrolls (NFP)'
  );
  const [forecastStr, setForecastStr] = useState<string>(
    String(selectedEvent?.forecast ?? 195)
  );
  const [previousStr, setPreviousStr] = useState<string>(
    String(selectedEvent?.previous ?? 182)
  );
  const [actualStr, setActualStr] = useState<string>(
    selectedEvent?.actual !== null && selectedEvent?.actual !== undefined
      ? String(selectedEvent.actual)
      : String(Number(((selectedEvent?.forecast ?? 195) * 0.88).toFixed(2)))
  );

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiPrediction, setAiPrediction] = useState<AiMacroPrediction | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (selectedEvent) {
      setIndicator(selectedEvent.indicator);
      setEventTitle(selectedEvent.title);
      setForecastStr(String(selectedEvent.forecast));
      setPreviousStr(String(selectedEvent.previous));
      setActualStr(
        selectedEvent.actual !== null
          ? String(selectedEvent.actual)
          : String(Number((selectedEvent.forecast * 0.88).toFixed(2)))
      );
      setAiPrediction(null);
      setAiError(null);
    }
  }, [selectedEvent]);

  const goldSpot = quotes.find((q) => q.symbol === 'XAU/USD')?.price ?? 2648;
  const btcSpot = quotes.find((q) => q.symbol === 'BTC/USD')?.price ?? 96420;
  const dxySpot = quotes.find((q) => q.symbol === 'DXY')?.price ?? 106.18;

  const currentUnit =
    INDICATOR_OPTIONS.find((opt) => opt.value === indicator)?.unit ?? '';

  const numericValid =
    actualStr.trim() !== '' &&
    forecastStr.trim() !== '' &&
    previousStr.trim() !== '' &&
    Number.isFinite(Number(actualStr)) &&
    Number.isFinite(Number(forecastStr)) &&
    Number.isFinite(Number(previousStr));

  const calculation = useMemo(() => {
    if (!numericValid) return null;
    return calculateMacroSurprise({
      indicator,
      actual: Number(actualStr),
      forecast: Number(forecastStr),
      previous: Number(previousStr),
      goldSpot,
      btcSpot,
      dxySpot,
    });
  }, [numericValid, indicator, actualStr, forecastStr, previousStr, goldSpot, btcSpot, dxySpot]);

  const handleIndicatorChange = (newCode: IndicatorCode) => {
    setIndicator(newCode);
    const matched = events.find((e) => e.indicator === newCode);
    const meta = INDICATOR_OPTIONS.find((opt) => opt.value === newCode);
    setEventTitle(matched?.title ?? meta?.label ?? newCode);
    if (matched) {
      setForecastStr(String(matched.forecast));
      setPreviousStr(String(matched.previous));
      setActualStr(matched.actual !== null ? String(matched.actual) : String(matched.forecast));
    }
    setAiPrediction(null);
  };

  const handleGenerateAiPrediction = async () => {
    if (!numericValid) {
      setAiError('Enter valid numeric Actual, Forecast, and Previous figures first.');
      return;
    }

    setAiLoading(true);
    setAiError(null);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: selectedEvent?.id ?? `calc-${indicator}`,
          indicator,
          eventTitle,
          actual: Number(actualStr),
          forecast: Number(forecastStr),
          previous: Number(previousStr),
          unit: currentUnit,
          headlineContext,
          marketQuotes: quotes,
        }),
      });

      const payload = (await response.json()) as {
        prediction?: AiMacroPrediction;
        error?: string;
      };

      if (!response.ok || !payload.prediction) {
        throw new Error(payload.error || 'AI prediction request failed');
      }

      setAiPrediction(payload.prediction);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate AI prediction');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSaveToTracker = () => {
    if (!calculation) return;
    const outcome = aiPrediction?.economicOutcome ?? calculation.economicOutcome;
    const goldBias = aiPrediction?.goldPrediction.bias ?? calculation.goldBias;
    const btcBias = aiPrediction?.bitcoinAnalysis.bias ?? calculation.btcBias;

    const record: AccuracyRecord = {
      id: `rec-${Date.now()}`,
      eventTitle,
      indicator,
      releaseDate: new Date().toISOString().slice(0, 10),
      predictedOutcome: outcome,
      predictedGoldBias: goldBias,
      predictedBtcBias: btcBias,
      actualOutcome: 'Pending',
      actualGoldMovePct: null,
      actualBtcMovePct: null,
      verdict: 'Pending',
      notes: headlineContext
        ? `Catalyst: ${headlineContext.slice(0, 120)}`
        : `Forecast ${forecastStr}${currentUnit} vs Scenario ${actualStr}${currentUnit}`,
    };

    onLogPrediction(record);
    setSavedNotice('Logged to Historical Accuracy Tracker');
    setTimeout(() => setSavedNotice(null), 3500);
  };

  const activeSignals = aiPrediction?.tradingSignals ?? calculation?.signals ?? [];

  return (
    <div className="space-y-6">
      <section
        aria-label="Actual vs Forecast Calculator and AI News Prediction"
        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Actual vs Forecast Calculator &amp; AI Macro Engine
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Model release surprises, inspect Gold/DXY/BTC scenarios, and run Gemini AI synthesis
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveToTracker}
              disabled={!calculation}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Save to Accuracy Tracker
            </button>
            <button
              type="button"
              onClick={handleGenerateAiPrediction}
              disabled={aiLoading || !numericValid}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-amber-600 text-white hover:bg-amber-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              {aiLoading ? 'Running AI Prediction...' : 'Generate AI Prediction'}
            </button>
          </div>
        </div>

        {savedNotice && (
          <p className="mt-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {savedNotice}
          </p>
        )}

        <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label
              htmlFor="calc-indicator"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              US Economic Indicator
            </label>
            <select
              id="calc-indicator"
              value={indicator}
              onChange={(e) => handleIndicatorChange(e.target.value as IndicatorCode)}
              className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            >
              {INDICATOR_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="calc-previous"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Previous ({currentUnit})
            </label>
            <input
              id="calc-previous"
              type="number"
              step="any"
              value={previousStr}
              onChange={(e) => setPreviousStr(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>

          <div>
            <label
              htmlFor="calc-forecast"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Forecast ({currentUnit})
            </label>
            <input
              id="calc-forecast"
              type="number"
              step="any"
              value={forecastStr}
              onChange={(e) => setForecastStr(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>

          <div>
            <label
              htmlFor="calc-actual"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Actual / Scenario ({currentUnit})
            </label>
            <input
              id="calc-actual"
              type="number"
              step="any"
              value={actualStr}
              onChange={(e) => setActualStr(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-md border border-amber-400 dark:border-amber-600 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            />
          </div>
        </div>

        <div className="mt-4">
          <label
            htmlFor="headline-catalyst"
            className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
          >
            RSS Headline or Macro Catalyst Context (Optional for AI Prediction)
          </label>
          <input
            id="headline-catalyst"
            type="text"
            value={headlineContext}
            onChange={(e) => onHeadlineContextChange(e.target.value)}
            placeholder="Paste a Gold, Bitcoin, or FOMC RSS headline to include in AI analysis..."
            className="w-full px-3 py-2 text-sm rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
          />
        </div>

        {!numericValid && (
          <p className="mt-3 text-xs text-rose-600 dark:text-rose-400" role="alert">
            Please enter valid numeric values for Previous, Forecast, and Actual.
          </p>
        )}

        {calculation && (
          <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Surprise Delta</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-slate-100">
                {calculation.rawDelta > 0 ? '+' : ''}
                {calculation.rawDelta}
                {currentUnit} ({calculation.percentSurprise > 0 ? '+' : ''}
                {calculation.percentSurprise}%)
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {calculation.directionVsForecast} · {calculation.surpriseMagnitudeLabel}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Economic Outcome</div>
              <div
                className={`mt-1 text-lg font-bold ${
                  (aiPrediction?.economicOutcome ?? calculation.economicOutcome) === 'Positive'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : (aiPrediction?.economicOutcome ?? calculation.economicOutcome) === 'Negative'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {aiPrediction?.economicOutcome ?? calculation.economicOutcome}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">US Macro Impulse</div>
            </div>

            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">News Impact Score</div>
              <div
                className={`mt-1 text-lg font-bold ${
                  (aiPrediction?.impactScore ?? calculation.impactScore) === 'Extreme'
                    ? 'text-rose-600 dark:text-rose-400'
                    : (aiPrediction?.impactScore ?? calculation.impactScore) === 'High'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-800 dark:text-slate-200'
                }`}
              >
                {aiPrediction?.impactScore ?? calculation.impactScore}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Volatility Regime</div>
            </div>

            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">XAU/USD Bias</div>
              <div
                className={`mt-1 text-lg font-bold ${
                  (aiPrediction?.goldPrediction.bias ?? calculation.goldBias) === 'Bullish'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : (aiPrediction?.goldPrediction.bias ?? calculation.goldBias) === 'Bearish'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {aiPrediction?.goldPrediction.bias ?? calculation.goldBias}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Spot ${goldSpot.toLocaleString()}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">BTC/USD Bias</div>
              <div
                className={`mt-1 text-lg font-bold ${
                  (aiPrediction?.bitcoinAnalysis.bias ?? calculation.btcBias) === 'Bullish'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : (aiPrediction?.bitcoinAnalysis.bias ?? calculation.btcBias) === 'Bearish'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {aiPrediction?.bitcoinAnalysis.bias ?? calculation.btcBias}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Spot ${btcSpot.toLocaleString()}
              </div>
            </div>
          </div>
        )}

        {aiError && (
          <div
            role="alert"
            className="mt-4 p-3 rounded-md border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-700 dark:text-rose-300"
          >
            {aiError}
          </div>
        )}

        {aiPrediction && (
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-amber-700 dark:text-amber-400">
                AI Synthesis ({aiPrediction.model})
              </span>
              <span className="font-mono tabular-nums">
                {new Date(aiPrediction.generatedAt).toLocaleTimeString()}
              </span>
            </div>
            <p className="mt-1.5 text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
              {aiPrediction.headlineSummary}
            </p>
          </div>
        )}
      </section>

      {calculation && (
        <section
          aria-label="Asset Scenario Breakdown"
          className="grid grid-cols-1 lg:grid-cols-3 gap-4"
        >
          <article className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Gold Prediction Engine (XAU/USD)
              </h3>
              <span
                className={`text-xs font-semibold ${
                  (aiPrediction?.goldPrediction.bias ?? calculation.goldBias) === 'Bullish'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : (aiPrediction?.goldPrediction.bias ?? calculation.goldBias) === 'Bearish'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {aiPrediction?.goldPrediction.bias ?? calculation.goldBias}
              </span>
            </div>
            <div className="space-y-2.5 text-xs leading-relaxed">
              <div>
                <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Bullish Scenario
                </div>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                  {aiPrediction?.goldPrediction.bullishScenario ?? calculation.goldBullishScenario}
                </p>
              </div>
              <div>
                <div className="font-semibold text-rose-700 dark:text-rose-400">
                  Bearish Scenario
                </div>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                  {aiPrediction?.goldPrediction.bearishScenario ?? calculation.goldBearishScenario}
                </p>
              </div>
              {aiPrediction?.goldPrediction.keyLevels && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 font-mono text-slate-700 dark:text-slate-300">
                  Levels: {aiPrediction.goldPrediction.keyLevels}
                </div>
              )}
            </div>
          </article>

          <article className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                DXY Strength &amp; Yield Analysis
              </h3>
              <span
                className={`text-xs font-semibold ${
                  (aiPrediction?.dxyAnalysis.bias ?? calculation.dxyBias) === 'Bullish'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : (aiPrediction?.dxyAnalysis.bias ?? calculation.dxyBias) === 'Bearish'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {aiPrediction?.dxyAnalysis.bias ?? calculation.dxyBias} USD
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {aiPrediction?.dxyAnalysis.summary ?? calculation.dxyAnalysis}
            </p>
            <div className="mt-auto pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              {aiPrediction?.dxyAnalysis.yieldDriver ??
                `Watch US 2Y & 10Y Treasury yields alongside DXY pivot at ${dxySpot.toFixed(2)}.`}
            </div>
          </article>

          <article className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Bitcoin Market Reaction (BTC/USD)
              </h3>
              <span
                className={`text-xs font-semibold ${
                  (aiPrediction?.bitcoinAnalysis.bias ?? calculation.btcBias) === 'Bullish'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : (aiPrediction?.bitcoinAnalysis.bias ?? calculation.btcBias) === 'Bearish'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {aiPrediction?.bitcoinAnalysis.bias ?? calculation.btcBias}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {aiPrediction?.bitcoinAnalysis.summary ?? calculation.btcAnalysis}
            </p>
            <div className="mt-auto pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              {aiPrediction?.bitcoinAnalysis.liquidityDriver ??
                'Primary driver: Spot ETF net flows, stablecoin liquidity, and DXY inverse beta.'}
            </div>
          </article>
        </section>
      )}

      {activeSignals.length > 0 && (
        <section
          aria-label="Conditional Trading Signals"
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
        >
          <div className="pb-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Conditional Trading Signals
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Scenario-based setups requiring post-release confirmation and strict invalidation
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
            {activeSignals.map((sig) => {
              const actionColor =
                sig.action === 'BUY'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : sig.action === 'SELL'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-amber-600 dark:text-amber-400';

              return (
                <article
                  key={sig.asset}
                  className="rounded-md border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {sig.asset} · {sig.conditionLabel}
                    </span>
                    <span className={`font-mono text-sm font-bold ${actionColor}`}>
                      {sig.action}
                    </span>
                  </div>

                  <div className="text-xs space-y-1.5">
                    <div>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Entry Confirmation:{' '}
                      </span>
                      <span className="text-slate-600 dark:text-slate-400">
                        {sig.entryConfirmation}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Invalidation:{' '}
                      </span>
                      <span className="text-slate-600 dark:text-slate-400">
                        {sig.invalidation}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{sig.riskWarning}</span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
