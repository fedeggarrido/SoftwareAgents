import * as contract from '../../core/schemas/market-brief.schema.json';
import type { MarketBrief } from '../../core/src/marketBrief.js';
import {
  MARKET_INTERNAL_CODE,
  MARKET_PROCEED_EVIDENCE_KINDS,
  MARKET_RUNTIME_FIELDS,
} from './constants.js';
import { compileSchema, validateSchema } from './schemaValidation.js';

const validator = compileSchema<MarketBrief>(contract);

/** Validate persisted or normalized data; retrieval is provenance, never truth. */
export function validateMarketBrief(raw: unknown): MarketBrief {
  const brief = validateSchema(validator, raw);
  if (!brief.evidence.some((item) => item.side === 'against') && !brief.noCounterEvidence)
    throw new Error(
      'evidence: requires against evidence or noCounterEvidence with at least 3 queries',
    );
  if (brief.recommendation.verdict === 'proceed') {
    if (!brief.evidence.some((item) => MARKET_PROCEED_EVIDENCE_KINDS.has(item.kind)))
      throw new Error(
        'recommendation.proceed requires behavior, commitment or market_data evidence',
      );
  } else if (!brief.recommendation.alternatives.length) {
    throw new Error('recommendation.alternatives: non-proceed verdict requires an alternative');
  }
  const ids = new Set(brief.evidence.map((item) => item.id));
  if (ids.size !== brief.evidence.length) throw new Error('evidence: duplicate id');
  function checkRefs(value: unknown): void {
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      if (key === 'evidenceRef' && typeof child === 'string' && !ids.has(child))
        throw new Error(`evidenceRef: missing evidence ${child}`);
      if (key === 'evidenceRefs' && Array.isArray(child))
        for (const id of child)
          if (!ids.has(id)) throw new Error(`evidenceRefs: missing evidence ${id}`);
      checkRefs(child);
    }
  }
  checkRefs(brief);
  if (
    brief.portfolio &&
    brief.portfolio.filter((item) => item.decision === 'selected').length !== 1
  )
    throw new Error('portfolio: exactly one candidate must be selected');
  if (Date.parse(brief.validUntil) <= Date.parse(brief.createdAt))
    throw new Error('validUntil must be after createdAt');
  return brief;
}

/**
 * What a new run owes the owner beyond a valid document: the bets they asked to compare and a
 * summary in everyday words. Reports every gap at once, because a run gets a single correction.
 */
export function requireOwnerContent(brief: MarketBrief, candidateCount = 0): void {
  const found = brief.portfolio?.length ?? 0;
  const gaps = [
    found < candidateCount &&
      `portfolio: request needs at least ${candidateCount} candidates, got ${found}`,
    !brief.plainSummary && 'plainSummary: required, in everyday words for the owner',
    brief.plainSummary &&
      Object.values(brief.plainSummary).some((text) => MARKET_INTERNAL_CODE.test(text)) &&
      'plainSummary: internal codes such as P13, N2 or E1 mean nothing to the owner; say the idea',
  ].filter(Boolean);
  if (gaps.length) throw new Error(gaps.join('; '));
}

/** Strip agent claims to runtime authority before validating, without mutating input. */
export function normalizeMarketBrief(raw: unknown): MarketBrief {
  const clean: unknown = stripRuntime(raw);
  const brief = validateMarketBrief(clean);
  return {
    ...brief,
    evidence: brief.evidence.map((item) => ({ ...item, retrievalStatus: 'not_retrieved' })),
    experiments: brief.experiments.map((item) => ({
      ...item,
      requiresHuman: !item.reversible || item.externalEffects.length > 0,
    })),
  };
}

function stripRuntime(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripRuntime);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !MARKET_RUNTIME_FIELDS.has(key))
      .map(([key, child]) => [key, stripRuntime(child)]),
  );
}
