export type ImpactScore = 'Low' | 'Medium' | 'High' | 'Extreme';

export type EconomicOutcome = 'Positive' | 'Negative' | 'Neutral';

export type DirectionalBias = 'Bullish' | 'Bearish' | 'Neutral';

export type AssetCategory = 'ALL' | 'GOLD' | 'BTC' | 'MACRO';

export type IndicatorCode =
  | 'NFP'
  | 'CPI'
  | 'PPI'
  | 'ADP'
  | 'FOMC'
  | 'GDP'
  | 'UNEMPLOYMENT'
  | 'JOBLESS_CLAIMS';

export interface MarketQuote {
  symbol: 'XAU/USD' | 'BTC/USD' | 'DXY';
  name: string;
  price: number;
  change24hPct: number;
  high24h: number;
  low24h: number;
  unit: string;
  source: string;
  isLive: boolean;
  updatedAt: string;
  sparkline: number[];
}

export interface RssNewsItem {
  id: string;
  title: string;
  summary: string;
  link: string;
  source: string;
  publishedAt: string;
  asset: Exclude<AssetCategory, 'ALL'>;
  impactHint: ImpactScore;
  sentimentHint: DirectionalBias;
}

export interface EconomicEvent {
  id: string;
  indicator: IndicatorCode;
  title: string;
  country: 'US';
  scheduledAt: string;
  unit: string;
  impact: ImpactScore;
  forecast: number;
  previous: number;
  actual: number | null;
  status: 'Upcoming' | 'Released';
  description: string;
}

export interface SurpriseCalculation {
  indicator: IndicatorCode;
  actual: number;
  forecast: number;
  previous: number;
  rawDelta: number;
  percentSurprise: number;
  directionVsForecast: 'Beat' | 'Miss' | 'In-Line';
  economicOutcome: EconomicOutcome;
  dxyBias: DirectionalBias;
  goldBias: DirectionalBias;
  btcBias: DirectionalBias;
  impactScore: ImpactScore;
  surpriseMagnitudeLabel: string;
  goldBullishScenario: string;
  goldBearishScenario: string;
  dxyAnalysis: string;
  btcAnalysis: string;
  signals: ConditionalTradingSignal[];
}

export interface ConditionalTradingSignal {
  asset: 'XAU/USD' | 'BTC/USD';
  action: 'BUY' | 'SELL' | 'WAIT';
  conditionLabel: string;
  entryConfirmation: string;
  invalidation: string;
  riskWarning: string;
}

export interface AiMacroPrediction {
  eventId: string;
  indicator: IndicatorCode;
  generatedAt: string;
  model: string;
  economicOutcome: EconomicOutcome;
  impactScore: ImpactScore;
  headlineSummary: string;
  goldPrediction: {
    bias: DirectionalBias;
    bullishScenario: string;
    bearishScenario: string;
    keyLevels: string;
  };
  dxyAnalysis: {
    bias: DirectionalBias;
    summary: string;
    yieldDriver: string;
  };
  bitcoinAnalysis: {
    bias: DirectionalBias;
    summary: string;
    liquidityDriver: string;
  };
  tradingSignals: ConditionalTradingSignal[];
}

export interface AlertRule {
  id: string;
  eventId: string;
  eventTitle: string;
  indicator: IndicatorCode;
  scheduledAt: string;
  leadMinutes: 15 | 30 | 60;
  enabled: boolean;
  notifyBrowser: boolean;
  triggered: boolean;
}

export interface AccuracyRecord {
  id: string;
  eventTitle: string;
  indicator: IndicatorCode;
  releaseDate: string;
  predictedOutcome: EconomicOutcome;
  predictedGoldBias: DirectionalBias;
  predictedBtcBias: DirectionalBias;
  actualOutcome: EconomicOutcome | 'Pending';
  actualGoldMovePct: number | null;
  actualBtcMovePct: number | null;
  verdict: 'Hit' | 'Partial' | 'Miss' | 'Pending';
  notes: string;
}
