import type { ProjectOperatorConfig, TelemetryConfig } from '../../core/src/project.js';
import { MARKET_ROLE } from './constants.js';
import { addTelemetryTotals, emptyTelemetryTotals } from './telemetryCommand.js';
import type { ExecutionRecord, TaskRecord } from './workstore/WorkStore.js';

/** listUsage is Project-scoped. Count all attempts, including failed/cancelled runs. */
export function marketRunsToday(
  entries: readonly Pick<UsageEntry, 'role' | 'day'>[],
  day = new Date().toISOString().slice(0, 10),
): number {
  return entries.filter((entry) => entry.role === MARKET_ROLE && entry.day === day).length;
}

export interface UsageEntry {
  /** Absent/null in historical rows: never infer a prefix from the old prompt hash. */
  prefixHash?: string | null;
  role?: string | null;
  source?: 'backfill';
  executionId: string;
  taskKey: string;
  featureKey: string | null;
  day: string;
  startedAt: string;
  endedAt: string | null;
  durationMs: number | null;
  attempt: number | null;
  executor: string;
  model: string;
  tier: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  cacheCreateTokens: number | null;
  cacheHitRate: number | null;
  costUsd: number | null;
  quotaBefore: unknown;
  quotaAfter: unknown;
}

export function usageEntry(
  execution: ExecutionRecord,
  task: TaskRecord,
  attributes: Readonly<Record<string, string | number>>,
  prices?: TelemetryConfig['prices'],
  endedAt = new Date().toISOString(),
  quotaBefore: unknown = null,
  quotaAfter: unknown = null,
): UsageEntry {
  const totals = emptyTelemetryTotals();
  addTelemetryTotals(totals, { ...attributes }, prices);
  const known = (value: number | 'unknown') => (typeof value === 'number' ? value : null);
  return {
    prefixHash:
      typeof attributes['softwareagents.prefix.hash'] === 'string'
        ? attributes['softwareagents.prefix.hash']
        : null,
    role:
      execution.agent_role ??
      (typeof attributes['softwareagents.agent.role'] === 'string'
        ? attributes['softwareagents.agent.role']
        : null),
    executionId: execution.key,
    taskKey: execution.task_key,
    featureKey: task.feature_key,
    day: execution.started_at.slice(0, 10),
    startedAt: execution.started_at,
    endedAt,
    durationMs: Math.max(0, Date.parse(endedAt) - Date.parse(execution.started_at)),
    attempt: task.attempt + 1,
    executor: execution.executor,
    model: String(attributes['gen_ai.response.model'] ?? execution.model_id),
    tier: execution.model_tier ?? null,
    inputTokens: known(totals.inputTokens),
    outputTokens: known(totals.outputTokens),
    cacheReadTokens: known(totals.cacheReadTokens),
    cacheCreateTokens: known(totals.cacheCreateTokens),
    cacheHitRate: known(totals.cacheHitRate),
    costUsd: known(totals.costUsd),
    quotaBefore,
    quotaAfter,
  };
}

