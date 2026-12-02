import React, { useMemo, useState } from 'react';
import { Bell, BellOff, Calculator, Check } from 'lucide-react';
import type { AlertRule, EconomicEvent, ImpactScore } from '../types/macro';
import { calculateMacroSurprise } from '../utils/macroEngine';

interface EconomicCalendarViewProps {
  events: EconomicEvent[];
  alertRules: AlertRule[];
  onToggleAlert: (event: EconomicEvent) => void;
  onSaveActual: (eventId: string, actual: number) => Promise<void>;
  onSelectForPrediction: (event: EconomicEvent) => void;
}

const IMPACT_FILTERS: Array<'ALL' | ImpactScore> = ['ALL', 'Extreme', 'High', 'Medium', 'Low'];

function formatCountdown(isoDate: string): string {
  const diffMs = Date.parse(isoDate) - Date.now();
  if (diffMs <= 0) return 'Released';
  const totalMins = Math.floor(diffMs / 60_000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    return `In ${days}d ${hours % 24}h`;
  }
  if (hours > 0) {
    return `In ${hours}h ${mins}m`;
  }
  return `In ${mins}m`;
}

export const EconomicCalendarView: React.FC<EconomicCalendarViewProps> = ({
  events,
  alertRules,
  onToggleAlert,
  onSaveActual,
  onSelectForPrediction,
}) => {
  const [impactFilter, setImpactFilter] = useState<'ALL' | ImpactScore>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Upcoming' | 'Released'>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [actualInput, setActualInput] = useState('');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (impactFilter !== 'ALL' && ev.impact !== impactFilter) return false;
      if (statusFilter !== 'ALL' && ev.status !== statusFilter) return false;
      return true;
    });
  }, [events, impactFilter, statusFilter]);

  const handleEditActual = (ev: EconomicEvent) => {
    setEditingId(ev.id);
    setActualInput(ev.actual !== null ? String(ev.actual) : String(ev.forecast));
    setFormError(null);
  };

  const handleSubmitActual = async (ev: EconomicEvent) => {
    const parsed = Number(actualInput);
    if (!Number.isFinite(parsed) || actualInput.trim() === '') {
      setFormError('Enter a valid numeric actual value.');
      return;
    }
    setSavingId(ev.id);
    setFormError(null);
    try {
      await onSaveActual(ev.id, parsed);
      setEditingId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save actual release');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section
      aria-label="Automated US Economic Calendar"
      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
    >
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Automated US Economic Calendar
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tracks US NFP, CPI, PPI, ADP, FOMC, GDP, Unemployment Rate, and Initial Jobless Claims with live surprise deltas
            </p>
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {(['ALL', 'Upcoming', 'Released'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === status
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {status === 'ALL' ? 'All Releases' : status}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Impact Score:</span>
          <div
            role="group"
            aria-label="Filter calendar by impact score"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800"
          >
            {IMPACT_FILTERS.map((imp) => (
              <button
                key={imp}
                type="button"
                onClick={() => setImpactFilter(imp)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  impactFilter === imp
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {imp === 'ALL' ? 'All Levels' : imp}
              </button>
            ))}
          </div>
        </div>

        {formError && (
          <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
            {formError}
          </p>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
              <th className="py-2.5 px-4">Release &amp; Window</th>
              <th className="py-2.5 px-3">Impact</th>
              <th className="py-2.5 px-3 text-right">Previous</th>
              <th className="py-2.5 px-3 text-right">Forecast</th>
              <th className="py-2.5 px-3 text-right">Actual</th>
              <th className="py-2.5 px-3 text-right">Surprise</th>
              <th className="py-2.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
            {filteredEvents.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No economic releases match the selected impact or status filters.
                </td>
              </tr>
            ) : (
              filteredEvents.map((ev) => {
                const rule = alertRules.find((r) => r.eventId === ev.id);
                const alertActive = Boolean(rule?.enabled);
                const surprise =
                  ev.actual !== null
                    ? calculateMacroSurprise({
                        indicator: ev.indicator,
                        actual: ev.actual,
                        forecast: ev.forecast,
                        previous: ev.previous,
                      })
                    : null;

                const impactStyle =
                  ev.impact === 'Extreme'
                    ? 'text-rose-600 dark:text-rose-400 font-semibold'
                    : ev.impact === 'High'
                      ? 'text-amber-600 dark:text-amber-400 font-semibold'
                      : ev.impact === 'Medium'
                        ? 'text-sky-600 dark:text-sky-400 font-medium'
                        : 'text-slate-500 dark:text-slate-400';

                return (
                  <tr
                    key={ev.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4 min-w-[240px]">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{ev.title}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2 font-mono tabular-nums">
                        <span>{ev.indicator}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {new Date(ev.scheduledAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            ev.status === 'Upcoming'
                              ? 'text-amber-700 dark:text-amber-400 font-medium'
                              : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {formatCountdown(ev.scheduledAt)}
                        </span>
                      </div>
                    </td>

                    <td className={`py-3 px-3 text-xs whitespace-nowrap ${impactStyle}`}>
                      {ev.impact}
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300">
                      {ev.previous}
                      {ev.unit}
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs font-medium text-slate-900 dark:text-slate-100">
                      {ev.forecast}
                      {ev.unit}
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs">
                      {editingId === ev.id ? (
                        <div className="inline-flex items-center gap-1">
                          <label htmlFor={`actual-${ev.id}`} className="sr-only">
                            Actual value for {ev.title}
                          </label>
                          <input
                            id={`actual-${ev.id}`}
                            type="number"
                            step="any"
                            value={actualInput}
                            onChange={(e) => setActualInput(e.target.value)}
                            className="w-20 px-2 py-1 text-right text-xs rounded border border-amber-400 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            disabled={savingId === ev.id}
                            onClick={() => handleSubmitActual(ev)}
                            aria-label={`Save actual value for ${ev.title}`}
                            className="p-1 rounded bg-emerald-600 text-white hover:bg-emerald-500 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ) : ev.actual !== null ? (
                        <button
                          type="button"
                          onClick={() => handleEditActual(ev)}
                          className="font-semibold text-slate-900 dark:text-slate-100 hover:underline cursor-pointer"
                          title="Click to update actual release"
                        >
                          {ev.actual}
                          {ev.unit}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleEditActual(ev)}
                          className="text-xs text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                        >
                          Enter Actual
                        </button>
                      )}
                    </td>

                    <td className="py-3 px-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                      {surprise ? (
                        <span
                          className={
                            surprise.economicOutcome === 'Positive'
                              ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                              : surprise.economicOutcome === 'Negative'
                                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {surprise.rawDelta > 0 ? '+' : ''}
                          {surprise.rawDelta}
                          {ev.unit} ({surprise.economicOutcome})
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">Pending</span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {ev.status === 'Upcoming' && (
                          <button
                            type="button"
                            onClick={() => onToggleAlert(ev)}
                            aria-label={`${alertActive ? 'Disable' : 'Enable'} pre-release alert for ${ev.title}`}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                              alertActive
                                ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {alertActive ? (
                              <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <BellOff className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            {alertActive ? 'Alert On' : 'Alert'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectForPrediction(ev)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-amber-600 text-white hover:bg-slate-800 dark:hover:bg-amber-500 transition-colors cursor-pointer"
                        >
                          <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
                          Analyze
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
