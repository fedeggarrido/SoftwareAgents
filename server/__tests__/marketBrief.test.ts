import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import type { MarketBrief, MarketCandidate } from '../../core/src/marketBrief.js';
import {
  normalizeMarketBrief,
  requireOwnerContent,
  validateMarketBrief,
} from '../src/marketBrief.js';
import { parseMarketRequestMetadata } from '../src/marketRequest.js';

function fixture(): MarketBrief {
  return validateMarketBrief(
    JSON.parse(
      readFileSync(new URL('./fixtures/brain/market-brief.valid.json', import.meta.url), 'utf8'),
    ),
  );
}

describe('Market Brief v1alpha1', () => {
  it('accepts valid fixture and rejects invalid fixture clearly', () => {
    expect(fixture().key).toBe('OPP-001');
    const invalid: unknown = JSON.parse(
      readFileSync(new URL('./fixtures/brain/market-brief.invalid.json', import.meta.url), 'utf8'),
    );
    expect(() => validateMarketBrief(invalid)).toThrow(/against|noCounterEvidence/);
  });
  it('requires three counter-evidence searches when no against evidence exists', () => {
    const b = fixture();
    b.evidence[0].side = 'for';
    b.noCounterEvidence = { queries: ['uno', 'dos'], explanation: 'No encontrada' };
    expect(() => validateMarketBrief(b)).toThrow(/queries/);
    b.noCounterEvidence.queries.push('tres');
    expect(validateMarketBrief(b)).toBe(b);
  });
  it('rejects proceed based only on opinions and accepts behavioral evidence', () => {
    const b = fixture();
    b.recommendation.verdict = 'proceed';
    expect(() => validateMarketBrief(b)).toThrow(/behavior/);
    b.evidence[0].kind = 'behavior';
    expect(validateMarketBrief(b)).toBe(b);
  });
  it('requires an alternative for every non-proceed verdict', () => {
    for (const verdict of [
      'park',
      'test_first',
      'proceed_with_changes',
    ] satisfies MarketBrief['recommendation']['verdict'][]) {
      const b = fixture();
      b.recommendation.verdict = verdict;
      b.recommendation.alternatives = [];
      expect(() => validateMarketBrief(b)).toThrow(/alternative/);
    }
  });
  it('requires observed Figure evidence, including base rate and experiment spending', () => {
    const b = fixture();
    b.value.priceHypothesis.class = 'observed';
    expect(() => validateMarketBrief(b)).toThrow(/evidenceRef/);
    b.value.priceHypothesis.evidenceRef = 'E1';
    b.baseRate = { claim: 'Tasa base', figure: b.value.priceHypothesis, evidenceRef: 'E1' };
    b.experiments[0].maxSpend = b.value.priceHypothesis;
    expect(validateMarketBrief(b)).toBe(b);
    b.baseRate.evidenceRef = 'missing';
    expect(() => validateMarketBrief(b)).toThrow(/missing/);
  });
  it.each([
    '<img src=x>',
    '![imagen](https://example.com/a.png)',
    '![imagen][ref]',
    'x'.repeat(4001),
  ])('rejects markup or excessive text: %s', (text) => {
    const b = fixture();
    b.scope.question = text;
    expect(() => validateMarketBrief(b)).toThrow(/question/);
  });
  it('drops forged runtime fields, preserves input, derives human requirement', () => {
    const b = fixture();
    b.evidence[0].retrievalStatus = 'fetched';
    b.trace = {
      executionId: 'fake',
      agentTemplateVersion: 'fake',
      executor: 'fake',
      budgetUsed: { value: 0, class: 'assumed' },
    };
    b.experiments[0].requiresHuman = true;
    const n = normalizeMarketBrief(b);
    expect(n.trace).toBeUndefined();
    expect(n.evidence[0].retrievalStatus).toBe('not_retrieved');
    expect(n.experiments[0].requiresHuman).toBe(false);
    expect(b.trace).toBeDefined();
    b.experiments[0].reversible = false;
    b.experiments[0].requiresHuman = false;
    expect(normalizeMarketBrief(b).experiments[0].requiresHuman).toBe(true);
    b.experiments[0].reversible = true;
    b.experiments[0].externalEffects = ['spend'];
    expect(normalizeMarketBrief(b).experiments[0].requiresHuman).toBe(true);
  });
  it('requires a nonempty kill threshold and typed effects', () => {
    const b = fixture();
    b.experiments[0].killThreshold = '';
    expect(() => validateMarketBrief(b)).toThrow(/killThreshold/);
  });
  it('rejects missing thresholds, untyped effects and non-Figure costs', () => {
    const b = fixture();
    const { killThreshold, ...experiment } = b.experiments[0];
    expect(killThreshold).toBeTruthy();
    expect(() => validateMarketBrief({ ...b, experiments: [experiment] })).toThrow(/killThreshold/);
    expect(() =>
      validateMarketBrief({
        ...b,
        experiments: [{ ...experiment, killThreshold, externalEffects: ['anything'] }],
      }),
    ).toThrow(/externalEffects/);
    expect(() =>
      validateMarketBrief({
        ...b,
        experiments: [{ ...experiment, killThreshold, costEstimate: 30 }],
      }),
    ).toThrow(/costEstimate/);
    expect(() =>
      normalizeMarketBrief({
        ...b,
        trace: 'forged',
        evidence: b.evidence.map((item) => ({ ...item, retrievalStatus: 'fake' })),
        experiments: b.experiments.map((item) => ({ ...item, requiresHuman: 'fake' })),
      }),
    ).not.toThrow();
  });
  it('does not default sustainability horizon', () => {
    const b = fixture();
    b.sustainability = {
      scenarios: [
        {
          name: 'base',
          margin: { value: 0, class: 'assumed' },
          cashRisks: [],
          collectionRisks: [],
        },
      ],
    };
    expect(normalizeMarketBrief(b).sustainability?.horizonMonths).toBeUndefined();
  });
});

