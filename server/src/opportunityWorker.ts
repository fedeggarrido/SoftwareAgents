import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { parseDocument } from 'yaml';

import * as marketBriefContract from '../../core/schemas/market-brief.schema.json';
import type { MarketBrief } from '../../core/src/marketBrief.js';
import type { ProjectConfig } from '../../core/src/project.js';
import { extractJsonObject } from './agentOutput.js';
import { taskPath } from './commands/taskFiles.js';
import {
  MARKET_BRIEF_VALIDITY_MS,
  MARKET_CONTEXT_ROOT,
  MARKET_FAILURE_DETAIL_MAX,
  MARKET_OPPORTUNITY_KEY_DIGITS,
  MARKET_OPPORTUNITY_KEY_MAX,
  MARKET_PROVENANCE_PATH,
  MARKET_VALIDATION_ATTEMPTS,
  MARKET_YAML_MAX_ALIASES,
  USAGE_BUDGET_MINUTE_MS,
} from './constants.js';
import { evalGit } from './evalTasks.js';
import type { ProbeRunner } from './executorProbes.js';
import { ClaudeCliExecutor } from './executors/claudeCliExecutor.js';
import { ExecutionRegistry } from './executors/executionRegistry.js';
import type { Executor } from './executors/executor.js';
import { WorktreeManager } from './executors/worktreeManager.js';
import type { GithubCommandRunner } from './githubCommand.js';
import { requireOwnerContent } from './marketBrief.js';
import { marketConfig } from './marketConfig.js';
import { marketExecutor } from './marketExecution.js';
import { finalizeMarketBrief, MarketRetrieval } from './marketProvenance.js';
import { parseMarketRequestMetadata } from './marketRequest.js';
import { ownerNotes } from './opportunityAnswers.js';
import { OpportunityPublicationNeedsHuman, publishOpportunity } from './opportunityPublication.js';
import { guardRequirementsWrites, requirementsSnapshot } from './requirements.js';
import { WorkerLifecycle } from './workerLifecycle.js';
import { loadWorkerAgentSpec } from './workerSupport.js';
import type { WorkStore } from './workstore/WorkStore.js';

export interface OpportunityOptions {
  executor?: Executor;
  probe?: ProbeRunner;
  publish?: GithubCommandRunner;
}

