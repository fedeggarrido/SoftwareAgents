import type { MarketOperatorConfig } from '../../core/src/project.js';
import type { QuotaDecision } from './quotaGate.js';
import { marketRunsToday, type UsageEntry } from './usageLedger.js';

/** Research is optional: no waiting queue or override, and slice work always has priority. */
export function researchAdmission(decision: QuotaDecision, sliceStatuses: readonly string[]) {
  if (sliceStatuses.some((status) => ['READY', 'QUEUED', 'RUNNING'].includes(status)))
    return { status: 'skipped', reason: 'slice_pending' };
  return decision.status === 'wait' ? { status: 'skipped', reason: decision.reason } : decision;
}

/** Caller holds machine admission lock; Project-scoped ledger is supplied by WorkStore. */
export function marketAdmission(
  config: MarketOperatorConfig,
  entries: readonly UsageEntry[],
  decision: QuotaDecision,
  sliceStatuses: readonly string[],
) {
  if (!config.enabled) return { status: 'skipped', reason: 'market_disabled' };
  if (marketRunsToday(entries) >= config.maxRunsPerDay)
    return { status: 'skipped', reason: 'maxRunsPerDay' };
  return researchAdmission(decision, sliceStatuses);
}