export function aggregateUsage(entries: UsageEntry[], tasks: Pick<TaskRecord, 'key' | 'status'>[]) {
  // Sum what is known; null only when nothing is. Historical executions without run logs
  // leave gaps, so *Coverage says how many executions each figure covers (a lower bound).
  const known = (key: keyof UsageEntry) => entries.filter((entry) => entry[key] !== null);
  const sum = (
    key: 'inputTokens' | 'outputTokens' | 'cacheReadTokens' | 'cacheCreateTokens' | 'costUsd',
  ) => {
    const rows = known(key);
    return rows.length ? rows.reduce((n, entry) => n + (entry[key] as number), 0) : null;
  };
  const inputTokens = sum('inputTokens');
  const costUsd = sum('costUsd');
  // Hit rate only over executions that report both counters.
  const both = entries.filter((e) => e.inputTokens !== null && e.cacheReadTokens !== null);
  const bothInput = both.reduce((n, e) => n + e.inputTokens!, 0);
  const resolvedTasks = tasks.filter((task) => task.status === 'DONE').length;
  const durations = known('durationMs');
  return {
    executions: entries.length,
    distinctPrefixHashes: new Set(entries.map((e) => e.prefixHash).filter(Boolean)).size,
    unknownPrefixExecutions: entries.filter((e) => !e.prefixHash).length,
    durationMs: durations.length ? durations.reduce((n, e) => n + e.durationMs!, 0) : null,
    inputTokens,
    outputTokens: sum('outputTokens'),
    cacheReadTokens: sum('cacheReadTokens'),
    cacheCreateTokens: sum('cacheCreateTokens'),
    costUsd,
    costCoverage: known('costUsd').length,
    tokenCoverage: known('inputTokens').length,
    cacheHitRate:
      bothInput > 0 ? both.reduce((n, e) => n + e.cacheReadTokens!, 0) / bothInput : null,
    resolvedTasks,
    costPerResolvedTaskUsd: resolvedTasks && costUsd !== null ? costUsd / resolvedTasks : null,
  };
}

export function usageSummary(
  entries: UsageEntry[],
  tasks: TaskRecord[],
  filter: { feature?: string; day?: string } = {},
) {
  const selected = entries.filter(
    (e) =>
      (!filter.feature || e.featureKey === filter.feature) && (!filter.day || e.day === filter.day),
  );
  const scopedTasks = tasks.filter(
    (t) =>
      (!filter.feature || t.feature_key === filter.feature) &&
      (!filter.day || selected.some((e) => e.taskKey === t.key)),
  );
  const groups = (key: 'taskKey' | 'featureKey' | 'day' | 'role') =>
    Object.fromEntries(
      [...new Set(selected.map((e) => e[key] ?? (key === 'role' ? 'unknown' : 'unassigned')))]
        .sort()
        .map((value) => {
          const rows = selected.filter(
            (e) => (e[key] ?? (key === 'role' ? 'unknown' : 'unassigned')) === value,
          );
          return [
            value,
            aggregateUsage(
              rows,
              scopedTasks.filter((t) => rows.some((e) => e.taskKey === t.key)),
            ),
          ];
        }),
    );
  return {
    total: aggregateUsage(selected, scopedTasks),
    byTask: groups('taskKey'),
    byFeature: groups('featureKey'),
    byDay: groups('day'),
    byRole: groups('role'),
  };
}

/** Observational caps: unknown counters and concurrent in-flight usage are not reservations. */
export function admissionBudgetReason(
  budgets: ProjectOperatorConfig['budgets'],
  entries: UsageEntry[],
  task: string,
  day = new Date().toISOString().slice(0, 10),
  executionCount = entries.filter((e) => e.taskKey === task).length,
): string | undefined {
  if (budgets?.maxAttemptsPerTask !== undefined && executionCount >= budgets.maxAttemptsPerTask)
    return 'maxAttemptsPerTask';
  const taskEntries = entries.filter((e) => e.taskKey === task);
  const cost = taskEntries.reduce((n, e) => n + (e.costUsd ?? 0), 0);
  if (budgets?.maxCostUsd !== undefined && cost >= budgets.maxCostUsd) return 'maxCostUsd';
  const taskTokens = taskEntries.reduce(
    (n, e) => n + (e.inputTokens ?? 0) + (e.outputTokens ?? 0),
    0,
  );
  if (budgets?.maxTokens !== undefined && taskTokens >= budgets.maxTokens) return 'maxTokens';
  const tokens = entries
    .filter((e) => e.day === day)
    .reduce((n, e) => n + (e.inputTokens ?? 0) + (e.outputTokens ?? 0), 0);
  if (budgets?.maxTokensPerDay !== undefined && tokens >= budgets.maxTokensPerDay)
    return 'maxTokensPerDay';
  return undefined;
}