describe('market portfolio', () => {
  const candidate = (name: string, decision: MarketCandidate['decision']): MarketCandidate => ({
    name,
    oneLiner: name,
    baseRate: { claim: 'Sin tasa publicada', figure: { value: null, class: 'unknown' } },
    decision,
    reason: 'Motivo',
    sharedRisks: [],
    evidenceRefs: ['E1'],
  });
  it('requires exactly one selected candidate with existing evidence', () => {
    const b = fixture();
    b.portfolio = [candidate('A', 'selected'), candidate('B', 'discarded')];
    expect(validateMarketBrief(b)).toBe(b);
    b.portfolio[1].decision = 'selected';
    expect(() => validateMarketBrief(b)).toThrow(/exactly one/);
    b.portfolio = [candidate('A', 'selected'), candidate('B', 'discarded')];
    b.portfolio[1].evidenceRefs = ['missing'];
    expect(() => validateMarketBrief(b)).toThrow(/missing/);
  });
  it('enforces the count the request asks for, and only then', () => {
    const b = fixture();
    expect(() => requireOwnerContent(b)).not.toThrow();
    b.portfolio = [candidate('A', 'selected'), candidate('B', 'discarded')];
    expect(() => requireOwnerContent(b, 3)).toThrow(/at least 3 candidates, got 2/);
    b.portfolio.push(candidate('C', 'discarded'));
    expect(() => requireOwnerContent(b, 3)).not.toThrow();
  });
  it('asks a new run for a summary the owner can read, and still opens older documents', () => {
    const b = fixture();
    b.plainSummary!.catch = 'Falla P13';
    expect(() => requireOwnerContent(b)).toThrow(/internal codes/);
    delete b.plainSummary;
    expect(() => validateMarketBrief(b)).not.toThrow();
    expect(() => requireOwnerContent(b, 3)).toThrow(/candidates.*plainSummary: required/);
  });
});

describe('market request metadata', () => {
  it('reads FEAT-005 with the portfolio size it asks for', () => {
    const source = readFileSync(
      new URL('../../.softwareagents/brain/features/requests/FEAT-005.md', import.meta.url),
      'utf8',
    );
    expect(parseMarketRequestMetadata(source).candidateCount).toBe(3);
    expect(() => parseMarketRequestMetadata('---\ncandidateCount: 9\n---\n')).toThrow(
      /candidateCount/,
    );
  });
  it('defaults confidentiality without changing free-form requests', () => {
    expect(parseMarketRequestMetadata('# Petición libre')).toEqual({
      confidentiality: 'confidential',
    });
    expect(parseMarketRequestMetadata('---\npublicSummary: Resumen\n---\nCuerpo')).toEqual({
      confidentiality: 'confidential',
      publicSummary: 'Resumen',
    });
  });
  it('accepts explicit public and enforces 600 characters', () => {
    expect(
      parseMarketRequestMetadata('---\nconfidentiality: public\n---\nTexto').confidentiality,
    ).toBe('public');
    expect(() =>
      parseMarketRequestMetadata(`---\npublicSummary: ${'x'.repeat(601)}\n---\n`),
    ).toThrow(/publicSummary/);
    expect(() => parseMarketRequestMetadata('---\nconfidentiality: other\n---\n')).toThrow(
      /confidentiality/,
    );
  });
});
