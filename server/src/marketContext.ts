import { createHash } from 'crypto';

import type { HumanDecision } from '../../core/src/humanDecision.js';
import type { MarketRequestMetadata } from '../../core/src/marketBrief.js';
import type { MarketOperatorConfig } from '../../core/src/project.js';
import { MARKET_CONFIDENTIAL_DECISION, MARKET_RULES_PATH } from './constants.js';
import type { OwnerNote } from './opportunityAnswers.js';

/** Supplied by runtime after Operator config and HumanDecision validation, never from request data. */
export interface MarketCompilerInput {
  config: MarketOperatorConfig;
  metadata: MarketRequestMetadata;
  request: string;
  confidentialContextDecision?: HumanDecision;
  validationErrors?: readonly string[];
  outputContract?: Readonly<Record<string, unknown>>;
  /** Answers the owner wrote for Mercado, warned that they may become public. */
  ownerNotes?: readonly OwnerNote[];
}

export function marketConfidentialDecisionScope(request: string): string {
  return MARKET_CONFIDENTIAL_DECISION + createHash('sha256').update(request).digest('hex') + '/';
}

export function marketContext(input: MarketCompilerInput, brain: Readonly<Record<string, string>>) {
  const { config, metadata } = input;
  const approval = input.confidentialContextDecision;
  const confidentialApproved =
    approval?.status === 'answered' &&
    approval.answer === 'approve' &&
    !!approval.answeredBy &&
    !!approval.answeredAt &&
    approval.context.startsWith(marketConfidentialDecisionScope(input.request));
  const web =
    config.webMode === 'public' &&
    (metadata.confidentiality === 'public' || !!metadata.publicSummary || confidentialApproved);
  // Even an approved confidential run gets only the explicitly selected summary as web context.
  const summary =
    metadata.publicSummary ??
    (metadata.confidentiality === 'public' || confidentialApproved ? input.request : '');
  const validation = {
    ...(metadata.candidateCount ? { candidateCount: metadata.candidateCount } : {}),
    ...(input.outputContract ? { outputContract: input.outputContract } : {}),
    ...(input.ownerNotes?.length ? { ownerNotes: input.ownerNotes } : {}),
    ...(input.validationErrors?.length ? { validationErrors: input.validationErrors } : {}),
  };
  return {
    web,
    tools: web
      ? [
          'WebSearch',
          ...(config.webAllowlist.length
            ? config.webAllowlist.map((domain) => `WebFetch(domain:${domain})`)
            : ['WebFetch']),
        ]
      : [],
    context: web
      ? {
          kind: 'untrusted-context-data',
          ...validation,
          brain: { [MARKET_RULES_PATH]: brain[MARKET_RULES_PATH] ?? null },
          publicSummary: summary,
        }
      : { kind: 'untrusted-context-data', ...validation, brain, request: input.request },
  };
}
