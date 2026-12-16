import type { Figure, MarketBrief } from '../../core/src/marketBrief.js';
import type { OpportunityFigure, OpportunityProposal } from '../../core/src/messages.js';
import { MARKET_PROPOSAL_TITLE, MARKET_ROLE } from './constants.js';

/**
 * How a Task reads on the board. A finished Mercado proposal sits in REVIEW, but no agent
 * reviews it: the owner is the next step, so the office shows it as awaiting their review.
 */
export function boardTask(
  task: { key: string; status: string; agentRole: string | null },
  title = task.key,
): { title: string; phase: string } {
  if (task.agentRole !== MARKET_ROLE) return { title, phase: task.status };
  return {
    title: MARKET_PROPOSAL_TITLE,
    phase: task.status === 'REVIEW' ? 'AWAITING_REVIEW' : task.status,
  };
}

/** Names the idea, so several proposals can be told apart. */
export function proposalTitle(brief: Pick<MarketBrief, 'offer' | 'portfolio'>): string {
  const chosen = brief.portfolio?.find((item) => item.decision === 'selected');
  return `Propuesta de Mercado: ${chosen?.name ?? brief.offer.oneLiner}`;
}

const figure = (value: Figure): OpportunityFigure => ({
  value: value.value,
  currency: value.currency ?? null,
  unit: value.unit ?? null,
  class: value.class,
});

/** The fields an owner needs to judge the proposal; the full brief stays in its document. */
export function projectOpportunity(
  brief: MarketBrief,
): Omit<OpportunityProposal, 'answer' | 'canAnswer'> {
  return {
    requestRef: brief.requestRef,
    createdAt: brief.createdAt,
    plainSummary: brief.plainSummary ?? null,
    validUntil: brief.validUntil,
    verdict: brief.recommendation.verdict,
    uncertainty: brief.recommendation.uncertainty,
    attention: brief.recommendation.attention,
    reasons: brief.recommendation.reasons.map((item) => item.reason),
    alternatives: brief.recommendation.alternatives,
    offer: brief.offer.oneLiner,
    notIncluded: brief.offer.notIncluded,
    customer: brief.buyer.segment,
    pain: brief.problem.pain,
    price: figure(brief.value.priceHypothesis),
    candidates: (brief.portfolio ?? []).map((item) => ({
      name: item.name,
      oneLiner: item.oneLiner,
      selected: item.decision === 'selected',
      reason: item.reason,
      baseRate: item.baseRate.claim,
      baseRateClass: item.baseRate.figure.class,
    })),
    experiments: brief.experiments.map((item) => ({
      hypothesis: item.hypothesis,
      method: item.method,
      durationDays: item.durationDays,
      costEstimate: figure(item.costEstimate),
      maxSpend: item.maxSpend ? figure(item.maxSpend) : null,
      successThreshold: item.successThreshold,
      killThreshold: item.killThreshold,
    })),
    killCriteria: brief.killCriteria,
    openQuestions: brief.openQuestions,
    sources: brief.evidence.map((item) => ({
      title: item.source.title,
      // Agent-supplied: only web addresses may become links.
      url: /^https?:\/\//i.test(item.source.url ?? '') ? item.source.url! : null,
      claim: item.claim,
      supports: item.side === 'for',
      retrieval: item.retrievalStatus ?? 'not_retrieved',
    })),
  };
}
