import React, { useMemo, useState } from 'react';
import { Bell, CheckCircle2, Plus } from 'lucide-react';
import type {
  AccuracyRecord,
  AlertRule,
  DirectionalBias,
  EconomicOutcome,
  IndicatorCode,
} from '../types/macro';
import { computeAccuracyMetrics } from '../utils/macroEngine';

interface AccuracyAndAlertsViewProps {
  records: AccuracyRecord[];
  alertRules: AlertRule[];
  onAddRecord: (record: AccuracyRecord) => void;
  onResolveRecord: (
    id: string,
    actualOutcome: EconomicOutcome,
    goldMovePct: number,
    btcMovePct: number,
    verdict: 'Hit' | 'Partial' | 'Miss'
  ) => void;
  onUpdateAlertRule: (id: string, patch: Partial<AlertRule>) => void;
  onTriggerTestAlert: (rule: AlertRule) => void;
}

export const AccuracyAndAlertsView: React.FC<AccuracyAndAlertsViewProps> = ({
  records,
  alertRules,
  onAddRecord,
  onResolveRecord,
  onUpdateAlertRule,
  onTriggerTestAlert,
}) => {
  const metrics = useMemo(() => computeAccuracyMetrics(records), [records]);

  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resOutcome, setResOutcome] = useState<EconomicOutcome>('Negative');
  const [resGoldMove, setResGoldMove] = useState('0.85');
  const [resBtcMove, setResBtcMove] = useState('1.40');
  const [resVerdict, setResVerdict] = useState<'Hit' | 'Partial' | 'Miss'>('Hit');

  const [newTitle, setNewTitle] = useState('');
  const [newIndicator, setNewIndicator] = useState<IndicatorCode>('CPI');
  const [newOutcome, setNewOutcome] = useState<EconomicOutcome>('Negative');
  const [newGoldBias, setNewGoldBias] = useState<DirectionalBias>('Bullish');
  const [newBtcBias, setNewBtcBias] = useState<DirectionalBias>('Bullish');
  const [formError, setFormError] = useState<string | null>(null);

  const handleCreateRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      setFormError('Enter an event title to log a prediction.');
      return;
    }
    setFormError(null);
    onAddRecord({
      id: `acc-${Date.now()}`,
      eventTitle: newTitle.trim(),
      indicator: newIndicator,
      releaseDate: new Date().toISOString().slice(0, 10),
      predictedOutcome: newOutcome,
      predictedGoldBias: newGoldBias,
      predictedBtcBias: newBtcBias,
      actualOutcome: 'Pending',
      actualGoldMovePct: null,
      actualBtcMovePct: null,
      verdict: 'Pending',
      notes: 'Logged manually from Accuracy Tracker',
    });
    setNewTitle('');
  };

  const handleConfirmResolve = (id: string) => {
    const g = Number(resGoldMove);
    const b = Number(resBtcMove);
    if (!Number.isFinite(g) || !Number.isFinite(b)) {
      setFormError('Enter valid numeric % moves for Gold and Bitcoin.');
      return;
    }
    setFormError(null);
    onResolveRecord(id, resOutcome, g, b, resVerdict);
    setResolvingId(null);
  };

  return (
    <div className="space-y-6">
      <section
        aria-label="Automatic Pre-Release Alerts"
        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Automatic Pre-Release News Alerts
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Receive countdown alerts before high-impact NFP, CPI, FOMC, and Unemployment releases
            </p>
          </div>
          {alertRules.length > 0 && (
            <button
              type="button"
              onClick={() => onTriggerTestAlert(alertRules[0])}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" aria-hidden="true" />
              Test Pre-Release Alert
            </button>
          )}
        </div>

        <ul className="divide-y divide-slate-100 dark:divide-slate-800 mt-2">
          {alertRules.map((rule) => (
            <li
              key={rule.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {rule.eventTitle}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {rule.indicator} · Scheduled{' '}
                  {new Date(rule.scheduledAt).toLocaleString([], {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label htmlFor={`lead-${rule.id}`} className="text-xs text-slate-600 dark:text-slate-400">
                  Lead time:
                </label>
                <select
                  id={`lead-${rule.id}`}
                  value={rule.leadMinutes}
                  onChange={(e) =>
                    onUpdateAlertRule(rule.id, {
                      leadMinutes: Number(e.target.value) as 15 | 30 | 60,
                    })
                  }
                  className="px-2 py-1 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  <option value={15}>15 min before</option>
                  <option value={30}>30 min before</option>
                  <option value={60}>60 min before</option>
                </select>

                <button
                  type="button"
                  onClick={() => onUpdateAlertRule(rule.id, { enabled: !rule.enabled })}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                    rule.enabled
                      ? 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-500'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {rule.enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-label="Historical Accuracy Tracker"
        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Historical Accuracy Tracker
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compares past macro predictions against actual releases and realized XAU/USD &amp; BTC/USD reactions
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Overall Win Rate</div>
            <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
              {metrics.winRatePct}%
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {metrics.hits} Hit · {metrics.partials} Partial · {metrics.misses} Miss
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">XAU/USD Direction</div>
            <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-amber-600 dark:text-amber-400">
              {metrics.goldAccuracyPct}%
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Gold scenario accuracy</div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">BTC/USD Direction</div>
            <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {metrics.btcAccuracyPct}%
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Bitcoin reaction accuracy</div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Tracked Releases</div>
            <div className="mt-1 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-slate-100">
              {metrics.totalResolved} / {records.length}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {metrics.pending} awaiting release
            </div>
          </div>
        </div>

        <form onSubmit={handleCreateRecord} className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end">
          <div className="md:col-span-2">
            <label htmlFor="track-title" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Log Prediction Event
            </label>
            <input
              id="track-title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., US Core CPI Dec"
              className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="track-ind" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Indicator
            </label>
            <select
              id="track-ind"
              value={newIndicator}
              onChange={(e) => setNewIndicator(e.target.value as IndicatorCode)}
              className="w-full px-2 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="NFP">NFP</option>
              <option value="CPI">CPI</option>
              <option value="PPI">PPI</option>
              <option value="ADP">ADP</option>
              <option value="FOMC">FOMC</option>
              <option value="GDP">GDP</option>
              <option value="UNEMPLOYMENT">UNEMPLOYMENT</option>
              <option value="JOBLESS_CLAIMS">JOBLESS_CLAIMS</option>
            </select>
          </div>

          <div>
            <label htmlFor="track-outcome" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Predicted USD
            </label>
            <select
              id="track-outcome"
              value={newOutcome}
              onChange={(e) => setNewOutcome(e.target.value as EconomicOutcome)}
              className="w-full px-2 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="Positive">Positive</option>
              <option value="Negative">Negative</option>
              <option value="Neutral">Neutral</option>
            </select>
          </div>

          <div>
            <label htmlFor="track-gold" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Gold / BTC Bias
            </label>
            <select
              id="track-gold"
              value={newGoldBias}
              onChange={(e) => {
                const val = e.target.value as DirectionalBias;
                setNewGoldBias(val);
                setNewBtcBias(val);
              }}
              className="w-full px-2 py-1.5 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="Bullish">Bullish</option>
              <option value="Bearish">Bearish</option>
              <option value="Neutral">Neutral</option>
            </select>
          </div>

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-amber-600 text-white hover:bg-slate-800 dark:hover:bg-amber-500 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add Entry
          </button>
        </form>

        {formError && (
          <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
            {formError}
          </p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                <th className="py-2.5 px-3">Date &amp; Release</th>
                <th className="py-2.5 px-3">Predicted</th>
                <th className="py-2.5 px-3">Actual</th>
                <th className="py-2.5 px-3 text-right">XAU Move</th>
                <th className="py-2.5 px-3 text-right">BTC Move</th>
                <th className="py-2.5 px-3 text-right">Verdict</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {records.map((rec) => (
                <React.Fragment key={rec.id}>
                  <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {rec.eventTitle}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {rec.releaseDate} · {rec.indicator}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                      <div>{rec.predictedOutcome} USD</div>
                      <div className="text-slate-500 dark:text-slate-400">
                        XAU: {rec.predictedGoldBias} · BTC: {rec.predictedBtcBias}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                      {rec.actualOutcome}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {rec.actualGoldMovePct !== null ? (
                        <span
                          className={
                            rec.actualGoldMovePct >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }
                        >
                          {rec.actualGoldMovePct >= 0 ? '+' : ''}
                          {rec.actualGoldMovePct.toFixed(2)}%
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {rec.actualBtcMovePct !== null ? (
                        <span
                          className={
                            rec.actualBtcMovePct >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }
                        >
                          {rec.actualBtcMovePct >= 0 ? '+' : ''}
                          {rec.actualBtcMovePct.toFixed(2)}%
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {rec.verdict === 'Pending' ? (
                        <button
                          type="button"
                          onClick={() => setResolvingId(rec.id)}
                          className="text-amber-700 dark:text-amber-400 font-medium hover:underline cursor-pointer"
                        >
                          Resolve Outcome
                        </button>
                      ) : (
                        <span
                          className={`font-semibold ${
                            rec.verdict === 'Hit'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : rec.verdict === 'Partial'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {rec.verdict}
                        </span>
                      )}
                    </td>
                  </tr>
                  {resolvingId === rec.id && (
                    <tr className="bg-slate-50 dark:bg-slate-950/60">
                      <td colSpan={6} className="p-3">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            Resolve {rec.eventTitle}:
                          </span>
                          <select
                            aria-label="Actual outcome"
                            value={resOutcome}
                            onChange={(e) => setResOutcome(e.target.value as EconomicOutcome)}
                            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          >
                            <option value="Positive">Positive USD</option>
                            <option value="Negative">Negative USD</option>
                            <option value="Neutral">Neutral USD</option>
                          </select>
                          <label className="flex items-center gap-1">
                            <span>XAU %:</span>
                            <input
                              type="number"
                              step="0.01"
                              value={resGoldMove}
                              onChange={(e) => setResGoldMove(e.target.value)}
                              className="w-16 px-2 py-1 font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                          </label>
                          <label className="flex items-center gap-1">
                            <span>BTC %:</span>
                            <input
                              type="number"
                              step="0.01"
                              value={resBtcMove}
                              onChange={(e) => setResBtcMove(e.target.value)}
                              className="w-16 px-2 py-1 font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                          </label>
                          <select
                            aria-label="Verdict"
                            value={resVerdict}
                            onChange={(e) =>
                              setResVerdict(e.target.value as 'Hit' | 'Partial' | 'Miss')
                            }
                            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          >
                            <option value="Hit">Hit</option>
                            <option value="Partial">Partial</option>
                            <option value="Miss">Miss</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleConfirmResolve(rec.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-500 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setResolvingId(null)}
                            className="px-2 py-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
