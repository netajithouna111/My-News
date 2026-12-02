import type {
  AccuracyRecord,
  ConditionalTradingSignal,
  DirectionalBias,
  EconomicOutcome,
  ImpactScore,
  IndicatorCode,
  SurpriseCalculation,
} from '../types/macro';

interface IndicatorRule {
  inverseUsd: boolean;
  extremeThreshold: number;
  highThreshold: number;
  deadband: number;
  baseImpact: ImpactScore;
  unitLabel: string;
}

const INDICATOR_RULES: Record<IndicatorCode, IndicatorRule> = {
  NFP: {
    inverseUsd: false,
    extremeThreshold: 55,
    highThreshold: 25,
    deadband: 8,
    baseImpact: 'Extreme',
    unitLabel: 'K jobs',
  },
  CPI: {
    inverseUsd: false,
    extremeThreshold: 0.3,
    highThreshold: 0.15,
    deadband: 0.04,
    baseImpact: 'Extreme',
    unitLabel: '%',
  },
  PPI: {
    inverseUsd: false,
    extremeThreshold: 0.3,
    highThreshold: 0.15,
    deadband: 0.05,
    baseImpact: 'High',
    unitLabel: '%',
  },
  ADP: {
    inverseUsd: false,
    extremeThreshold: 50,
    highThreshold: 25,
    deadband: 8,
    baseImpact: 'High',
    unitLabel: 'K jobs',
  },
  FOMC: {
    inverseUsd: false,
    extremeThreshold: 0.25,
    highThreshold: 0.1,
    deadband: 0.01,
    baseImpact: 'Extreme',
    unitLabel: '%',
  },
  GDP: {
    inverseUsd: false,
    extremeThreshold: 0.6,
    highThreshold: 0.3,
    deadband: 0.1,
    baseImpact: 'High',
    unitLabel: '%',
  },
  UNEMPLOYMENT: {
    inverseUsd: true,
    extremeThreshold: 0.3,
    highThreshold: 0.15,
    deadband: 0.04,
    baseImpact: 'High',
    unitLabel: '%',
  },
  JOBLESS_CLAIMS: {
    inverseUsd: true,
    extremeThreshold: 25,
    highThreshold: 12,
    deadband: 4,
    baseImpact: 'Medium',
    unitLabel: 'K claims',
  },
};

const IMPACT_ORDER: Record<ImpactScore, number> = {
  Low: 1,
  Medium: 2,
  High: 3,
  Extreme: 4,
};

