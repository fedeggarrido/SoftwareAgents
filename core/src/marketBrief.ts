/** Pure Market Brief contract. Validation and normalization belong to server. */
export type Figure = {
  value: number | null;
  currency?: string;
  period?: string;
  unit?: string;
  class: 'observed' | 'estimated' | 'assumed' | 'unknown';
  evidenceRef?: string;
};

export type MarketEvidence = {
  id: string;
  side: 'for' | 'against';
  claim: string;
  kind: 'opinion' | 'anecdote' | 'behavior' | 'commitment' | 'market_data';
  source: {
    url?: string;
    docPath?: string;
    title: string;
    locator: string;
    retrievedAt: string;
  };
  limitations: string[];
  support: 'direct' | 'indirect' | 'weak';
  retrievalStatus?: 'fetched' | 'seen_in_search' | 'not_retrieved' | 'internal';
};

/** One bet of the portfolio (N5). The brief develops the single selected one. */
export type MarketCandidate = {
  name: string;
  oneLiner: string;
  /** N1. An unknown rate is stated as class "unknown", never invented. */
  baseRate: { claim: string; figure: Figure };
  decision: 'selected' | 'discarded';
  reason: string;
  sharedRisks: string[];
  evidenceRefs: string[];
};

export type MarketExperiment = {
  hypothesis: string;
  method: string;
  metric: string;
  successThreshold: string;
  killThreshold: string;
  durationDays: number;
  costEstimate: Figure;
  maxSpend?: Figure;
  externalEffects: ('publish' | 'contact' | 'spend' | 'charge' | 'collect_personal_data')[];
  reversible: boolean;
  requiresHuman?: boolean;
  materials: string[];
};

/** What the owner reads first, in everyday words. The rest of the brief is its backing. */
export type MarketPlainSummary = {
  /** What is sold, to whom and what they get from it. */
  idea: string;
  /** An everyday, openly hypothetical scene with a recognisable buyer. */
  example: string;
  /** Who pays, how much, and what similar sellers really earn. */
  money: string;
  /** The main reason it could fail. */
  catch: string;
  /** What the owner is asked to decide and what it commits them to. */
  decision: string;
};

export type MarketBrief = {
  schemaVersion: 'v1alpha1';
  type: 'opportunity_check';
  key: string;
  projectId: string;
  requestRef: string;
  createdAt: string;
  validUntil: string;
  scope: {
    question: string;
    inScope: string[];
    outOfScope: string[];
    markets: string[];
  };
  recommendation: {
    verdict: 'proceed' | 'proceed_with_changes' | 'test_first' | 'park';
    reasons: {
      reason: string;
      evidenceRefs: string[];
    }[];
    alternatives: string[];
    uncertainty: 'low' | 'medium' | 'high';
    attention: boolean;
  };
  offer: {
    oneLiner: string;
    notIncluded: string[];
  };
  problem: {
    who: string;
    pain: string;
    currentAlternative: string;
  };
  buyer: {
    segment: string;
    payer: string;
    channel: string;
    closer: string;
  };
  value: {
    argument: string;
    priceHypothesis: Figure;
    priceObjection: string;
  };
  sustainability?: {
    horizonMonths?: number;
    scenarios: {
      name: 'pessimistic' | 'base' | 'optimistic';
      margin: Figure;
      cashRisks: string[];
      collectionRisks: string[];
    }[];
  };
  baseRate?: {
    claim: string;
    figure: Figure;
    evidenceRef: string;
  };
  portfolio?: MarketCandidate[];
  evidence: MarketEvidence[];
  noCounterEvidence?: {
    queries: string[];
    explanation: string;
  };
  riskiestAssumption: string;
  killCriteria: string[];
  experiments: MarketExperiment[];
  principleRefs: (
    | 'P1'
    | 'P2'
    | 'P3'
    | 'P4'
    | 'P5'
    | 'P6'
    | 'P7'
    | 'P8'
    | 'P9'
    | 'P10'
    | 'P11'
    | 'P12'
    | 'P13'
    | 'N1'
    | 'N2'
    | 'N3'
    | 'N4'
    | 'N5'
  )[];
  openQuestions: string[];
  /** Absent only in proposals written before the summary existed. */
  plainSummary?: MarketPlainSummary;
  trace?: {
    executionId: string;
    agentTemplateVersion: string;
    executor: string;
    budgetUsed: Figure;
  };
};
export interface MarketRequestMetadata {
  confidentiality: 'public' | 'confidential';
  publicSummary?: string;
  /** Minimum portfolio size; structured so it reaches web runs that only get publicSummary. */
  candidateCount?: number;
}
