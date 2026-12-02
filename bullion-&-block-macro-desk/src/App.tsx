import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BellRing,
  CalendarDays,
  Code2,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { MarketStrip } from './components/MarketStrip';
import { RssWirePanel } from './components/RssWirePanel';
import { EconomicCalendarView } from './components/EconomicCalendarView';
import { PredictionEngineView } from './components/PredictionEngineView';
import { AccuracyAndAlertsView } from './components/AccuracyAndAlertsView';
import { BloggerGithubView } from './components/BloggerGithubView';
import {
  INITIAL_ACCURACY_RECORDS,
  buildInitialAlertRules,
  buildInitialEconomicCalendar,
} from './data/economicCalendarSeed';
import { calculateMacroSurprise, computeAccuracyMetrics } from './utils/macroEngine';
import type {
  AccuracyRecord,
  AlertRule,
  EconomicEvent,
  EconomicOutcome,
  MarketQuote,
  RssNewsItem,
} from './types/macro';

type ActiveTab = 'overview' | 'calendar' | 'predictor' | 'accuracy' | 'export';

const STORAGE_KEYS = {
  RECORDS: 'bb_accuracy_records_v1',
  ALERTS: 'bb_alert_rules_v1',
  THEME: 'bb_theme_v1',
};

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'predictor', label: 'Predictor', icon: TrendingUp },
  { id: 'accuracy', label: 'Accuracy', icon: ShieldCheck },
  { id: 'export', label: 'Export', icon: Code2 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(STORAGE_KEYS.THEME) === 'dark';
  });

  const [quotes, setQuotes] = useState<MarketQuote[]>([]);
  const [marketLoading, setMarketLoading] = useState(true);

  const [newsItems, setNewsItems] = useState<RssNewsItem[]>([]);
  const [feedSources, setFeedSources] = useState<
    Array<{ name: string; status: 'live' | 'fallback'; count: number }>
  >([]);
  const [feedsLoading, setFeedsLoading] = useState(true);
  const [feedsError, setFeedsError] = useState<string | null>(null);

  const [events, setEvents] = useState<EconomicEvent[]>(() =>
    buildInitialEconomicCalendar(new Date())
  );
  const [selectedEvent, setSelectedEvent] = useState<EconomicEvent | null>(null);
  const [headlineContext, setHeadlineContext] = useState('');

  const [records, setRecords] = useState<AccuracyRecord[]>(() => {
    if (typeof window === 'undefined') return INITIAL_ACCURACY_RECORDS;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.RECORDS);
      if (saved) {
        const parsed = JSON.parse(saved) as AccuracyRecord[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Fallback to initial seed
    }
    return INITIAL_ACCURACY_RECORDS;
  });

  const [alertRules, setAlertRules] = useState<AlertRule[]>(() => {
    const fallback = buildInitialAlertRules(buildInitialEconomicCalendar(new Date()));
    if (typeof window === 'undefined') return fallback;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ALERTS);
      if (saved) {
        const parsed = JSON.parse(saved) as AlertRule[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Fallback to initial rules
    }
    return fallback;
  });

  const [activeBannerAlert, setActiveBannerAlert] = useState<{
    id: string;
    title: string;
    detail: string;
  } | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem(STORAGE_KEYS.THEME, 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem(STORAGE_KEYS.THEME, 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(records));
    } catch {
      // Ignore storage quota errors
    }
  }, [records]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ALERTS, JSON.stringify(alertRules));
    } catch {
      // Ignore storage quota errors
    }
  }, [alertRules]);

  const fetchMarketData = useCallback(async () => {
    setMarketLoading(true);
    try {
      const res = await fetch('/api/market');
      if (res.ok) {
        const data = (await res.json()) as { quotes?: MarketQuote[] };
        if (Array.isArray(data.quotes)) {
          setQuotes(data.quotes);
        }
      }
    } catch {
      // Keep last known quotes
    } finally {
      setMarketLoading(false);
    }
  }, []);

  const fetchFeeds = useCallback(async (customUrl?: string, forceRefresh = false) => {
    setFeedsLoading(true);
    setFeedsError(null);
    try {
      const params = new URLSearchParams();
      if (customUrl) params.set('customUrl', customUrl);
      if (forceRefresh) params.set('refresh', '1');
      const queryStr = params.toString() ? `?${params.toString()}` : '';
      const res = await fetch(`/api/feeds${queryStr}`);
      const data = (await res.json()) as {
        items?: RssNewsItem[];
        sources?: Array<{ name: string; status: 'live' | 'fallback'; count: number }>;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to load RSS feeds');
      }
      setNewsItems(data.items ?? []);
      setFeedSources(data.sources ?? []);
    } catch (err) {
      setFeedsError(err instanceof Error ? err.message : 'Unable to sync RSS feeds');
    } finally {
      setFeedsLoading(false);
    }
  }, []);

  const fetchCalendar = useCallback(async () => {
    try {
      const res = await fetch('/api/calendar');
      if (res.ok) {
        const data = (await res.json()) as { events?: EconomicEvent[] };
        if (Array.isArray(data.events) && data.events.length > 0) {
          setEvents(data.events);
          setSelectedEvent((prev) => prev ?? data.events![0]);
        }
      }
    } catch {
      // Keep initial schedule
    }
  }, []);

  useEffect(() => {
    fetchMarketData();
    fetchFeeds();
    fetchCalendar();

    const interval = setInterval(() => {
      fetchMarketData();
    }, 60_000);

    return () => clearInterval(interval);
  }, [fetchMarketData, fetchFeeds, fetchCalendar]);

  // Automatic countdown alert check every 30s
  useEffect(() => {
    const checkAlerts = () => {
      const now = Date.now();
      for (const rule of alertRules) {
        if (!rule.enabled || rule.triggered) continue;
        const target = Date.parse(rule.scheduledAt);
        const minsLeft = Math.round((target - now) / 60_000);
        if (minsLeft > 0 && minsLeft <= rule.leadMinutes) {
          setActiveBannerAlert({
            id: rule.id,
            title: `Upcoming ${rule.indicator} Release in ${minsLeft}m`,
            detail: `${rule.eventTitle} is inside your ${rule.leadMinutes}-minute pre-release alert window. Review conditional XAU/USD and BTC/USD invalidation levels.`,
          });
          setAlertRules((prev) =>
            prev.map((r) => (r.id === rule.id ? { ...r, triggered: true } : r))
          );
          break;
        }
      }
    };
    checkAlerts();
    const timer = setInterval(checkAlerts, 30_000);
    return () => clearInterval(timer);
  }, [alertRules]);

  const handleSyncAll = () => {
    fetchMarketData();
    fetchFeeds(undefined, true);
  };

  const handleSaveActual = async (eventId: string, actual: number) => {
    const res = await fetch(`/api/calendar/${encodeURIComponent(eventId)}/actual`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actual }),
    });
    const data = (await res.json()) as { event?: EconomicEvent; error?: string };
    if (!res.ok || !data.event) {
      throw new Error(data.error || 'Failed to update event actual');
    }
    setEvents((prev) => prev.map((ev) => (ev.id === eventId ? data.event! : ev)));
  };

  const handleToggleAlert = (ev: EconomicEvent) => {
    setAlertRules((prev) => {
      const existing = prev.find((r) => r.eventId === ev.id);
      if (existing) {
        return prev.map((r) =>
          r.eventId === ev.id ? { ...r, enabled: !r.enabled, triggered: false } : r
        );
      }
      return [
        ...prev,
        {
          id: `alert-${ev.id}`,
          eventId: ev.id,
          eventTitle: ev.title,
          indicator: ev.indicator,
          scheduledAt: ev.scheduledAt,
          leadMinutes: 30,
          enabled: true,
          notifyBrowser: false,
          triggered: false,
        },
      ];
    });
  };

  const handleUpdateAlertRule = (id: string, patch: Partial<AlertRule>) => {
    setAlertRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleTriggerTestAlert = (rule: AlertRule) => {
    setActiveBannerAlert({
      id: `test-${Date.now()}`,
      title: `Pre-Release Alert: ${rule.eventTitle}`,
      detail: `${rule.leadMinutes}-minute countdown alert active for ${rule.indicator}. Check Entry Confirmation & Invalidation in Predictor.`,
    });
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(`Macro Alert: ${rule.eventTitle}`, {
        body: `${rule.leadMinutes}m pre-release window active.`,
      });
    }
  };

  const handleSelectForPrediction = (ev: EconomicEvent) => {
    setSelectedEvent(ev);
    setActiveTab('predictor');
  };

  const handleAnalyzeHeadline = (item: RssNewsItem) => {
    setHeadlineContext(`${item.title} (${item.source}) — ${item.summary}`);
    setActiveTab('predictor');
  };

  const handleAddRecord = (record: AccuracyRecord) => {
    setRecords((prev) => [record, ...prev]);
  };

  const handleResolveRecord = (
    id: string,
    actualOutcome: EconomicOutcome,
    goldMovePct: number,
    btcMovePct: number,
    verdict: 'Hit' | 'Partial' | 'Miss'
  ) => {
    setRecords((prev) =>
      prev.map((rec) =>
        rec.id === id
          ? {
              ...rec,
              actualOutcome,
              actualGoldMovePct: goldMovePct,
              actualBtcMovePct: btcMovePct,
              verdict,
            }
          : rec
      )
    );
  };

  const nextUpcomingEvent = useMemo(
    () => events.find((ev) => ev.status === 'Upcoming') ?? events[0],
    [events]
  );

  const spotlightPreview = useMemo(() => {
    if (!nextUpcomingEvent) return null;
    const goldSpot = quotes.find((q) => q.symbol === 'XAU/USD')?.price ?? 2648;
    const btcSpot = quotes.find((q) => q.symbol === 'BTC/USD')?.price ?? 96420;
    const dxySpot = quotes.find((q) => q.symbol === 'DXY')?.price ?? 106.18;
    // Preview mild miss scenario so user immediately sees directional conditional logic
    const scenarioActual =
      nextUpcomingEvent.actual ??
      Number((nextUpcomingEvent.forecast * 0.94).toFixed(2));
    return calculateMacroSurprise({
      indicator: nextUpcomingEvent.indicator,
      actual: scenarioActual,
      forecast: nextUpcomingEvent.forecast,
      previous: nextUpcomingEvent.previous,
      goldSpot,
      btcSpot,
      dxySpot,
    });
  }, [nextUpcomingEvent, quotes]);

  const accuracySummary = useMemo(() => computeAccuracyMetrics(records), [records]);
  const enabledAlertsCount = alertRules.filter((r) => r.enabled).length;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 lg:px-6 h-14 flex items-center justify-between gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('overview');
          }}
          className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0"
        >
          Bullion &amp; Block
        </a>

        <nav
          aria-label="Primary sections"
          className="hidden md:flex items-center gap-6 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-amber-600 text-slate-900 dark:text-slate-50'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={handleSyncAll}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-slate-900 dark:bg-amber-600 text-white hover:bg-slate-800 dark:hover:bg-amber-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${feedsLoading || marketLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Sync Feeds
          </button>
        </div>
      </header>

      <div className="flex-1 flex">
        {/* Desktop Sidebar Workspace Navigation */}
        <aside
          aria-label="Workspace Navigation"
          className="hidden lg:flex lg:w-64 lg:flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 justify-between shrink-0"
        >
          <div className="space-y-6">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 px-2 mb-2">
                Intelligence Views
              </div>
              <div className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-50'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {nextUpcomingEvent && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 px-2 space-y-1.5">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Next Catalyst
                </div>
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {nextUpcomingEvent.title}
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  Forecast {nextUpcomingEvent.forecast}
                  {nextUpcomingEvent.unit} · {nextUpcomingEvent.impact}
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectForPrediction(nextUpcomingEvent)}
                  className="text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  Model Scenario
                </button>
              </div>
            )}

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 px-2 space-y-1 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center justify-between">
                <span>Tracker Win Rate</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {accuracySummary.winRatePct}%
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Active Alerts</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                  {enabledAlertsCount}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <span>{darkMode ? 'Dark Desk Theme' : 'Light Editorial Theme'}</span>
              {darkMode ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
              )}
            </button>
          </div>
        </aside>

        {/* Main Workspace Content */}
        <main className="flex-1 min-w-0 p-4 lg:p-6 max-w-[1360px] mx-auto w-full space-y-6">
          {/* Mobile Tab Bar & Theme Switch */}
          <div className="flex md:hidden items-center justify-between gap-2">
            <div className="flex-1 min-w-0 grid grid-cols-5 gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`px-1.5 py-1.5 text-[11px] font-medium rounded-md text-center truncate cursor-pointer ${
                    activeTab === item.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label="Toggle color theme"
              className="p-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shrink-0 cursor-pointer"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" aria-hidden="true" />
              )}
            </button>
          </div>

          {activeBannerAlert && (
            <div
              role="status"
              className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 p-3.5 flex items-start justify-between gap-4"
            >
              <div className="flex items-start gap-2.5">
                <BellRing
                  className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <div className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                    {activeBannerAlert.title}
                  </div>
                  <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                    {activeBannerAlert.detail}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss pre-release alert"
                onClick={() => setActiveBannerAlert(null)}
                className="p-1 rounded text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/60 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
                    XAU/USD &amp; Bitcoin Macro Intelligence
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                    Live RSS wires, US economic surprise modeling, DXY sensitivity, and conditional trading setups
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('predictor')}
                  className="px-4 py-2 text-xs font-semibold rounded-md bg-amber-600 text-white hover:bg-amber-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer w-fit"
                >
                  Open AI Prediction Engine
                </button>
              </div>

              <MarketStrip quotes={quotes} loading={marketLoading} />

              {nextUpcomingEvent && spotlightPreview && (
                <section
                  aria-label="Next Catalyst and Conditional Setup"
                  className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch"
                >
                  <article className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>Upcoming High-Impact Release</span>
                        <span className="font-semibold text-rose-600 dark:text-rose-400">
                          {nextUpcomingEvent.impact} Impact
                        </span>
                      </div>
                      <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                        {nextUpcomingEvent.title}
                      </h2>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {nextUpcomingEvent.description}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        Forecast: {nextUpcomingEvent.forecast}
                        {nextUpcomingEvent.unit} · Prev: {nextUpcomingEvent.previous}
                        {nextUpcomingEvent.unit}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSelectForPrediction(nextUpcomingEvent)}
                        className="font-semibold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        Calculate Surprise
                      </button>
                    </div>
                  </article>

                  <article className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>Conditional Scenario Snapshot</span>
                        <span className="font-medium text-emerald-600 dark:text-emerald-400">
                          Dovish Miss Preview
                        </span>
                      </div>
                      <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">
                        XAU/USD &amp; BTC/USD Trigger Watch
                      </h2>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {spotlightPreview.signals[0]?.entryConfirmation}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">
                        Tracker Win Rate:{' '}
                        <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {accuracySummary.winRatePct}%
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('export')}
                        className="font-semibold text-slate-700 dark:text-slate-300 hover:underline cursor-pointer"
                      >
                        Blogger &amp; GitHub Export
                      </button>
                    </div>
                  </article>
                </section>
              )}

              <RssWirePanel
                items={newsItems}
                sources={feedSources}
                loading={feedsLoading}
                error={feedsError}
                onRefresh={(customUrl) => fetchFeeds(customUrl, true)}
                onAnalyzeHeadline={handleAnalyzeHeadline}
              />
            </div>
          )}

          {activeTab === 'calendar' && (
            <div className="space-y-6">
              <MarketStrip quotes={quotes} loading={marketLoading} />
              <EconomicCalendarView
                events={events}
                alertRules={alertRules}
                onToggleAlert={handleToggleAlert}
                onSaveActual={handleSaveActual}
                onSelectForPrediction={handleSelectForPrediction}
              />
            </div>
          )}

          {activeTab === 'predictor' && (
            <PredictionEngineView
              events={events}
              quotes={quotes}
              selectedEvent={selectedEvent}
              headlineContext={headlineContext}
              onHeadlineContextChange={setHeadlineContext}
              onLogPrediction={handleAddRecord}
            />
          )}

          {activeTab === 'accuracy' && (
            <AccuracyAndAlertsView
              records={records}
              alertRules={alertRules}
              onAddRecord={handleAddRecord}
              onResolveRecord={handleResolveRecord}
              onUpdateAlertRule={handleUpdateAlertRule}
              onTriggerTestAlert={handleTriggerTestAlert}
            />
          )}

          {activeTab === 'export' && (
            <BloggerGithubView quotes={quotes} events={events} news={newsItems} />
          )}
        </main>
      </div>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-3 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
        <span>Bullion &amp; Block Macro Desk · XAU/USD, BTC/USD &amp; US Macro Intelligence</span>
        <span>Market analysis for informational research only; verify entry confirmation and invalidation before trading.</span>
      </footer>
    </div>
  );
}