/** Worker entry for voluntary research: its own Task and lease, never a feature run. */
export async function runOpportunityWorker(
  requestRef: string,
  config: ProjectConfig,
  store: WorkStore,
  options: OpportunityOptions = {},
): Promise<{ key: string; status: 'draft' | 'skipped'; pr?: string }> {
  if (!/^(FEAT|IDEA)-\d{3}$/.test(requestRef)) throw new Error('Expected FEAT-### or IDEA-###');
  const root = config.repoRoot;
  const base = evalGit(root, [
    'rev-parse',
    '--verify',
    `${config.project.repo.defaultBranch}^{commit}`,
  ]);
  const request = evalGit(root, [
    'show',
    `${base}:${config.project.brain.path}/features/requests/${requestRef}.md`,
  ]);
  const metadata = parseMarketRequestMetadata(request);
  const provenance = parseDocument(fs.readFileSync(taskPath(root, MARKET_PROVENANCE_PATH), 'utf8'));
  if (provenance.errors.length) throw new Error('Invalid market provenance');
  const parsed: unknown = provenance.toJS({ maxAliasCount: MARKET_YAML_MAX_ALIASES });
  const referents: unknown =
    parsed && typeof parsed === 'object'
      ? Object.entries(parsed).find(([key]) => key === 'referents')?.[1]
      : undefined;
  if (!referents || typeof referents !== 'object')
    throw new Error('Missing market provenance referents');
  const names = Object.values(referents).flatMap((value: unknown) => {
    if (!value || typeof value !== 'object') return [];
    const name = Object.entries(value).find(([key]) => key === 'name')?.[1];
    return typeof name === 'string' ? [name] : [];
  });
  if (!names.length) throw new Error('Missing market provenance names');
  // Preflight before allocating a Task: a missing Brain file must not leave an OPP behind.
  const spec = loadWorkerAgentSpec(undefined, 'market-analyst');
  const listed = new Set(
    evalGit(root, [
      'ls-tree',
      '-r',
      '--name-only',
      '-z',
      base,
      '--',
      `${MARKET_CONTEXT_ROOT}/brain/`,
    ])
      .split('\0')
      .filter(Boolean),
  );
  const missing = spec.context.brainPaths.filter(
    (file) => !listed.has(`${MARKET_CONTEXT_ROOT}/${file}`),
  );
  if (missing.length)
    throw new Error(
      `Market context missing on ${config.project.repo.defaultBranch}: ${missing
        .map((file) => `${MARKET_CONTEXT_ROOT}/${file}`)
        .join(', ')}`,
    );
  const brainContents = Object.fromEntries(
    spec.context.brainPaths.map((file) => [
      file,
      evalGit(root, ['show', `${base}:${MARKET_CONTEXT_ROOT}/${file}`]),
    ]),
  );
  // SQLite's unique Task key is the cross-process allocation fence. No model is started on collision.
  const keys = store
    .listTasks()
    .map((task) => /^OPP-(\d{3})$/.exec(task.key)?.[1])
    .filter((key) => key !== undefined)
    .map(Number);
  const mergedKeys = evalGit(root, [
    'ls-tree',
    '-r',
    '--name-only',
    '-z',
    base,
    '--',
    `${config.project.brain.path}/opportunities/`,
  ])
    .split('\0')
    .flatMap((file) => {
      const match = /\/OPP-(\d{3})\.md$/.exec(file);
      return match ? [Number(match[1])] : [];
    });
  const number = Math.max(0, ...keys, ...mergedKeys) + 1;
  const key = `OPP-${String(number).padStart(MARKET_OPPORTUNITY_KEY_DIGITS, '0')}`;
  if (number > MARKET_OPPORTUNITY_KEY_MAX) throw new Error('Opportunity key range exhausted');
  store.createTask({ key, type: 'docs', agent_role: 'market-analyst' });
  const lifecycle = new WorkerLifecycle(store, key);
  let handle: ReturnType<Executor['start']> | undefined;
  let interrupted = false;
  const cancel = () => {
    interrupted = true;
    handle?.cancel();
  };
  process.on('SIGINT', cancel);
  process.on('SIGTERM', cancel);
  try {
    await lifecycle.claim();
    const tree = await new WorktreeManager({
      repositoryPath: root,
      defaultBranch: config.project.repo.defaultBranch,
      manualPreparation: true,
      trustedBase: true,
    }).create(key, 'market');
    if (
      evalGit(tree.path, ['rev-parse', 'HEAD']) !== base ||
      evalGit(tree.path, ['status', '--porcelain'])
    )
      throw new Error('Opportunity worktree baseline changed');
    await store.setTaskWorktree(key, lifecycle.owner, tree.branch, tree.path);
    const snapshot = requirementsSnapshot(tree.path);
    const common = evalGit(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
    const inner =
      options.executor ??
      new ClaudeCliExecutor({
        binary: config.operator.binaryPaths?.claude ?? 'claude',
        configDir: config.operator.executors?.claude?.configDir,
        runtimeDirectory: path.join(common, 'softwareagents/runtime'),
      });
    const registered = new ExecutionRegistry(tree.path).executor(inner, { workStore: store });
    const limits = marketConfig(config.operator.market);
    const budget = {
      deadline: Date.now() + limits.maxMinutesPerRun * USAGE_BUDGET_MINUTE_MS,
      remainingWebCalls: limits.maxWebCalls,
    };
    const retrieval = new MarketRetrieval();
    const notes = ownerNotes(store.listDecisions(), requestRef);
    let errors: string[] = [];
    let spent = 0;
    let costKnown = true;
    for (let attempt = 0; attempt < MARKET_VALIDATION_ATTEMPTS; attempt++) {
      if (interrupted) throw new Error('Opportunity interrupted');
      const executionId = randomUUID();
      const createdAt = new Date().toISOString();
      let summary: string | undefined;
      let exitCode: number | undefined;
      let skippedReason: string | undefined;
      const executor = marketExecutor(
        registered,
        config,
        store,
        lifecycle,
        base,
        options.probe,
        { ...budget },
        (paths) => {
          retrieval.setInternalContext(paths);
        },
      );
      handle = executor.start({
        executionId,
        projectId: config.project.id,
        taskKey: key,
        role: 'market-analyst',
        prompt: '',
        flags: [],
        agentSpec: spec,
        taskData: {
          task: {},
          brainContents,
          market: {
            request,
            metadata,
            config: marketConfig(config.operator.market),
            validationErrors: errors,
            ownerNotes: notes,
            outputContract: Object.fromEntries(
              Object.entries(marketBriefContract).filter(([field]) => field !== 'default'),
            ),
          },
        },
        worktreePath: tree.path,
        timeoutMin: marketConfig(config.operator.market).maxMinutesPerRun,
      });
      for await (const event of handle.events) {
        lifecycle.assertOwned();
        retrieval.observe(event);
        if (event.type === 'admissionSkipped') skippedReason = event.reason;
        if (event.type === 'toolUse' && ['WebSearch', 'WebFetch'].includes(event.toolName))
          budget.remainingWebCalls--;
        if (event.type === 'finished') {
          summary = event.resultSummary;
          exitCode = event.exitCode;
          if (event.costUsd === undefined) costKnown = false;
          else spent += event.costUsd;
        }
      }
      guardRequirementsWrites(tree.path, snapshot);
      if (interrupted) throw new Error('Opportunity interrupted');
      if (skippedReason !== undefined) {
        lifecycle.audit('skipped');
        await lifecycle.finish('CANCELLED', 'Optional opportunity check skipped');
        return { key, status: 'skipped' };
      }
      if (exitCode !== 0 || !summary) throw new Error(marketExecutorFailure(exitCode, summary));
      let brief: MarketBrief;
      try {
        brief = finalizeMarketBrief(
          JSON.parse(extractJsonObject(summary)),
          {
            key,
            projectId: config.project.id,
            requestRef,
            createdAt,
            validUntil: new Date(Date.parse(createdAt) + MARKET_BRIEF_VALIDITY_MS).toISOString(),
            trace: {
              executionId,
              agentTemplateVersion: spec.metadata.version,
              executor: inner.id,
              budgetUsed: {
                value: costKnown ? spent : null,
                currency: 'USD',
                class: costKnown ? 'estimated' : 'unknown',
              },
            },
          },
          retrieval,
          names,
        );
        requireOwnerContent(brief, metadata.candidateCount);
      } catch (error) {
        errors = [error instanceof Error ? error.message : 'Invalid MarketBrief'];
        lifecycle.audit('market_validation_failed');
        if (attempt + 1 === MARKET_VALIDATION_ATTEMPTS)
          throw new Error('MarketBrief failed validation twice');
        continue;
      }
      const pr = await publishOpportunity(
        brief,
        config,
        store,
        lifecycle,
        tree,
        base,
        options.publish,
      );
      await lifecycle.finish('REVIEW', 'Opportunity draft ready for human review');
      return { key, status: 'draft', pr };
    }
    throw new Error('Market validation attempts exhausted');
  } catch (error) {
    await lifecycle.finish(
      error instanceof OpportunityPublicationNeedsHuman ? 'WAITING_HUMAN' : 'FAILED_RETRYABLE',
      error instanceof OpportunityPublicationNeedsHuman
        ? 'Protected opportunity document requires human publication'
        : 'Opportunity check failed; explicit retry required',
    );
    throw error;
  } finally {
    handle?.cancel();
    process.removeListener('SIGINT', cancel);
    process.removeListener('SIGTERM', cancel);
    await lifecycle.stopHeartbeat();
  }
}

/** Surface the CLI's own first line (e.g. an expired login) instead of a bare failure. */
export function marketExecutorFailure(
  exitCode: number | undefined,
  summary: string | undefined,
): string {
  const detail = summary?.trim().split(/\r?\n/, 1)[0]?.slice(0, MARKET_FAILURE_DETAIL_MAX);
  return `Market executor failed (exit ${exitCode ?? 'unknown'})${detail ? `: ${detail}` : ''}`;
}
