import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMacroSurprise, computeAccuracyMetrics } from './macroEngine';
import type { AccuracyRecord } from '../types/macro';

test('NFP strong beat yields Positive USD outcome and Bearish Gold/BTC bias', () => {
  const result = calculateMacroSurprise({
    indicator: 'NFP',
    actual: 265,
    forecast: 195,
    previous: 182,
    goldSpot: 2650,
    btcSpot: 96000,
    dxySpot: 106.4,
  });

  assert.equal(result.rawDelta, 70);
  assert.equal(result.directionVsForecast, 'Beat');
  assert.equal(result.economicOutcome, 'Positive');
  assert.equal(result.dxyBias, 'Bullish');
  assert.equal(result.goldBias, 'Bearish');
  assert.equal(result.btcBias, 'Bearish');
  assert.equal(result.impactScore, 'Extreme');
  assert.equal(result.signals.length, 2);
  assert.equal(result.signals[0].action, 'SELL');
});

test('Unemployment Rate rise yields Negative USD outcome and Bullish Gold/BTC bias', () => {
  const result = calculateMacroSurprise({
    indicator: 'UNEMPLOYMENT',
    actual: 4.4,
    forecast: 4.1,
    previous: 4.1,
  });

  assert.equal(result.directionVsForecast, 'Beat');
  assert.equal(result.economicOutcome, 'Negative');
  assert.equal(result.dxyBias, 'Bearish');
  assert.equal(result.goldBias, 'Bullish');
  assert.equal(result.btcBias, 'Bullish');
  assert.equal(result.impactScore, 'Extreme');
  assert.equal(result.signals[0].action, 'BUY');
  assert.equal(result.signals[1].action, 'BUY');
});

test('In-line CPI print within deadband produces Neutral outcome and WAIT signals', () => {
  const result = calculateMacroSurprise({
    indicator: 'CPI',
    actual: 2.71,
    forecast: 2.7,
    previous: 2.6,
  });

  assert.equal(result.directionVsForecast, 'In-Line');
  assert.equal(result.economicOutcome, 'Neutral');
  assert.equal(result.goldBias, 'Neutral');
  assert.equal(result.signals[0].action, 'WAIT');
});

test('computeAccuracyMetrics aggregates hits, partials, misses, and asset accuracy', () => {
  const sample: AccuracyRecord[] = [
    {
      id: '1',
      eventTitle: 'NFP',
      indicator: 'NFP',
      releaseDate: '2026-11-01',
      predictedOutcome: 'Negative',
      predictedGoldBias: 'Bullish',
      predictedBtcBias: 'Bullish',
      actualOutcome: 'Negative',
      actualGoldMovePct: 0.8,
      actualBtcMovePct: 1.5,
      verdict: 'Hit',
      notes: '',
    },
    {
      id: '2',
      eventTitle: 'CPI',
      indicator: 'CPI',
      releaseDate: '2026-11-14',
      predictedOutcome: 'Positive',
      predictedGoldBias: 'Bearish',
      predictedBtcBias: 'Bearish',
      actualOutcome: 'Negative',
      actualGoldMovePct: 0.5,
      actualBtcMovePct: -0.4,
      verdict: 'Miss',
      notes: '',
    },
    {
      id: '3',
      eventTitle: 'FOMC',
      indicator: 'FOMC',
      releaseDate: '2026-12-10',
      predictedOutcome: 'Neutral',
      predictedGoldBias: 'Neutral',
      predictedBtcBias: 'Neutral',
      actualOutcome: 'Pending',
      actualGoldMovePct: null,
      actualBtcMovePct: null,
      verdict: 'Pending',
      notes: '',
    },
  ];

  const metrics = computeAccuracyMetrics(sample);
  assert.equal(metrics.totalResolved, 2);
  assert.equal(metrics.pending, 1);
  assert.equal(metrics.hits, 1);
  assert.equal(metrics.misses, 1);
  assert.equal(metrics.winRatePct, 50);
  assert.equal(metrics.goldAccuracyPct, 50);
  assert.equal(metrics.btcAccuracyPct, 100);
});