export function roundTo(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function calculateMacroSurprise(params: {
  indicator: IndicatorCode;
  actual: number;
  forecast: number;
  previous: number;
  goldSpot?: number;
  btcSpot?: number;
  dxySpot?: number;
}): SurpriseCalculation {
  const {
    indicator,
    actual,
    forecast,
    previous,
    goldSpot = 2645,
    btcSpot = 96400,
    dxySpot = 106.2,
  } = params;

  const rule = INDICATOR_RULES[indicator];
  const rawDelta = roundTo(actual - forecast, 3);
  const absDelta = Math.abs(rawDelta);
  const percentSurprise =
    forecast !== 0 ? roundTo((rawDelta / Math.abs(forecast)) * 100, 2) : 0;

  let directionVsForecast: 'Beat' | 'Miss' | 'In-Line' = 'In-Line';
  if (absDelta > rule.deadband) {
    directionVsForecast = rawDelta > 0 ? 'Beat' : 'Miss';
  }

  // Economic outcome reflects USD/hawkish macro strength relative to expectations
  let economicOutcome: EconomicOutcome = 'Neutral';
  if (absDelta > rule.deadband) {
    const isHawkish = rule.inverseUsd ? rawDelta < 0 : rawDelta > 0;
    economicOutcome = isHawkish ? 'Positive' : 'Negative';
  }

  let impactScore: ImpactScore = rule.baseImpact;
  if (absDelta >= rule.extremeThreshold) {
    impactScore = 'Extreme';
  } else if (absDelta >= rule.highThreshold && IMPACT_ORDER[rule.baseImpact] < 3) {
    impactScore = 'High';
  } else if (absDelta <= rule.deadband && rule.baseImpact === 'Medium') {
    impactScore = 'Low';
  }

  const dxyBias: DirectionalBias =
    economicOutcome === 'Positive'
      ? 'Bullish'
      : economicOutcome === 'Negative'
        ? 'Bearish'
        : 'Neutral';

  // Gold & BTC typically trade inversely to hawkish USD/real-yield surprises
  const goldBias: DirectionalBias =
    economicOutcome === 'Positive'
      ? 'Bearish'
      : economicOutcome === 'Negative'
        ? 'Bullish'
        : 'Neutral';

  const btcBias: DirectionalBias =
    economicOutcome === 'Positive'
      ? 'Bearish'
      : economicOutcome === 'Negative'
        ? 'Bullish'
        : 'Neutral';

  const surpriseMagnitudeLabel =
    absDelta <= rule.deadband
      ? 'In-line consensus print'
      : absDelta >= rule.extremeThreshold
        ? 'Extreme tail surprise'
        : absDelta >= rule.highThreshold
          ? 'Significant macro surprise'
          : 'Moderate consensus deviation';

  const goldLow = roundTo(goldSpot * 0.992, 0);
  const goldHigh = roundTo(goldSpot * 1.008, 0);
  const btcLow = roundTo(btcSpot * 0.982, 0);
  const btcHigh = roundTo(btcSpot * 1.018, 0);

  const goldBullishScenario = `If ${indicator} prints softer than ${forecast}${rule.unitLabel} (or yields drop), watch for XAU/USD reclaim above $${goldHigh.toLocaleString()} toward $${roundTo(goldSpot * 1.016, 0).toLocaleString()} on falling real yields.`;
  const goldBearishScenario = `If ${indicator} reinforces higher-for-longer rates vs ${forecast}${rule.unitLabel}, XAU/USD risks a liquidity sweep below $${goldLow.toLocaleString()} toward $${roundTo(goldSpot * 0.984, 0).toLocaleString()}.`;

  const dxyAnalysis =
    dxyBias === 'Bullish'
      ? `DXY (${dxySpot.toFixed(2)}) gains upside momentum as the ${indicator} surprise supports hawkish Fed pricing and front-end Treasury yields.`
      : dxyBias === 'Bearish'
        ? `DXY (${dxySpot.toFixed(2)}) faces distribution pressure as softer ${indicator} data pulls forward rate-cut expectations.`
        : `DXY (${dxySpot.toFixed(2)}) remains range-bound near consensus equilibrium; watch secondary revisions and Fed speaker commentary.`;

  const btcAnalysis =
    btcBias === 'Bullish'
      ? `BTC/USD ($${btcSpot.toLocaleString()}) benefits from easing dollar liquidity and lower real yields; spot ETF inflows can amplify upside above $${btcHigh.toLocaleString()}.`
      : btcBias === 'Bearish'
        ? `BTC/USD ($${btcSpot.toLocaleString()}) faces risk-off leverage unwinding if DXY spikes; monitor $${btcLow.toLocaleString()} perp funding support.`
        : `BTC/USD ($${btcSpot.toLocaleString()}) tracks equity beta and spot ETF flows with muted macro impulse from an in-line ${indicator} print.`;

  const signals: ConditionalTradingSignal[] = [
    {
      asset: 'XAU/USD',
      action:
        goldBias === 'Bullish' ? 'BUY' : goldBias === 'Bearish' ? 'SELL' : 'WAIT',
      conditionLabel:
        goldBias === 'Bullish'
          ? `Bullish Macro Catalyst (${indicator})`
          : goldBias === 'Bearish'
            ? `Bearish Yield Pressure (${indicator})`
            : `Range Consolidation (${indicator})`,
      entryConfirmation:
        goldBias === 'Bullish'
          ? `15m candle close above $${goldHigh.toLocaleString()} with DXY failing below ${(dxySpot - 0.15).toFixed(2)}.`
          : goldBias === 'Bearish'
            ? `15m breakdown close below $${goldLow.toLocaleString()} confirmed by rising US 2Y yields.`
            : `Wait for post-release range breakout beyond $${goldLow.toLocaleString()}–$${goldHigh.toLocaleString()}.`,
      invalidation:
        goldBias === 'Bullish'
          ? `Sustained close back below $${roundTo(goldSpot * 0.994, 0).toLocaleString()} invalidates bullish continuation.`
          : goldBias === 'Bearish'
            ? `Reclaim above $${roundTo(goldSpot * 1.006, 0).toLocaleString()} invalidates short thesis.`
            : `Avoid mid-range chop; cancel pending orders if spread exceeds $1.50.`,
      riskWarning: `${impactScore} impact release: expect initial 2-minute stop-hunt wicks and widened XAU/USD spreads.`,
    },
    {
      asset: 'BTC/USD',
      action:
        btcBias === 'Bullish' ? 'BUY' : btcBias === 'Bearish' ? 'SELL' : 'WAIT',
      conditionLabel:
        btcBias === 'Bullish'
          ? `Liquidity Tailwind (${indicator})`
          : btcBias === 'Bearish'
            ? `Dollar Strength Headwind (${indicator})`
            : `Neutral Macro Impulse (${indicator})`,
      entryConfirmation:
        btcBias === 'Bullish'
          ? `5m/15m hold above $${roundTo(btcSpot * 1.005, 0).toLocaleString()} with rising spot CVD and stable perp funding.`
          : btcBias === 'Bearish'
            ? `Rejection at $${roundTo(btcSpot * 1.004, 0).toLocaleString()} followed by loss of $${btcLow.toLocaleString()}.`
            : `Wait for US equities cash open (09:30 ET) correlation confirmation.`,
      invalidation:
        btcBias === 'Bullish'
          ? `Break below $${roundTo(btcSpot * 0.988, 0).toLocaleString()} negates macro breakout.`
          : btcBias === 'Bearish'
            ? `Reclaim above $${roundTo(btcSpot * 1.012, 0).toLocaleString()} squeezes macro shorts.`
            : `No directional edge while DXY holds flat inside 0.15% band.`,
      riskWarning: `Crypto leverage liquidations frequently cascade during ${indicator} prints; cap leverage and verify spot volume.`,
    },
  ];

  return {
    indicator,
    actual,
    forecast,
    previous,
    rawDelta,
    percentSurprise,
    directionVsForecast,
    economicOutcome,
    dxyBias,
    goldBias,
    btcBias,
    impactScore,
    surpriseMagnitudeLabel,
    goldBullishScenario,
    goldBearishScenario,
    dxyAnalysis,
    btcAnalysis,
    signals,
  };
}

export function computeAccuracyMetrics(records: AccuracyRecord[]): {
  totalResolved: number;
  hits: number;
  partials: number;
  misses: number;
  pending: number;
  winRatePct: number;
  goldAccuracyPct: number;
  btcAccuracyPct: number;
} {
  const resolved = records.filter((r) => r.verdict !== 'Pending');
  const pending = records.length - resolved.length;
  const hits = resolved.filter((r) => r.verdict === 'Hit').length;
  const partials = resolved.filter((r) => r.verdict === 'Partial').length;
  const misses = resolved.filter((r) => r.verdict === 'Miss').length;

  const winRatePct =
    resolved.length > 0
      ? roundTo(((hits + partials * 0.5) / resolved.length) * 100, 1)
      : 0;

  const goldEval = resolved.filter((r) => r.actualGoldMovePct !== null);
  const goldHits = goldEval.filter((r) => {
    if (r.actualGoldMovePct === null) return false;
    if (r.predictedGoldBias === 'Bullish') return r.actualGoldMovePct > 0;
    if (r.predictedGoldBias === 'Bearish') return r.actualGoldMovePct < 0;
    return Math.abs(r.actualGoldMovePct) <= 0.25;
  }).length;

  const btcEval = resolved.filter((r) => r.actualBtcMovePct !== null);
  const btcHits = btcEval.filter((r) => {
    if (r.actualBtcMovePct === null) return false;
    if (r.predictedBtcBias === 'Bullish') return r.actualBtcMovePct > 0;
    if (r.predictedBtcBias === 'Bearish') return r.actualBtcMovePct < 0;
    return Math.abs(r.actualBtcMovePct) <= 0.6;
  }).length;

  return {
    totalResolved: resolved.length,
    hits,
    partials,
    misses,
    pending,
    winRatePct,
    goldAccuracyPct:
      goldEval.length > 0 ? roundTo((goldHits / goldEval.length) * 100, 1) : 0,
    btcAccuracyPct:
      btcEval.length > 0 ? roundTo((btcHits / btcEval.length) * 100, 1) : 0,
  };
}
