import { setTimeout as delay } from 'node:timers/promises';

import { execFileSync } from 'child_process';
import { createHash, randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

import * as agentSchema from '../../core/schemas/agent-spec.schema.json';
import type { AgentSpec } from '../../core/src/agentSpec.js';
import type { FeatureSpec } from '../../core/src/featureSpec.js';
import type { CascadeVerifier, ModelTier } from '../../core/src/modelTier.js';
import type { ProjectConfig } from '../../core/src/project.js';
import type { ReviewReport } from '../../core/src/reviewReport.js';
import type { TestReport } from '../../core/src/testReport.js';
import { compileAgent, executorSupportsRole, TOOL_POLICY_VERSION } from './agentCompiler.js';
import {
  agentlessEligible,
  AgentlessSession,
  agentlessSpec,
  validateAgentlessBinding,
} from './agentless.js';
import { extractJsonObject } from './agentOutput.js';
import {
  architectArtifacts,
  architectBrief,
  architectPaths,
  type ArchitectProposal,
  type ArchitectRequest,
  architectTaskKey,
  openArchitectDecision,
  validateArchitect,
  writeArchitectArtifacts,
} from './architect.js';
import {
  architectureContext,
  prepareArchitectureTask,
  prepareArchitectureWorktree,
  restoreArchitectureWorktree,
} from './architecturePolicy.js';
import { type AuditEntry, AuditLog, recordAudit } from './auditLog.js';
import { CliUsageError } from './cliErrors.js';
import { taskPath } from './commands/taskFiles.js';
import { readConfig } from './configPersistence.js';
import {
  CLAUDE_OAUTH_REFRESH_CONTENTION,
  CLAUDE_OAUTH_REFRESH_RETRIES,
  CLAUDE_OAUTH_REFRESH_WAIT_MS,
  EXECUTOR_TRANSIENT_BACKOFF_MS,
  EXECUTOR_TRANSIENT_MAX_BACKOFF_MS,
  EXECUTOR_TRANSIENT_RETRIES,
  REVIEW_MAX_REWORK_ROUNDS,
  REVIEW_QUALITY_PASS_MARKER,
  VALIDATION_AUDIT_MAX_ERROR_CHARS,
  VALIDATION_AUDIT_MAX_ERRORS,
  VERIFIER_STYLE_RETRIES,
} from './constants.js';
import {
  ChangeZonesExceededError,
  developerBrief,
  type DeveloperRequest,
  developerRequest,
  developerStyleCommands,
  developerVerifier,
  guardDeveloperChanges,
  isQaAuthorTask,
  MissingTestError,
  prepareDeveloperRequest,
  resetDeveloperWorktree,
  validateDeveloperZones,
} from './developer.js';
import { DeveloperGuardError, developerGuardFailure } from './developerFailure.js';
import { type CriterionResult, EvalCriterionTerminationError } from './evalCriteria.js';
import { assertEvalRunAllowed } from './evalGuard.js';
import { EvalIntegrityError } from './evalIntegrity.js';
import { evalGit as git } from './evalTasks.js';
import {
  closeAvailabilityDecisions,
  escalateUnavailable,
  executorAuthorityBlock,
  recordExecutorQuota,
  recordExecutorQuotaSuccess,
} from './executorAvailability.js';
import { observeExecutors, type ProbeRunner, runProbe } from './executorProbes.js';
import {
  isQuotaDiagnostic,
  isTransientDiagnostic,
  quotaBackoffSeconds,
  retryAtFromDiagnostic,
} from './executorQuotaState.js';
import { ClaudeCliExecutor } from './executors/claudeCliExecutor.js';
import { CodexCliExecutor } from './executors/codexCliExecutor.js';
import { ExecutionRegistry } from './executors/executionRegistry.js';
import type { ExecutionHandle } from './executors/executor.js';
import { guardProtectedPaths } from './executors/protectedPaths.js';
import { WorktreeManager } from './executors/worktreeManager.js';
import {
  excludeCandidate,
  type ExecutionBlock,
  launchBlock,
  selectExecutor,
  type SelectionBlock,
  selectionBlock,
  type SelectionSnapshot,
  unprovenWait,
} from './executorSelection.js';
import {
  acquireExecutorSlot,
  executorSlotsDirectory,
  withMachineAdmission,
} from './executorSlots.js';
import { withoutOperatorToken } from './featureIngress.js';
import { assertTaskDependencies, featureBaseBranch } from './featureRunBase.js';
import { assertDirectRef } from './gitPublication.js';
import { HumanDecisions } from './humanDecisions.js';
import { integrationWritablePaths } from './integrationCatalog.js';
import { proposeLearnings, verifiedLearnings } from './learnings.js';
import {
  type CascadeAttempt,
  cascadeLevels,
  cascadeUsage,
  checkCascadeCriteria,
  resetCascadeWorktree,
} from './modelCascade.js';
import { loadModelPolicy, loadTierRule } from './modelPolicy.js';
import { admitModelTier } from './modelTierAdmission.js';
import {
  initialModelTier,
  MODEL_TIERS,
  type TierInputs,
  type TierSelection,
  validateModelTierSupport,
} from './modelTiers.js';
import { type OpportunityOptions, runOpportunityWorker } from './opportunityWorker.js';
import { resolveInside } from './pathGuard.js';
import { evaluatePolicy, type PolicyDecision } from './policy.js';
import { loadProjectConfig } from './projectConfig.js';
import { detectTestProfile } from './projectTestProfile.js';
import {
  qaBrief,
  qaCommands,
  QaCommandSession,
  qaRequestedCommands,
  qaSelectionReport,
  QaTestSelectionError,
  validateTestReport,
} from './qa.js';
import { readSelectionSnapshot } from './quotaCommand.js';
import { type QuotaDecision, quotaGate } from './quotaGate.js';
import {
  guardRequirementsWrites,
  nextRequirementsVersion,
  openRequirementsQuestions,
  requirementsBrief,
  requirementsDocPath,
  type RequirementsRequest,
  requirementsSnapshot,
  serializeRequirements,
  validateRequirements,
  writeRequirements,
} from './requirements.js';
import {
  isSuccessfulTaskStep,
  QA_FAILURE_PREFIX,
  REVIEW_FAILURE_PREFIX,
  reviewReworkRounds,
} from './reviewAttempts.js';
import {
  preferCrossExecutor,
  reviewerBrief,
  reviewerDecision,
  type ReviewerRequest,
  reviewerRequest,
  validateReview,
} from './reviewer.js';
import { ReviewCycle, reviewPassAllowance, reviewPassSelection } from './reviewPasses.js';
import { compileSchema, SchemaValidationError, validateSchema } from './schemaValidation.js';
import { taskBranchBase } from './taskBranchBase.js';
import { taskModelInputs } from './taskModelInputs.js';
import { ExecutionTelemetry, TelemetrySink, type TelemetrySpan } from './telemetry.js';
import { openBudgetDecision, UsageBudgetExceeded, watchExecutionBudget } from './usageBudgets.js';
import { admissionBudgetReason, usageEntry } from './usageLedger.js';
import {
  styleOnlyFailures,
  type VerifierFailure,
  verifierFailure,
  verifierFailureReason,
} from './verifierFeedback.js';
import {
  isAgentEnvironmentFailure,
  isVerifierInfrastructureFailure,
  VERIFIER_INFRASTRUCTURE_PREFIX,
  VerifierInfrastructureError,
} from './verifierInfrastructure.js';
import { WorkerLifecycle } from './workerLifecycle.js';
import { clearWorkerOAuthLock } from './workerOAuthLock.js';
import { persistWorkerReview } from './workerReview.js';
import {
  acquireTaskLock,
  failureDiagnostic,
  legacyMachinePolicy,
  loadWorkerAgentSpec,
  requireGitIdentity,
  workerCommitSubject,
  workerRole,
} from './workerSupport.js';
export {
  acquireTaskLock,
  loadWorkerAgentSpec,
  parseWorkerArgs,
  workerCommitSubject,
} from './workerSupport.js';
import { publishWorkerResult } from './workerPublication.js';
import { openWorkStore } from './workstore/SqliteWorkStore.js';
import type { WorkStore } from './workstore/WorkStore.js';

export interface WorkerArgs {
  task: string;
  brief?: string;
  executor?: 'claude' | 'codex';
  selectExecutor?: boolean;
}

export interface WorkerOptions {
  opportunity?: {
    requestRef: string;
    config: ProjectConfig;
    store: WorkStore;
    options?: OpportunityOptions;
  };
  cwd?: string;
  /** Trusted feature CLI entry; reuses admission, leases and executor containment. */
  requirements?: RequirementsRequest;
  architect?: ArchitectRequest;
  developer?: DeveloperRequest;
  reviewer?: ReviewerRequest;
  /** QA reuses the read-only Reviewer execution cycle, with a different report/outcome. */
  qa?: boolean;
  /** Injection for protocol tests only; CLI obtains binary exclusively from Operator config. */
  binaryArgs?: readonly string[];
  log?: (message: string) => void;
  /** Probe runner for the launch-time availability check; defaults to real probes. */
  probe?: ProbeRunner;
  /** Internal eval runner only: same launch path, disposable detached tree, no commit. */
  evaluation?: {
    worktreePath: string;
    executor: 'claude' | 'codex';
    tier: ModelTier;
    /** Exact Operator verifier binding for an explicitly requested cascade eval. */
    cascadeTask?: string;
    agentless?: import('../../core/src/project.js').AgentlessBinding;
    validateAgentless?: (tree: string, signal: AbortSignal) => Promise<boolean>;
    /** Eval bank integrity ceiling applies before every cascade verifier as well. */
    allowedPaths: string[];
    agentSpec?: AgentSpec;
    /** Kept in memory; eval result storage must never contain a brief/prompt file. */
    brief: string;
    timeoutMin: number;
    settled: (span: TelemetrySpan | undefined, terminationConfirmed: boolean) => void;
  };
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

export interface WorkerResult {
  opportunity?: Awaited<ReturnType<typeof runOpportunityWorker>>;
  branch: string;
  commit: string | null;
  stat: string;
  designErrors?: string[];
  requirementsQuestions?: string[];
  requirementsVersion?: string;
  quotaDecision?: QuotaDecision;
  policyDecision?: PolicyDecision;
  /** SA-090: waiting needs the Operator; the deduplicated Human Decision, if recorded. */
  availabilityBlock?: { code: SelectionBlock['code']; decisionId: string | null };
  blockedCause?: ExecutionBlock;
  evaluationSuccess?: boolean;
  evaluationVerifierFailed?: boolean;
}

class WorkerExecutionError extends Error {}

// Preserve error identity (including persistence/recovery error codes) while carrying
// the diagnostic from the execution scope, where finished.exitCode is still known.
const workerFailureReasons = new WeakMap<Error, string>();

export async function runWorker(
  args: WorkerArgs,
  options: WorkerOptions = {},
): Promise<WorkerResult> {
  if (!options.evaluation && process.platform !== 'win32')
    throw new CliUsageError(
      'worker run requires Windows: POSIX process-tree recovery is not supported',
    );
  if (options.opportunity) {
    const { requestRef, config, store, options: marketOptions } = options.opportunity;
    if (args.task !== requestRef) throw new Error('Opportunity worker request binding changed');
    if (store.projectId !== config.project.id)
      throw new Error('Opportunity Project binding changed');
    requireGitIdentity(config.repoRoot);
    const opportunity = await runOpportunityWorker(requestRef, config, store, marketOptions);
    const task = store.getTask(opportunity.key);
    if (!task?.branch) throw new Error('Opportunity worker lost its registered branch');
    return {
      branch: task.branch,
      commit: task.review_ref?.sha ?? null,
      stat: '',
      opportunity,
    };
  }
  if (options.evaluation) return runWorkerExecution(args, options);
  const cwd = options.cwd ?? process.cwd();
  const config = loadProjectConfig(cwd, true);
  if (!config)
    throw new CliUsageError(
      'worker run requires .softwareagents/project.yaml in the main checkout',
    );
  requireGitIdentity(cwd);
  if (
    options.architect
      ? args.task !== architectTaskKey(options.architect.key)
      : options.requirements
        ? !/^FEAT-\d{3}$/.test(args.task) || options.requirements.key !== args.task
        : options.reviewer
          ? args.task !== options.reviewer.task.key || !/^FEAT-\d{3}-T\d{2}$/.test(args.task)
          : options.developer
            ? args.task !== options.developer.task.key || !/^FEAT-\d{3}-T\d{2}$/.test(args.task)
            : !/^SA-\d{3,}$/.test(args.task)
  )
    throw new CliUsageError('Invalid task key');
  const common = path.resolve(cwd, git(cwd, ['rev-parse', '--git-common-dir']));
  const legacyLock = resolveInside(common, `softwareagents/locks/${args.task}.lock`);
  if (fs.existsSync(legacyLock))
    throw new CliUsageError(
      `Task locked: ${legacyLock}. Verify legacy worker and executor have stopped before removing it.`,
    );
  const store = await openWorkStore({ repositoryPath: cwd, projectId: config.project.id });
  const lifecycle = new WorkerLifecycle(store, args.task);
  const developerRetry =
    !!options.developer && store.getTask(args.task)?.status === 'FAILED_RETRYABLE';
  try {
    const budgetReason = admissionBudgetReason(
      config.operator.budgets,
      store.listUsage(),
      args.task,
      undefined,
      store.listExecutions().filter((execution) => execution.task_key === args.task).length,
    );
    if (budgetReason) {
      await openBudgetDecision(store, args.task, budgetReason);
      process.exitCode = 3;
      return { branch: '', commit: null, stat: '' };
    }
    if (options.reviewer) {
      if (
        JSON.stringify(
          reviewerRequest(
            store,
            config,
            options.reviewer.key,
            args.task,
            undefined,
            options.qa ? 'qa' : 'review',
          ),
        ) !== JSON.stringify(options.reviewer)
      )
        throw new Error(`${options.qa ? 'QA' : 'Reviewer'} context changed`);
    }
    if (options.developer) {
      const current = await prepareDeveloperRequest(store, config, options.developer);
      if (!current) {
        process.exitCode = 3;
        return { branch: '', commit: null, stat: '' };
      }
      if (JSON.stringify(current) !== JSON.stringify(options.developer))
        throw new Error('Developer context changed');
      if (store.getTask(args.task)?.review_ref)
        throw new Error('Developer task already has a review_ref');
      const record = store.getTask(args.task)!;
      if (
        developerRetry &&
        !isVerifierInfrastructureFailure(record.blocked_reason) &&
        !developerGuardFailure(record.blocked_reason) &&
        record.attempt + 1 >= record.max_attempts
      ) {
        await store.transition(
          record.key,
          record.version,
          'FAILED_FINAL',
          record.blocked_reason ?? 'Developer max_attempts exhausted',
          'operator',
        );
        throw new Error('Developer max_attempts exhausted; FAILED_FINAL requires human review');
      }
    }
    if (options.architect) prepareArchitectureTask(store, options.architect.key);
    if (options.requirements) {
      const existing = store.getTask(args.task);
      if (existing && (existing.agent_role !== 'requirements-analyst' || existing.type !== 'docs'))
        throw new CliUsageError('Feature task belongs to another workflow');
      if (!existing)
        store.createTask({ key: args.task, type: 'docs', agent_role: 'requirements-analyst' });
      if (existing?.status === 'FAILED_RETRYABLE' && !options.requirements.revision)
        await store.transition(
          existing.key,
          existing.version,
          'READY',
          'Explicit Requirements retry',
          'operator',
        );
    }
    // Availability decisions must be re-evaluated by selection before claim.
    if (
      options.requirements?.revision ||
      options.architect?.revision ||
      store.getTask(args.task)?.status !== 'WAITING_HUMAN'
    )
      await lifecycle.claim(
        options.requirements?.revision ?? options.architect?.revision,
        options.reviewer ? (options.qa ? 'qa' : 'review') : false,
      );
    const result = await runWorkerExecution(args, options, lifecycle, config, developerRetry);
    if (result.quotaDecision?.status === 'wait' && !result.availabilityBlock) {
      if (options.reviewer)
        await lifecycle.finish(
          options.qa ? 'QA' : 'REVIEW',
          `${options.qa ? QA_FAILURE_PREFIX : REVIEW_FAILURE_PREFIX}category=${result.quotaDecision.cause ?? 'quota'}; exit_code=unknown`,
        );
      else await lifecycle.wait(result.quotaDecision);
    } else if (!result.availabilityBlock && !result.policyDecision)
      await lifecycle.finish(
        'REVIEW',
        result.commit ? `Runtime commit ${result.commit}` : 'Execution finished without changes',
      );
    if (result.designErrors) {
      await openArchitectDecision(store, options.architect!.key, result.designErrors);
      process.exitCode = 3;
    }
    if (result.requirementsQuestions)
      await openRequirementsQuestions(
        store,
        args.task,
        result.requirementsQuestions,
        result.requirementsVersion,
      );
    return result;
  } catch (error) {
    if (error instanceof UsageBudgetExceeded) {
      await lifecycle.idleForDecision(error.message);
      await openBudgetDecision(store, args.task, error.message);
      process.exitCode = 3;
      return { branch: '', commit: null, stat: '' };
    }
    const executionFailure = error instanceof Error ? workerFailureReasons.get(error) : undefined;
    const guard =
      error instanceof ChangeZonesExceededError ||
      error instanceof MissingTestError ||
      error instanceof DeveloperGuardError;
    const diagnostic = guard ? error.diagnostic() : undefined;
    const history = store
      .listDomainEvents(args.task)
      .filter((event) => event.type === 'TASK_TRANSITIONED');
    // A successful step or an explicit operator reset starts a fresh correction cycle.
    // Looking beyond the last failure also bounds alternating guard violations.
    const reset = history
      .map(
        (event) =>
          isSuccessfulTaskStep(event) ||
          (event.to_status === 'READY' && event.reason !== 'Retry lease'),
      )
      .lastIndexOf(true);
    const repeated =
      !!options.developer &&
      !!diagnostic &&
      history.slice(reset + 1).some((event) => {
        const previous = developerGuardFailure(event.reason);
        return (
          previous?.category === developerGuardFailure(diagnostic)?.category &&
          (!(error instanceof DeveloperGuardError) || previous?.detail === error.message)
        );
      });
    const executorInfrastructure =
      !!options.developer &&
      /category=(spawn|auth|timeout|lease|workspace);/.test(
        executionFailure ?? (error instanceof WorkerExecutionError ? error.message : ''),
      );
    const humanGate = repeated || executorInfrastructure;
    if (humanGate) process.exitCode = 3;
    await lifecycle.finish(
      humanGate
        ? 'WAITING_HUMAN'
        : options.reviewer
          ? options.qa
            ? 'QA'
            : 'REVIEW'
          : 'FAILED_RETRYABLE',
      (options.reviewer ? (options.qa ? QA_FAILURE_PREFIX : REVIEW_FAILURE_PREFIX) : '') +
        (diagnostic
          ? repeated
            ? 'Developer failed: ' +
              JSON.stringify({
                ...developerGuardFailure(diagnostic),
                gate: 'repeated_guard; human review required',
              })
            : diagnostic
          : error instanceof VerifierInfrastructureError
            ? error.message
            : error instanceof EvalCriterionTerminationError
              ? VERIFIER_INFRASTRUCTURE_PREFIX +
                'verifier termination unconfirmed; SA-026 recovery required'
              : error instanceof WorkerExecutionError
                ? error.message
                : (executionFailure ??
                  `Worker failed (${failureDiagnostic(error instanceof Error ? error.message : '')})`)),
    );
    throw error;
  } finally {
    await lifecycle.stopHeartbeat();
    store.close();
  }
}

async function runWorkerExecution(
  args: WorkerArgs,
  options: WorkerOptions,
  lifecycle?: WorkerLifecycle,
  initialConfig?: ProjectConfig,
  developerRetry = false,
): Promise<WorkerResult> {
  if (options.evaluation) assertEvalRunAllowed();
  const telemetryStart = Date.now();
  const cwd = options.cwd ?? process.cwd();
  const log = options.log ?? console.log;
  const config = initialConfig ?? loadProjectConfig(cwd, true);
  if (!config)
    throw new CliUsageError(
      'worker run requires .softwareagents/project.yaml in the main checkout',
    );
  const decision = evaluatePolicy('launch_execution', 'human', config.operator.autonomyLevel);
  let executionId = randomUUID();
  let tierSelection: TierSelection | undefined;
  const audit = (status: string, details: Omit<AuditEntry['outcome'], 'status'> = {}) =>
    recordAudit(
      'launch_execution',
      'execution',
      executionId,
      {
        status,
        ...details,
        ...(tierSelection
          ? {
              tier: tierSelection.tier,
              executor: tierSelection.choice?.executor ?? null,
              model: tierSelection.choice?.model ?? null,
              effort: tierSelection.choice?.effort ?? null,
              reason: tierSelection.reason,
            }
          : {}),
      },
      {
        projectId: config.project.id,
        actorType: 'human',
        actorId: 'operator',
        taskKey: args.task,
        executionId,
        policyDecision: decision,
        input: args,
      },
    );
  if (decision.outcome !== 'allow' || !readConfig().projects[config.project.id]) {
    audit('denied');
    throw new CliUsageError('Operator config must authorize execution for this Project');
  }
  audit('policy_allowed');
  // Resolve/read before any launch; task data never selects executable or authority.
  const brief =
    (options.reviewer ? reviewerBrief(options.reviewer) : undefined) ??
    (options.developer ? developerBrief(options.developer) : undefined) ??
    (options.architect ? architectBrief(options.architect, {}) : undefined) ??
    (options.requirements ? requirementsBrief(options.requirements) : undefined) ??
    options.evaluation?.brief ??
    (args.brief
      ? fs.readFileSync(path.resolve(cwd, args.brief), 'utf8')
      : JSON.stringify(lifecycle?.store.getTask(args.task) ?? { key: args.task }));
  let role = workerRole(options, lifecycle?.store.getTask(args.task)?.agent_role);
  const writableMetadataPaths = options.developer
    ? integrationWritablePaths(options.developer.task, config.project.brain.path)
    : [];
  if (['qa-author', 'integrations'].includes(role) && !options.developer)
    throw new CliUsageError('El rol requiere feature develop con una tarea validada.');
  let spec = validateSchema(
    compileSchema<AgentSpec>(agentSchema),
    options.evaluation?.agentSpec ?? loadWorkerAgentSpec(undefined, role),
  );
  const taskData = {
    // Only lessons backed by a recorded human approval; no store means none (fail closed).
    approvedLearnings: lifecycle?.store
      ? verifiedLearnings(config.repoRoot, (key) => lifecycle.store.getHumanDecision(key))
      : [],
    learningScope: {
      zones: (options.developer?.task ?? options.reviewer?.task)?.changeZones ?? [],
      role,
      taskType: (options.developer?.task ?? options.reviewer?.task)?.type ?? '',
    },
    documentationOnly: options.developer?.task.type === 'doc',
    testProfile: detectTestProfile(config.repoRoot),
    task: { key: args.task, brief, verifierFailures: [] as VerifierFailure[] },
    brainContents: {} as Record<string, string>,
    repository: {
      projectId: config.project.id,
      ...(options.requirements || options.architect
        ? { brainPath: config.project.brain.path }
        : {}),
    },
  };
  let compiled = compileAgent(spec, role, taskData);
  // Explicit selection only narrows the Operator catalog.
  let tierPolicy =
    config.operator.modelTiers && args.executor
      ? ({
          ...config.operator.modelTiers,
          tiers: Object.fromEntries(
            Object.entries(config.operator.modelTiers.tiers).map(([tier, value]) => [
              tier,
              {
                ...value,
                candidates: value!.candidates.filter((c) => c.executor === args.executor),
              },
            ]),
          ),
        } as typeof config.operator.modelTiers)
      : config.operator.modelTiers;
  if (options.evaluation && !tierPolicy)
    throw new CliUsageError('eval run requires an Operator modelTiers catalog');
  const tierRule = tierPolicy ? (tierPolicy.rule ?? loadTierRule(cwd)) : undefined;
  const loadedPolicy = !tierPolicy && args.selectExecutor ? loadModelPolicy(cwd) : undefined;
  let modelPolicy =
    loadedPolicy && args.executor
      ? Object.fromEntries(
          Object.entries(loadedPolicy).map(([key, choices]) => [
            key,
            choices!.filter((c) => c.executor === args.executor),
          ]),
        )
      : loadedPolicy;
  let selection = modelPolicy
    ? selectExecutor(spec, modelPolicy, readSelectionSnapshot(config.operator))
    : undefined;
  let admissionTier: ModelTier | null = null;
  const blockedCause = (gate: QuotaDecision, found?: SelectionBlock): ExecutionBlock => {
    const tier = tierSelection?.requestedTier ?? admissionTier;
    const exclusions = found?.exclusions ?? tierSelection?.exclusions ?? [];
    const candidates = tier ? tierPolicy?.tiers[tier]?.candidates : undefined;
    return {
      code: found?.code ?? gate.cause ?? 'admission_busy',
      tier,
      executor:
        tierSelection?.choice?.executor ??
        found?.exclusions.find((e) => e.code === found.code)?.executor ??
        found?.exclusions[0]?.executor ??
        (candidates?.length === 1 ? candidates[0].executor : undefined) ??
        selection?.choice?.executor ??
        null,
      reason: gate.reason,
      exclusions,
    };
  };
  /**
   * SA-090: waiting cannot fix this (disabled, no level, CLI missing/unsupported/
   * logged out). One deduplicated Human Decision per Project, scope and cause
   * blocks the Task; failing to record it never turns the wait into a launch.
   */
  const escalate = async (
    found: SelectionBlock,
    gate: QuotaDecision,
    scope: string,
    open?: WorkStore,
  ) => {
    let decisionId: string | null = null;
    const cause = blockedCause(gate, found);
    audit('availability_blocked', { blockedCause: cause });
    if (options.reviewer && found.code !== 'code_execution_not_mediated') {
      await lifecycle?.finish(
        options.qa ? 'QA' : 'REVIEW',
        `${options.qa ? QA_FAILURE_PREFIX : REVIEW_FAILURE_PREFIX}category=${found.code}; exit_code=unknown`,
      );
      process.exitCode = 3;
      return {
        branch: '',
        commit: null,
        stat: '',
        availabilityBlock: { code: found.code, decisionId },
        blockedCause: cause,
      };
    }
    if (options.evaluation) {
      return {
        branch: '',
        commit: null,
        stat: '',
        quotaDecision: gate,
        availabilityBlock: { code: found.code, decisionId },
        blockedCause: cause,
      };
    }
    try {
      const { openWorkStore } = await import('./workstore/SqliteWorkStore.js');
      const store =
        open ?? (await openWorkStore({ repositoryPath: cwd, projectId: config.project.id }));
      try {
        if (options.reviewer) await lifecycle?.finish(options.qa ? 'QA' : 'REVIEW', found.code);
        else await lifecycle?.idleForDecision(found.code);
        const result = await escalateUnavailable(
          store,
          config.operator.autonomyLevel,
          args.task,
          scope,
          found,
          executionId,
        );
        decisionId = result.decisionId;
        log(
          `${found.code}: ${args.task} waits for the operator (Human Decision ${decisionId}${result.created ? '' : ', already open'})`,
        );
      } finally {
        if (!open) store.close();
      }
    } catch (error) {
      log(`${found.code}: Human Decision not recorded: ${(error as Error).message}`);
    }
    log(gate.reason);
    process.exitCode = 3;
    return {
      branch: '',
      commit: null,
      stat: '',
      quotaDecision: { ...gate, cause: 'disabled' } as QuotaDecision,
      availabilityBlock: { code: found.code, decisionId },
      blockedCause: cause,
    };
  };
  const common = path.resolve(cwd, git(cwd, ['rev-parse', '--git-common-dir']));
  // Identity is checked without writing Git configuration or consuming a runtime slot.
  try {
    for (const identity of ['GIT_AUTHOR_IDENT', 'GIT_COMMITTER_IDENT'])
      if (!options.evaluation)
        execFileSync('git', ['var', identity], {
          env: withoutOperatorToken(process.env),
          cwd,
          encoding: 'utf8',
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
  } catch {
    throw new CliUsageError(
      'worker run requires valid Git author and committer identity; configure it before launching',
    );
  }
  const release = options.evaluation ? acquireTaskLock(common, args.task) : () => {};
  let handle: ExecutionHandle | undefined;
  let interrupted = false;
  let executionFinished = false;
  let eventsStarted = false;
  let slotFailure: unknown;
  let slot: ReturnType<typeof acquireExecutorSlot>;
  const workStore = lifecycle?.store;
  let stopBudgetWatch = () => {};
  let budgetExceeded = false;
  let quotaBefore: unknown = null;
  const persistUsage = async () => {
    const execution = workStore?.getExecution(executionId);
    if (!execution || (execution.pid !== null && !execution.tree_closed_at)) return;
    const entry = usageEntry(
      execution,
      workStore!.getTask(args.task)!,
      telemetry?.usageAttributes ?? {},
      config.operator.telemetry?.prices,
      execution.tree_closed_at ?? new Date().toISOString(),
      quotaBefore,
      readSelectionSnapshot(config.operator).capacities,
    );
    entry.attempt = workStore!.listUsage().filter((row) => row.taskKey === args.task).length + 1;
    entry.featureKey ??=
      options.developer?.key ??
      options.reviewer?.key ??
      options.architect?.key ??
      options.requirements?.key ??
      null;
    await workStore!.recordUsage(entry);
  };
  let telemetry: ExecutionTelemetry | undefined;
  let telemetryStatus: 'ok' | 'error' | 'require_human' = 'error';
  const verifierAbort = new AbortController();
  let verifierClosed = true;
  let attempt = 0;
  let tierIndex = 0;
  let styleRetries = 0;
  let escalatedFrom: ModelTier | undefined;
  let cascade: NonNullable<typeof tierPolicy>['cascade'];
  let verifier: CascadeVerifier | undefined;
  let usingDefaultVerifier = false;
  let levels: ModelTier[] = [];
  let tree: { path: string; branch: string };
  let base: string;
  let startingHead: string;
  let retryPrepared = false;
  let attemptRecorded = false;
  let exitCode: number | undefined;
  let executionDiagnostic: string | undefined;
  let containmentCorrection: string | undefined;
  let guardCorrection: { before: string; executor: string; selection: string } | undefined;
  let correctionPending = false;
  let oauthRefreshContention = false;
  let oauthRefreshRetries = 0;
  let runtimeQuota: QuotaDecision | undefined;
  let requirementsAttempt = 0;
  let requirementsOutput = '';
  let qaEvidence: TestReport['commands'] | undefined;
  let qaSession: QaCommandSession | undefined;
  let qaRequestsUsed = false;
  let featureSpec: FeatureSpec | undefined;
  let designProposal: ArchitectProposal | undefined;
  let designFiles: Map<string, string> | undefined;
  let designContext: Record<string, string | null> = {};
  let requirementsBefore: Map<string, string> | undefined;
  const reviewCycle =
    options.reviewer && !options.qa
      ? new ReviewCycle(
          reviewPassSelection({ workType: 'review', size: options.reviewer.task.size }, tierRule),
        )
      : undefined;
  if (reviewCycle) {
    taskData.task.brief = reviewerBrief(options.reviewer!, [], reviewCycle.pass);
    compiled = compileAgent(spec, role, taskData);
  }
  const finishReview = async (report: ReviewReport): Promise<WorkerResult> => {
    const binding = reviewCycle!.passes.at(-1)!;
    const capped = await persistWorkerReview(
      options.reviewer!,
      config,
      workStore!,
      lifecycle!,
      report,
      binding,
      requirementsBefore!,
      taskData,
      audit,
    );
    telemetryStatus = capped ? 'require_human' : 'ok';
    if (capped) process.exitCode = 3;
    log(`${args.task}: ${report.verdict} -> ${workStore!.getTask(args.task)!.status}`);
    return { branch: tree.branch, commit: null, stat: '' };
  };
  const featureDoc = options.requirements
    ? requirementsDocPath(config.project.brain.path, options.requirements.key)
    : undefined;
  const recordAttempt = async (
    results: CriterionResult[],
    result: CascadeAttempt['result'],
    reason?: string,
  ) => {
    if (!verifier || !telemetry || !tree || attemptRecorded || !tierSelection?.choice) return;
    const outcome: CascadeAttempt = {
      attempt: attempt + 1,
      escalatedFrom,
      tier: tierSelection.tier!,
      executor: tierSelection.choice.executor,
      model: tierSelection.choice.model,
      verifiers: results,
      result,
      exitCode: exitCode ?? null,
      ...(reason ? { reason } : {}),
      usage: cascadeUsage(telemetry.usageAttributes, config.operator),
    };
    // A failed append must not be retried by the fallback in finally.
    attemptRecorded = true;
    try {
      new ExecutionRegistry(tree.path).cascadeAttempt(executionId, args.task, outcome);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code ?? 'unknown';
      log(`Cascade attempt persistence failed: ${code}`);
      audit('cascade_attempt_persistence_error', { code, attempt: attempt + 1 });
      throw error;
    }
    recordAudit(
      'launch_execution',
      'execution',
      executionId,
      { status: 'cascade_attempt', cascade: outcome },
      {
        projectId: config.project.id,
        actorType: 'system',
        actorId: 'worker',
        taskKey: args.task,
        executionId,
        policyDecision: decision,
      },
    );
  };
  const cancel = () => {
    interrupted = true;
    verifierAbort.abort();
    try {
      handle?.cancel();
    } catch {
      log('Executor cancellation failed; verify processes before recovering the task lock.');
    }
  };
  process.on('SIGINT', cancel);
  process.on('SIGTERM', cancel);
  // Re-checked inside machine admission, which availability changes also hold (SA-088).
  const authorityBlock = () => executorAuthorityBlock(config.project.id, config.operator);
  const probe = options.probe ?? runProbe;
  // SA-090: the server's probe cache lives in another process; probe what may launch.
  const executors: ('claude' | 'codex')[] =
    options.evaluation && !options.evaluation.cascadeTask
      ? [options.evaluation.executor]
      : tierPolicy || modelPolicy
        ? (['claude', 'codex'] as const).filter((id) =>
            config.operator.allowedExecutors.includes(id),
          )
        : config.operator.allowedExecutors.includes(args.executor ?? 'claude')
          ? [args.executor ?? 'claude']
          : [];
  let scope = modelPolicy
    ? `capability:${spec.modelPolicy.capabilityClass}`
    : `executor:${args.executor ?? 'claude'}`;
  let invalidated: string | undefined;
  /** Never launched: release the slot; retry reselects and reuses the clean task worktree. */
  const invalidatedResult = (reason: string) => {
    log(`Selection invalidated before spawn: ${reason}`);
    audit('selection_invalidated');
    process.exitCode = 3;
    return {
      branch: '',
      commit: null,
      stat: '',
      quotaDecision: {
        status: 'wait',
        resetsAt: null,
        reason,
        cause: 'selection',
      } as QuotaDecision,
    };
  };
  try {
    const normalInputs: TierInputs =
      options.evaluation && !options.evaluation.cascadeTask
        ? { evaluation: { tier: options.evaluation.tier, executor: options.evaluation.executor } }
        : options.evaluation
          ? {}
          : tierPolicy
            ? taskModelInputs(config, workStore?.getTask(args.task), args.task)
            : {};
    const developerRole = role;
    const developerSpec = spec;
    const binding = options.evaluation?.agentless ?? config.operator.agentless?.tasks[args.task];
    const eligible = agentlessEligible(
      config.operator.agentless?.enabled,
      options.evaluation?.agentless ? 'bugfix' : workStore?.getTask(args.task)?.type,
      options.evaluation?.agentless ? 'S' : normalInputs.size,
    );
    let agentless =
      eligible &&
      binding &&
      !options.developer &&
      !options.reviewer &&
      !options.architect &&
      !options.requirements
        ? new AgentlessSession(binding, brief)
        : undefined;
    if (options.evaluation?.agentless && !agentless)
      throw new CliUsageError('Agentless eval requires Operator opt-in');
    if (agentless && !tierPolicy?.tiers.economy)
      throw new CliUsageError('Agentless requires Operator economy tier');
    cascade = tierPolicy?.cascade;
    if (
      !options.requirements &&
      !options.architect &&
      !options.reviewer &&
      cascade?.enabled &&
      tierPolicy &&
      tierRule &&
      (!options.evaluation || options.evaluation.cascadeTask) &&
      MODEL_TIERS.indexOf(initialModelTier(spec, tierRule, tierPolicy, normalInputs).tier) >=
        MODEL_TIERS.indexOf(cascade.startTier)
    ) {
      const key = options.evaluation?.cascadeTask ?? args.task;
      usingDefaultVerifier = !Object.hasOwn(cascade.verifiers, key) && !!cascade.defaultVerifier;
      verifier = Object.hasOwn(cascade.verifiers, key)
        ? cascade.verifiers[key]
        : cascade.defaultVerifier;
      if (verifier && options.evaluation)
        verifier = {
          ...verifier,
          allowedPaths: (verifier.allowedPaths ?? options.evaluation.allowedPaths).filter((file) =>
            options.evaluation!.allowedPaths.includes(file),
          ),
        };
      if (verifier) levels = cascadeLevels(tierPolicy, config.operator);
    }
    if (options.developer && !verifier) {
      verifier = developerVerifier(config, args.task);
      usingDefaultVerifier = !verifier.allowedPaths;
      // Mandatory final checks without enabling model escalation.
      levels = [];
    }
    if (options.evaluation?.cascadeTask && !verifier)
      throw new CliUsageError(
        'Cascade eval requires an enabled, eligible Operator verifier binding',
      );
    if (options.developer?.task.type === 'doc') {
      // Documentation bypasses execution/type verifiers, including Operator overrides.
      verifier = { ...verifier, commands: [] };
      usingDefaultVerifier = !verifier.allowedPaths;
      levels = [];
    }
    let quotaFallbackFrom: string | undefined;
    let transientRetries = 0;
    const quotaExecutors = new Set<string>();
    for (;;) {
      role = agentless ? 'agentless' : developerRole;
      spec = agentless ? agentlessSpec(developerSpec) : developerSpec;
      const probed = executors.filter((id) => executorSupportsRole(id, role));
      compiled = compileAgent(spec, role, taskData);
      if (workStore) {
        const reason = admissionBudgetReason(
          config.operator.budgets,
          workStore.listUsage(),
          args.task,
          undefined,
          workStore.listExecutions().filter((execution) => execution.task_key === args.task).length,
        );
        if (reason) {
          if (reviewCycle?.secondPass)
            return await finishReview(reviewCycle.fallback(`operator budget ${reason}`));
          throw new UsageBudgetExceeded(reason);
        }
      }
      const inputs: TierInputs = agentless
        ? { cascadeTier: 'economy' }
        : verifier && levels.length
          ? { cascadeTier: levels[tierIndex] }
          : normalInputs;
      tierSelection = undefined;
      admissionTier =
        tierPolicy && tierRule
          ? initialModelTier(spec, tierRule, tierPolicy, inputs).requested
          : null;
      let selectedExecutor = args.executor ?? selection?.choice?.executor ?? 'claude';
      let availability: SelectionSnapshot['availability'];
      // Both locks are held during the fresh gate decision and exclusive slot creation.
      // The admission lock spans projects/tasks; the slot spans the entire Execution.
      const tierAdmission =
        tierPolicy && tierRule
          ? await (async () => {
              availability = await observeExecutors(probed, config.operator, probe);
              if (options.reviewer) {
                const snapshot = { ...readSelectionSnapshot(config.operator), availability };
                tierPolicy = {
                  ...tierPolicy!,
                  tiers: Object.fromEntries(
                    Object.entries(tierPolicy!.tiers).map(([tier, value]) => [
                      tier,
                      {
                        ...value!,
                        candidates: preferCrossExecutor(
                          value!.candidates,
                          options.reviewer!.developerExecutor,
                          snapshot,
                          tier as ModelTier,
                        ),
                      },
                    ]),
                  ),
                };
              }
              validateModelTierSupport(
                tierPolicy!,
                config.operator.binaryPaths?.claude,
                spec,
                tierRule,
                inputs,
                probed.filter((id) => !launchBlock(availability?.[id], nowSeconds())),
                config.operator.executorLevels,
                config.operator.executors?.claude?.configDir,
              );
              return admitModelTier(
                spec,
                tierRule,
                tierPolicy!,
                inputs,
                { ...config.operator, allowedExecutors: probed },
                executionId,
                authorityBlock,
                availability,
              );
            })()
          : undefined;
      if (!tierPolicy) availability = await observeExecutors(probed, config.operator, probe);
      let legacyBlock: SelectionBlock | undefined;
      if (tierAdmission) {
        tierSelection = tierAdmission.selection;
        scope = `tier:${tierSelection.requestedTier ?? 'none'}`;
        selectedExecutor = tierSelection.choice?.executor ?? 'claude';
        log(
          JSON.stringify({
            ...tierSelection,
            coverage: tierAdmission.snapshot.coverage,
            active: tierAdmission.snapshot.active,
            maxExecutions: tierAdmission.snapshot.machinePolicy?.maxExecutions ?? null,
            activeTotal:
              (tierAdmission.snapshot.active.claude ?? 0) +
              (tierAdmission.snapshot.active.codex ?? 0),
          }),
        );
      }
      const admission = tierPolicy
        ? tierAdmission
          ? { gate: tierAdmission.selection.gate, slot: tierAdmission.slot }
          : undefined
        : withMachineAdmission(executionId, (owners) => {
            const blocked = authorityBlock();
            if (blocked)
              return {
                gate: {
                  status: 'wait',
                  resetsAt: null,
                  reason: blocked,
                  cause: 'configuration',
                } as QuotaDecision,
                slot: undefined,
              };
            const snapshot = readSelectionSnapshot(config.operator);
            snapshot.availability = availability;
            snapshot.allowedExecutors = probed;
            if (modelPolicy) {
              if (options.reviewer)
                modelPolicy = Object.fromEntries(
                  Object.entries(modelPolicy).map(([capability, choices]) => [
                    capability,
                    preferCrossExecutor(choices, options.reviewer!.developerExecutor, snapshot),
                  ]),
                );
              selection = selectExecutor(spec, modelPolicy, snapshot);
              // The fresh decision, not the pre-admission preview, owns the slot.
              if (selection.choice) selectedExecutor = selection.choice.executor;
              legacyBlock = selection.block;
            }
            // Legacy manual runs retain conservative defaults for pre-quota configs.
            if (!modelPolicy) {
              legacyMachinePolicy(snapshot, selectedExecutor);
              const excluded = excludeCandidate(selectedExecutor, snapshot, undefined, role);
              if (excluded) {
                legacyBlock = selectionBlock(1, false, [
                  { executor: selectedExecutor, code: excluded },
                ]);
                return {
                  gate: {
                    status: 'wait',
                    resetsAt: null,
                    reason: `${selectedExecutor}: ${excluded}`,
                    cause: 'disabled',
                  } as QuotaDecision,
                  slot: undefined,
                };
              }
            }
            log(
              JSON.stringify({
                executor: selectedExecutor,
                active: snapshot.active[selectedExecutor],
                coverage: snapshot.coverage,
                maxExecutions: snapshot.machinePolicy?.maxExecutions ?? null,
                activeTotal: (snapshot.active.claude ?? 0) + (snapshot.active.codex ?? 0),
              }),
            );
            if (selection && !selection.choice) return { gate: selection.gate, slot: undefined };
            const gate =
              selection?.gate ??
              unprovenWait(selectedExecutor, snapshot) ??
              quotaGate(
                selectedExecutor,
                snapshot.machinePolicy,
                snapshot.capacities[selectedExecutor],
                snapshot.active[selectedExecutor] ?? NaN,
                snapshot.nowS,
                (snapshot.active.claude ?? 0) + (snapshot.active.codex ?? 0),
              );
            if (gate.status === 'wait') return { gate, slot: undefined };
            const reserved = acquireExecutorSlot(
              selectedExecutor,
              gate.concurrencyLimit,
              owners[selectedExecutor],
              snapshot.machinePolicy?.maxExecutions,
            );
            return {
              gate: reserved
                ? gate
                : ({
                    status: 'wait',
                    resetsAt: null,
                    reason: `${selectedExecutor}: no free runtime executor slot; inspect ${executorSlotsDirectory(selectedExecutor)}`,
                  } as QuotaDecision),
              slot: reserved,
            };
          });
      const admissionGate =
        admission?.gate ??
        ({
          status: 'wait',
          resetsAt: null,
          reason: `${selectedExecutor}: runtime admission is busy; inspect ${executorSlotsDirectory(selectedExecutor)}`,
        } as QuotaDecision);
      slot = admission?.slot;
      if (selection) log(selection.reason);
      const block = tierAdmission ? tierAdmission.selection.block : legacyBlock;
      if (reviewCycle?.secondPass && (block || admissionGate.status === 'wait' || !slot))
        return await finishReview(reviewCycle.fallback(`admission: ${admissionGate.reason}`));
      if (block && !slot) return await escalate(block, admissionGate, scope, workStore);
      if (admissionGate.status === 'wait' || !slot) {
        log(admissionGate.reason);
        const cause = blockedCause(admissionGate);
        audit('quota_wait', { blockedCause: cause });
        process.exitCode = 3;
        return {
          branch: '',
          commit: null,
          stat: '',
          quotaDecision: admissionGate,
          blockedCause: cause,
        };
      }
      if (reviewCycle?.secondPass) {
        const first = workStore!.getExecution(reviewCycle.passes[0].executionId)!;
        const model = tierSelection?.choice?.model ?? selection?.choice?.model;
        if (
          selectedExecutor !== 'claude' ||
          selectedExecutor !== first.executor ||
          !model ||
          model !== first.model_id
        )
          return await finishReview(
            reviewCycle.fallback(
              'cost estimate cannot be reused for a different or unbound executor/model',
            ),
          );
      }
      // Admitted: any availability block for this scope no longer holds (SA-090).
      try {
        const { openWorkStore } = await import('./workstore/SqliteWorkStore.js');
        const store = options.evaluation
          ? undefined
          : (workStore ??
            (fs.existsSync(path.join(common, 'softwareagents/work.sqlite3'))
              ? await openWorkStore({ repositoryPath: cwd, projectId: config.project.id })
              : undefined));
        try {
          const closed = store ? await closeAvailabilityDecisions(store, scope, executionId) : [];
          if (closed.length) log(`Availability restored for ${scope}: closed ${closed.join(', ')}`);
        } finally {
          if (store !== workStore) store?.close();
        }
      } catch (error) {
        log(`Availability decisions for ${scope} not closed: ${(error as Error).message}`);
      }
      const reviewSelection = options.reviewer
        ? {
            developer: options.reviewer.developerExecutor,
            outcome:
              selectedExecutor !== options.reviewer.developerExecutor
                ? 'cross_executor'
                : 'same_executor_no_available_alternative',
          }
        : undefined;
      if (
        correctionPending &&
        guardCorrection &&
        (selectedExecutor !== guardCorrection.executor ||
          JSON.stringify(tierSelection?.choice ?? selection?.choice ?? null) !==
            guardCorrection.selection)
      )
        throw new DeveloperGuardError(
          'Guard correction requires the same executor/model; retry admission later',
        );
      if (reviewSelection)
        audit('review_executor_selected', {
          executor: selectedExecutor,
          detail: JSON.stringify(reviewSelection),
        });
      const selectionReason = `${options.reviewer ? `${role}: excluded codex: code_execution_not_mediated; ` : ''}${reviewSelection ? `${options.qa ? 'QA' : 'Reviewer'} ${reviewSelection.outcome}; developer=${reviewSelection.developer}; ` : ''}${tierSelection?.reason ?? selection?.reason ?? `Explicit worker: ${selectedExecutor}`}`;
      const selectionTrace = quotaFallbackFrom
        ? `quota fallback from ${quotaFallbackFrom}; ${selectionReason}`
        : selectionReason;
      const tracedSelectionReason = reviewCycle?.secondPass
        ? `${REVIEW_QUALITY_PASS_MARKER}; ${selectionTrace}`
        : selectionTrace;
      if (quotaFallbackFrom) audit('quota_fallback_selected', { detail: tracedSelectionReason });
      if (tierSelection && reviewSelection) tierSelection.reason = tracedSelectionReason;
      if (selection && reviewSelection) selection.reason = selectionReason;
      telemetry = new ExecutionTelemetry(
        new TelemetrySink(common, config.project.id, config.operator.telemetry),
        {
          executionId,
          taskKey: args.task,
          executor: selectedExecutor,
          agent: spec.metadata.id,
          role,
          prefixHash:
            selectedExecutor === 'codex' ? compiled.codex.prefixHash : compiled.prefixHash,
          ...(reviewSelection ? { review: reviewSelection } : {}),
          model: tierSelection?.choice?.model ?? selection?.choice?.model,
          tier: tierSelection?.tier ?? undefined,
          effort: tierSelection?.choice?.effort,
          ...(verifier ? { cascade: { attempt: attempt + 1, escalatedFrom } } : {}),
        },
        attempt ? Date.now() : telemetryStart,
      );
      await lifecycle?.claim(undefined, options.reviewer ? (options.qa ? 'qa' : 'review') : false);
      if (workStore) {
        if (!workStore.getTask(args.task))
          workStore.createTask({ key: args.task, type: 'unknown', status: 'DRAFT' });
        await workStore.createExecution({
          key: executionId,
          task_key: args.task,
          agent_template_version: spec.metadata.version,
          executor: selectedExecutor,
          agent_role: role,
          model_id: tierSelection?.choice?.model ?? selection?.choice?.model ?? '',
          model_tier: tierSelection?.tier,
          model_effort: tierSelection?.choice?.effort ?? null,
          selection_reason: tracedSelectionReason,
          session_id: null,
          // Supervisor registration is fenced before ACK, after preparation.
          pid: null,
          started_at: new Date().toISOString(),
          system_prompt_hash:
            selectedExecutor === 'codex'
              ? createHash('sha256').update(compiled.codex.instructions).digest('hex')
              : compiled.systemPromptHash,
          project_brain_sha: git(cwd, ['rev-parse', 'HEAD']),
          task_version: workStore.getTask(args.task)!.version,
          tool_policy_version: TOOL_POLICY_VERSION,
        });
        quotaBefore = readSelectionSnapshot(config.operator).capacities;
        stopBudgetWatch = watchExecutionBudget(config.operator.budgets, cancel, () => {
          budgetExceeded = true;
        });
      }
      audit('quota_admitted');
      if (tierSelection)
        new AuditLog().append({
          projectId: config.project.id,
          actorType: 'human',
          actorId: 'operator',
          action: 'launch_execution',
          resourceType: 'execution',
          resourceId: executionId,
          policyDecision: decision,
          riskLevel: 'medium',
          taskKey: args.task,
          executionId,
          input: args,
          outcome: {
            status: 'model_selected',
            tier: tierSelection.tier,
            executor: tierSelection.choice!.executor,
            model: tierSelection.choice!.model,
            effort: tierSelection.choice!.effort ?? null,
            reason: tierSelection.reason,
          },
        });
      tree ??= options.reviewer
        ? { path: options.reviewer.worktree, branch: options.reviewer.reviewRef.branch }
        : options.evaluation
          ? { path: options.evaluation.worktreePath, branch: '' }
          : await new WorktreeManager({
              repositoryPath: cwd,
              defaultBranch: options.developer
                ? featureBaseBranch(workStore!, config, options.developer.key)
                : config.project.repo.defaultBranch,
              manualPreparation: true,
              trustedBase: !!options.developer,
            }).create(
              options.architect?.key ?? args.task,
              options.developer ? 'developer' : 'worker',
            );
      if (options.developer) assertDirectRef(cwd, `refs/heads/${tree.branch}`);
      base ??= options.developer
        ? taskBranchBase(
            cwd,
            tree.branch,
            featureBaseBranch(workStore!, config, options.developer!.key),
          )
        : git(tree.path, ['rev-parse', 'HEAD']);
      if (developerRetry && !retryPrepared && workStore!.getTask(args.task)!.worktree_ref) {
        lifecycle!.assertOwned();
        resetDeveloperWorktree(
          workStore!,
          workStore!.getTask(args.task)!,
          config,
          tree.path,
          tree.branch,
          base,
        );
        audit('developer_retry_reset');
      }
      retryPrepared = true;
      if (options.architect)
        prepareArchitectureWorktree(workStore!, config, options.architect.key, tree.path);
      if (!correctionPending && git(tree.path, ['status', '--porcelain', '--untracked-files=all']))
        throw new Error('Existing task worktree is dirty; review it before retrying');
      startingHead ??= git(tree.path, ['rev-parse', 'HEAD']);
      if (
        options.reviewer &&
        JSON.stringify(
          reviewerRequest(
            workStore!,
            config,
            options.reviewer.key,
            args.task,
            lifecycle!.owner,
            options.qa ? 'qa' : 'review',
          ),
        ) !== JSON.stringify(options.reviewer)
      )
        throw new Error(`${options.qa ? 'QA' : 'Reviewer'} context changed before launch`);
      if (options.developer) {
        assertTaskDependencies(workStore!, cwd, args.task, git(tree.path, ['rev-parse', 'HEAD']));
        const current = developerRequest(
          workStore!,
          config,
          options.developer.key,
          args.task,
          lifecycle!.owner,
        );
        if (JSON.stringify(current) !== JSON.stringify(options.developer))
          throw new Error('Developer context changed before launch');
        validateDeveloperZones(options.developer.task, config, tree.path);
      }
      if (options.requirements?.revision && base !== options.requirements.revision.gitSha)
        throw new Error('Feature SHA changed before Requirements revision');
      if (options.architect) {
        const input = options.architect;
        designContext = architectureContext(workStore!, config, input, tree.path, base);
        taskData.brainContents = Object.fromEntries(
          Object.entries(designContext).filter(
            (entry): entry is [string, string] => entry[1] !== null,
          ),
        );
        if (requirementsAttempt === 0) taskData.task.brief = architectBrief(input, designContext);
        compiled = compileAgent(spec, role, taskData);
      }
      if (options.requirements || options.architect || options.reviewer)
        requirementsBefore ??= requirementsSnapshot(tree.path);
      if (options.qa && !qaEvidence) {
        try {
          qaEvidence = await qaCommands(
            options.reviewer!,
            resolveInside(common, 'softwareagents/runtime/verifiers'),
            verifierAbort.signal,
            undefined,
            (command) =>
              audit('qa_baseline', {
                detail: JSON.stringify({ base: options.reviewer!.reviewRef.base, ...command }),
              }),
            (qaSession ??= new QaCommandSession(
              resolveInside(common, 'softwareagents/runtime/verifiers'),
            )),
          );
          guardRequirementsWrites(tree.path, requirementsBefore!);
          taskData.task.brief = qaBrief(options.reviewer!, qaEvidence);
          compiled = compileAgent(spec, role, taskData);
        } catch (error) {
          if (!(error instanceof QaTestSelectionError)) throw error;
          // Registration already happened; no process has been launched, so closure is certain.
          await workStore!.closeExecution(executionId, lifecycle!.owner);
          const report = qaSelectionReport(options.reviewer!, error);
          const capped =
            reviewReworkRounds(workStore!.getTask(args.task)!) >= REVIEW_MAX_REWORK_ROUNDS;
          const artifact = resolveInside(
            common,
            'softwareagents/brain/test-reports/' + args.task + '/' + executionId + '.json',
          );
          const record = {
            execution_id: executionId,
            review_ref: options.reviewer!.reviewRef,
            report,
            artifact_path: artifact,
          };
          await lifecycle!.completeReview(() =>
            workStore!.completeQa(
              args.task,
              lifecycle!.owner,
              record,
              () => {
                guardRequirementsWrites(tree.path, requirementsBefore!);
                if (
                  JSON.stringify(
                    reviewerRequest(
                      workStore!,
                      config,
                      options.reviewer!.key,
                      args.task,
                      lifecycle!.owner,
                      'qa',
                    ),
                  ) !== JSON.stringify(options.reviewer)
                )
                  throw new Error('QA SHA/context changed before runtime report persistence');
                audit('test_report_pending', { detail: JSON.stringify(record) });
                fs.mkdirSync(path.dirname(artifact), { recursive: true });
                fs.writeFileSync(artifact, JSON.stringify(record, null, 2) + '\n', { flag: 'wx' });
              },
              capped
                ? { ...reviewerDecision(args.task, 'rework_limit'), requestedBy: 'qa' }
                : undefined,
            ),
          );
          audit('test_report_persisted', { detail: JSON.stringify(record) });
          telemetryStatus = capped ? 'require_human' : 'ok';
          if (capped) process.exitCode = 3;
          log(args.task + ': fail -> ' + workStore!.getTask(args.task)!.status);
          return { branch: tree.branch, commit: null, stat: '' };
        }
      }
      if (lifecycle)
        await workStore!.setTaskWorktree(args.task, lifecycle.owner, tree.branch, tree.path);
      audit('worktree_prepared');
      if (agentless) {
        validateAgentlessBinding(agentless.binding, tree.path, config.operator.protectedPaths);
        taskData.task.brief = agentless.prompt(tree.path);
        compiled = compileAgent(spec, role, taskData);
      }
      audit('agent_compiled', {
        detail: JSON.stringify({ role, toolPolicyVersion: TOOL_POLICY_VERSION }),
      });
      if (interrupted) {
        if (budgetExceeded) throw new UsageBudgetExceeded('execution_time');
        throw new Error('Worker interrupted');
      }
      /**
       * SA-090: preparation is lazy and slow, so the selection is revalidated after
       * it, immediately before the executor starts, under machine admission like
       * SA-088: authority, a fresh probe and quota. That check is the frontier: a
       * change before it invalidates the run (no process, slot released); a change
       * after it drains. Not inside registerProcess: a refused registration ends the
       * Execution as failed (the supervisor is killed before ACK), which would turn a
       * policy change into a failure instead of a clean invalidation.
       */
      const spawnObservation = (await observeExecutors([selectedExecutor], config.operator, probe))[
        selectedExecutor
      ];
      const machinePolicyFor = (snapshot: SelectionSnapshot) =>
        tierPolicy || modelPolicy
          ? snapshot.machinePolicy
          : legacyMachinePolicy(snapshot, selectedExecutor);
      const revalidate = (): string | undefined => {
        if (budgetExceeded) throw new UsageBudgetExceeded('execution_time');
        if (workStore) {
          // The current Execution is already registered; only earlier attempts count.
          const reason = admissionBudgetReason(
            config.operator.budgets,
            workStore.listUsage(),
            args.task,
            undefined,
            workStore
              .listExecutions()
              .filter(
                (execution) => execution.task_key === args.task && execution.key !== executionId,
              ).length,
          );
          if (reason) {
            if (reviewCycle?.secondPass) return `operator budget ${reason}`;
            throw new UsageBudgetExceeded(reason);
          }
        }
        const blocked = authorityBlock();
        if (blocked) return blocked;
        const verdict = launchBlock(spawnObservation, nowSeconds());
        if (verdict) return `${selectedExecutor}: ${verdict.code}`;
        const snapshot = readSelectionSnapshot(config.operator);
        // This run already holds its slot: discount it; concurrency was decided then.
        const gate = quotaGate(
          selectedExecutor,
          machinePolicyFor(snapshot),
          snapshot.capacities[selectedExecutor],
          (snapshot.active[selectedExecutor] ?? NaN) - 1,
          snapshot.nowS,
          (snapshot.active.claude ?? 0) + (snapshot.active.codex ?? 0) - 1,
        );
        return gate.status === 'wait' && gate.cause !== 'concurrency' ? gate.reason : undefined;
      };
      const executor = new ExecutionRegistry(tree.path).executor(
        selectedExecutor === 'codex'
          ? new CodexCliExecutor({
              operator: config.operator,
              binaryArgs: options.binaryArgs,
              runtimeDirectory: resolveInside(common, 'softwareagents/runtime'),
            })
          : new ClaudeCliExecutor({
              configDir: config.operator.executors?.claude?.configDir,
              binary: config.operator.binaryPaths?.claude ?? 'claude',
              binaryArgs: options.binaryArgs,
              runtimeDirectory: resolveInside(common, 'softwareagents/runtime'),
            }),
        { metricsOnly: !!options.evaluation, workStore },
      );
      if (interrupted) {
        if (budgetExceeded) throw new UsageBudgetExceeded('execution_time');
        throw new Error('Worker interrupted');
      }
      {
        let verdict: string | null | undefined;
        try {
          verdict = withMachineAdmission(`${executionId}-spawn`, () => revalidate() ?? null);
        } catch (error) {
          if (error instanceof UsageBudgetExceeded) throw error;
          verdict = `spawn revalidation failed: ${(error as Error).message}`;
        }
        if (verdict !== null)
          invalidated =
            verdict ??
            `${selectedExecutor}: runtime admission is busy at spawn; inspect ${executorSlotsDirectory(selectedExecutor)}`;
      }
      if (invalidated) {
        if (reviewCycle?.secondPass) {
          await workStore!.closeExecution(executionId, lifecycle!.owner);
          return await finishReview(reviewCycle.fallback(`spawn admission: ${invalidated}`));
        }
        return invalidatedResult(invalidated);
      }
      slot.markLaunching('registered_wrapper');
      telemetry.phase('execution');
      options.evaluation?.settled(undefined, false);
      await lifecycle?.running(cancel);
      if (selectedExecutor === 'claude')
        clearWorkerOAuthLock(config.operator.executors?.claude?.configDir, () =>
          audit('oauth_refresh_lock_cleanup', {
            detail: 'Removing stale worker OAuth lock after verified process absence',
          }),
        );
      if (!workStore)
        stopBudgetWatch = watchExecutionBudget(config.operator.budgets, cancel, () => {
          budgetExceeded = true;
        });
      if (budgetExceeded) throw new UsageBudgetExceeded('execution_time');
      handle = executor.start({
        executionId,
        projectId: config.project.id,
        taskKey: args.task,
        role,
        prompt: compiled.context,
        taskData,
        agentSpec: spec,
        flags: [],
        ...(selection?.choice?.model ? { model: selection.choice.model } : {}),
        ...(tierSelection?.choice
          ? {
              tier: tierSelection.tier!,
              model: tierSelection.choice.model,
              effort: tierSelection.choice.effort,
              selectionReason: tierSelection.reason,
            }
          : {}),
        worktreePath: tree.path,
        timeoutMin: options.evaluation?.timeoutMin ?? 30,
        ...(reviewCycle?.secondPass ? { costBudget: reviewCycle.allowance } : {}),
        registerProcess: async (pid) => {
          lifecycle?.assertOwned();
          slot!.setExecutionProcess(pid);
          if (lifecycle) await workStore!.setExecutionProcess(executionId, lifecycle.owner, pid);
          audit('executor_started');
        },
        ...(lifecycle
          ? {
              persistProcessClose: async () => {
                lifecycle.assertOwned();
                await workStore!.closeExecution(executionId, lifecycle.owner);
              },
            }
          : {}),
      });
      if (handle.sessionId) {
        slot.setSession(handle.sessionId);
        await workStore?.setExecutionSession(executionId, handle.sessionId);
      }
      exitCode = undefined;
      requirementsOutput = '';
      executionDiagnostic = undefined;
      containmentCorrection = undefined;
      oauthRefreshContention = false;
      eventsStarted = true;
      let environmentBlocked = false;
      let transientFailure = false;
      for await (const event of handle.events) {
        if (event.type === 'output' && event.stream === 'stderr')
          transientFailure ||= isTransientDiagnostic(event.text);
        if (event.type === 'guardCorrection') containmentCorrection = event.diagnostic;
        if (
          selectedExecutor === 'claude' &&
          ((event.type === 'output' && event.text.includes(CLAUDE_OAUTH_REFRESH_CONTENTION)) ||
            (event.type === 'finished' &&
              event.resultSummary.includes(CLAUDE_OAUTH_REFRESH_CONTENTION)))
        )
          oauthRefreshContention = true;
        if (event.type === 'telemetry') {
          telemetry.observe(event.observation);
          if (
            event.observation.kind === 'usage' &&
            reviewCycle?.observeCost(telemetry.usageAttributes, config.operator.telemetry?.prices)
          )
            handle.cancel();
        }
        if (
          !options.evaluation &&
          event.type === 'rateLimit' &&
          (!event.capacity || event.message === 'rejected' || event.capacity.status === 'rejected')
        ) {
          const resets =
            event.capacity?.windows.flatMap((window) =>
              (window.usedRatio === null || window.usedRatio >= 1) &&
              window.resetsAt !== null &&
              window.resetsAt > nowSeconds()
                ? [window.resetsAt]
                : [],
            ) ?? [];
          if (
            runtimeQuota?.status === 'wait' &&
            runtimeQuota.resetsAt !== null &&
            runtimeQuota.resetsAt > nowSeconds()
          )
            resets.push(runtimeQuota.resetsAt);
          if (event.retryAfterSec > 0) resets.push(nowSeconds() + event.retryAfterSec);
          runtimeQuota = {
            status: 'wait',
            cause: 'quota',
            reason: 'rejected',
            resetsAt: resets.length ? Math.max(...resets) : nowSeconds() + quotaBackoffSeconds(),
          };
          audit('quota_exhausted', { detail: JSON.stringify(runtimeQuota) });
        }
        if (event.type === 'started') {
          try {
            slot.setSession(event.sessionId);
            await workStore?.setExecutionSession(executionId, event.sessionId);
          } catch (error) {
            slotFailure = error;
            try {
              handle.cancel();
            } catch {
              log('Executor cancellation failed; draining events before releasing locks.');
            }
          }
        }
        if (event.type === 'finished') {
          stopBudgetWatch();
          transientFailure ||= isTransientDiagnostic(event.resultSummary);
          if (
            !options.evaluation &&
            event.exitCode !== 0 &&
            isQuotaDiagnostic(event.resultSummary) &&
            !/containment/i.test(event.resultSummary)
          )
            runtimeQuota ??= {
              status: 'wait',
              cause: 'quota',
              reason: 'rejected',
              resetsAt:
                retryAtFromDiagnostic(event.resultSummary, new Date()) ??
                nowSeconds() + quotaBackoffSeconds(),
            };
          environmentBlocked = isAgentEnvironmentFailure(event.resultSummary);
          exitCode = event.exitCode;
          if (agentless && exitCode === 0) requirementsOutput = event.resultSummary;
          if ((options.requirements || options.architect || options.reviewer) && exitCode === 0)
            requirementsOutput = extractJsonObject(event.resultSummary);
          if (exitCode !== 0)
            executionDiagnostic = failureDiagnostic(event.resultSummary, exitCode);
          executionFinished = true;
        }
      }
      if (lifecycle && executionFinished)
        await workStore!.closeExecution(executionId, lifecycle.owner);
      stopBudgetWatch();
      await persistUsage();
      if (slotFailure) throw slotFailure;
      if (budgetExceeded && executionFinished && reviewCycle?.secondPass)
        return await finishReview(reviewCycle.fallback('operator execution-time budget reached'));
      if (budgetExceeded && executionFinished) throw new UsageBudgetExceeded('execution_time');
      if (
        oauthRefreshContention &&
        exitCode !== 0 &&
        /category=(executor|auth);/.test(executionDiagnostic ?? '')
      )
        executionDiagnostic = failureDiagnostic(CLAUDE_OAUTH_REFRESH_CONTENTION, exitCode);
      if (options.requirements || options.architect || options.reviewer)
        guardRequirementsWrites(tree.path, requirementsBefore!);
      if (
        reviewCycle?.secondPass &&
        !interrupted &&
        executionFinished &&
        (runtimeQuota || exitCode !== 0) &&
        !executionDiagnostic?.includes('category=containment;')
      ) {
        if (runtimeQuota?.status === 'wait') {
          const resetsAt = runtimeQuota.resetsAt;
          withMachineAdmission(`${executionId}-quota`, () =>
            recordExecutorQuota(selectedExecutor, resetsAt!, nowSeconds()),
          );
        }
        return await finishReview(
          reviewCycle.fallback(
            runtimeQuota
              ? 'quota rejected during second pass'
              : 'second pass failed or reached its cost allowance',
          ),
        );
      }
      if (environmentBlocked && !executionDiagnostic?.includes('category=containment;'))
        throw new VerifierInfrastructureError(
          'agent reported an environment blocker; operator retry required',
        );
      if (runtimeQuota && !interrupted && !executionDiagnostic?.includes('category=containment;')) {
        const quota = runtimeQuota as Extract<QuotaDecision, { status: 'wait' }>;
        const persisted = withMachineAdmission(`${executionId}-quota`, () =>
          recordExecutorQuota(selectedExecutor, quota.resetsAt!, nowSeconds()),
        );
        audit('quota_exhausted', { detail: JSON.stringify({ ...quota, ...persisted }) });
        const pristine =
          git(tree.path, ['rev-parse', 'HEAD']) === startingHead &&
          !git(tree.path, ['status', '--porcelain', '--untracked-files=all']);
        quotaExecutors.add(selectedExecutor);
        if (
          persisted &&
          pristine &&
          !interrupted &&
          !executionDiagnostic?.includes('category=containment;') &&
          spec.modelPolicy.fallbackAllowed &&
          !options.evaluation &&
          !inputs.cascadeTier &&
          (tierPolicy || modelPolicy) &&
          quotaExecutors.size < 2 &&
          !args.executor
        ) {
          quotaFallbackFrom = selectedExecutor;
          await lifecycle?.releaseForQuotaRetry(quota);
          await telemetry.finish('error');
          slot.release();
          slot = undefined;
          handle = undefined;
          eventsStarted = false;
          executionFinished = false;
          telemetry = undefined;
          runtimeQuota = undefined;
          executionId = randomUUID();
          continue;
        }
        process.exitCode = 3;
        return { branch: tree.branch, commit: null, stat: '', quotaDecision: runtimeQuota };
      }
      if (
        !interrupted &&
        executionFinished &&
        exitCode !== 0 &&
        !executionDiagnostic?.includes('category=containment;') &&
        transientFailure &&
        transientRetries < EXECUTOR_TRANSIENT_RETRIES &&
        git(tree.path, ['rev-parse', 'HEAD']) === startingHead &&
        !git(tree.path, ['status', '--porcelain', '--untracked-files=all'])
      ) {
        const waitMs = Math.min(
          EXECUTOR_TRANSIENT_MAX_BACKOFF_MS,
          EXECUTOR_TRANSIENT_BACKOFF_MS * 2 ** transientRetries++,
        );
        audit('transient_retry', { detail: JSON.stringify({ waitMs, retry: transientRetries }) });
        await telemetry.finish('error');
        slot.release();
        slot = undefined;
        handle = undefined;
        eventsStarted = false;
        executionFinished = false;
        telemetry = undefined;
        await delay(waitMs, undefined, { signal: verifierAbort.signal });
        executionId = randomUUID();
        continue;
      }
      telemetry.phase('commit_guards');
      if (agentless && !interrupted && executionFinished && exitCode === 0) {
        const scratch = resolveInside(common, 'softwareagents/runtime/verifiers');
        fs.mkdirSync(scratch, { recursive: true });
        const next = await agentless.advance(requirementsOutput, {
          config,
          base: startingHead,
          tree: tree.path,
          scratch,
          key: args.task,
          signal: verifierAbort.signal,
          binding: agentless.binding,
          evaluate: options.evaluation?.validateAgentless,
          audit: (status, reason) => audit(status, { detail: reason }),
        });
        if (next !== 'repair') {
          agentless = undefined;
          role = developerRole;
          spec = developerSpec;
          taskData.task.brief = brief;
        }
        if (next === 'selected') break;
        await telemetry.finish('ok');
        options.evaluation?.settled(telemetry.rootSpan, true);
        slot.release();
        slot = undefined;
        handle = undefined;
        eventsStarted = false;
        executionFinished = false;
        telemetry = undefined;
        executionId = randomUUID();
        continue;
      }
      if (executionFinished && exitCode === 0 && !runtimeQuota && !options.evaluation)
        withMachineAdmission(`${executionId}-quota-success`, () =>
          recordExecutorQuotaSuccess(selectedExecutor, nowSeconds()),
        );
      if (
        !interrupted &&
        executionFinished &&
        exitCode !== 0 &&
        oauthRefreshContention &&
        oauthRefreshRetries < CLAUDE_OAUTH_REFRESH_RETRIES &&
        executionDiagnostic?.includes('category=oauth_refresh_contention;')
      ) {
        // A credential failure must leave a pristine workspace before any relaunch.
        if (
          git(tree.path, ['rev-parse', 'HEAD']) !== startingHead ||
          (tree.branch && git(tree.path, ['symbolic-ref', '--short', 'HEAD']) !== tree.branch) ||
          git(tree.path, ['status', '--porcelain', '--untracked-files=all'])
        )
          throw new Error('OAuth contention left workspace changes; review before retrying');
        oauthRefreshRetries++;
        audit('oauth_refresh_wait', {
          attempt: oauthRefreshRetries,
          detail: JSON.stringify({ waitMs: CLAUDE_OAUTH_REFRESH_WAIT_MS }),
        });
        await telemetry!.finish('error');
        slot.release();
        slot = undefined;
        handle = undefined;
        eventsStarted = false;
        executionFinished = false;
        telemetry = undefined;
        log('Claude OAuth refresh contention; waiting before a fresh admission');
        try {
          await delay(CLAUDE_OAUTH_REFRESH_WAIT_MS, undefined, { signal: verifierAbort.signal });
        } catch {
          throw new WorkerExecutionError(
            `Execution interrupted (${failureDiagnostic('cancelled')})`,
          );
        }
        lifecycle?.assertOwned();
        audit('oauth_refresh_retry', { attempt: oauthRefreshRetries });
        executionId = randomUUID();
        continue;
      }
      if (options.requirements || options.architect || options.reviewer) {
        guardRequirementsWrites(tree.path, requirementsBefore!);
        if (
          git(tree.path, ['rev-parse', 'HEAD']) !== base ||
          git(tree.path, ['symbolic-ref', '--short', 'HEAD']) !== tree.branch
        )
          throw new Error('Requirements containment: Git HEAD changed');
        if (!interrupted && exitCode === 0) {
          try {
            if (options.qa) {
              const requested = qaRequestedCommands(
                requirementsOutput,
                qaEvidence!,
                qaRequestsUsed,
              );
              if (requested) {
                qaRequestsUsed = true;
                qaEvidence!.push(
                  ...(await qaCommands(
                    options.reviewer!,
                    resolveInside(common, 'softwareagents/runtime/verifiers'),
                    verifierAbort.signal,
                    requested,
                    (command) =>
                      audit('qa_baseline', {
                        detail: JSON.stringify({
                          base: options.reviewer!.reviewRef.base,
                          ...command,
                        }),
                      }),
                    qaSession,
                  )),
                );
                guardRequirementsWrites(tree.path, requirementsBefore!);
                taskData.task.brief = qaBrief(options.reviewer!, qaEvidence!, [], true);
                compiled = compileAgent(spec, role, taskData);
                await telemetry.finish('ok');
                slot!.release();
                slot = undefined;
                executionId = randomUUID();
                handle = undefined;
                eventsStarted = false;
                executionFinished = false;
                telemetry = undefined;
                continue;
              }
              const report = validateTestReport(requirementsOutput, options.reviewer!, qaEvidence!);
              const capped =
                report.verdict === 'fail' &&
                reviewReworkRounds(workStore!.getTask(args.task)!) >= REVIEW_MAX_REWORK_ROUNDS;
              const artifact = resolveInside(
                common,
                'softwareagents/brain/test-reports/' + args.task + '/' + executionId + '.json',
              );
              const record = {
                execution_id: executionId,
                review_ref: options.reviewer!.reviewRef,
                report,
                artifact_path: artifact,
              };
              await lifecycle!.completeReview(() =>
                workStore!.completeQa(
                  args.task,
                  lifecycle!.owner,
                  record,
                  () => {
                    guardRequirementsWrites(tree.path, requirementsBefore!);
                    if (
                      JSON.stringify(
                        reviewerRequest(
                          workStore!,
                          config,
                          options.reviewer!.key,
                          args.task,
                          lifecycle!.owner,
                          'qa',
                        ),
                      ) !== JSON.stringify(options.reviewer)
                    )
                      throw new Error('QA SHA/context changed before report persistence');
                    audit('test_report_pending', { detail: JSON.stringify(record) });
                    fs.mkdirSync(path.dirname(artifact), { recursive: true });
                    fs.writeFileSync(artifact, JSON.stringify(record, null, 2) + '\n', {
                      flag: 'wx',
                    });
                  },
                  capped
                    ? { ...reviewerDecision(args.task, 'rework_limit'), requestedBy: 'qa' }
                    : undefined,
                ),
              );
              audit('test_report_persisted', { detail: JSON.stringify(record) });
              proposeLearnings(
                config.repoRoot,
                { ...taskData.learningScope, role: options.reviewer!.task.agentRole },
                args.task,
                executionId,
                report,
                workStore!.listFindingDecisions(),
                taskData,
              );
              telemetryStatus = capped ? 'require_human' : 'ok';
              if (capped) process.exitCode = 3;
              log(
                args.task + ': ' + report.verdict + ' -> ' + workStore!.getTask(args.task)!.status,
              );
              return { branch: tree.branch, commit: null, stat: '' };
            } else if (options.reviewer) {
              const validated = validateReview(requirementsOutput, options.reviewer);
              reviewCycle!.accept(validated, requirementsOutput, executionId, selectedExecutor);
              audit('review_pass_validated', {
                detail: JSON.stringify(reviewCycle!.passes.at(-1)),
              });
              if (reviewCycle!.secondPass) {
                const allowance = reviewPassAllowance(
                  workStore!.listUsage(),
                  executionId,
                  config.operator.budgets,
                  workStore!
                    .listExecutions()
                    .filter((execution) => execution.task_key === args.task).length,
                  workStore!
                    .listExecutions()
                    .filter(
                      (execution) =>
                        execution.task_key === args.task &&
                        execution.selection_reason?.startsWith(REVIEW_QUALITY_PASS_MARKER),
                    )
                    .map((execution) => execution.key),
                );
                if ('reason' in allowance)
                  return await finishReview(reviewCycle!.fallback(allowance.reason));
                reviewCycle!.allowance = allowance;
                taskData.task.brief = reviewerBrief(options.reviewer, [], reviewCycle!.pass);
                compiled = compileAgent(spec, role, taskData);
                requirementsAttempt = 0;
                await telemetry.finish('ok');
                slot!.release();
                slot = undefined;
                executionId = randomUUID();
                handle = undefined;
                eventsStarted = false;
                executionFinished = false;
                telemetry = undefined;
                continue;
              }
              return await finishReview(reviewCycle!.report());
            } else if (options.architect) {
              designProposal = validateArchitect(requirementsOutput, options.architect.spec, {
                cwd: tree.path,
                protectedPaths: config.operator.protectedPaths,
                brain: config.project.brain.path,
              });
              if (!workStore) throw new Error('Architect requires a persistent WorkStore');
              designFiles = await architectArtifacts(
                tree.path,
                config.project.brain.path,
                options.architect.key,
                designProposal,
                workStore,
              );
            } else featureSpec = validateRequirements(requirementsOutput, args.task);
            if (
              options.requirements?.revision &&
              featureSpec!.version !==
                nextRequirementsVersion(options.requirements.revision.spec.version)
            )
              throw new SchemaValidationError([
                '/version: must match the next Requirements version',
              ]);
          } catch (error) {
            if (!(error instanceof SchemaValidationError)) throw error;
            audit(
              options.qa
                ? 'qa_validation_failed'
                : options.reviewer
                  ? 'review_validation_failed'
                  : options.architect
                    ? 'design_validation_failed'
                    : 'featurespec_validation_failed',
              {
                attempt: requirementsAttempt + 1,
                // The open decision keeps its first text; the latest errors live here.
                errors: error.errors
                  .slice(0, VALIDATION_AUDIT_MAX_ERRORS)
                  .map((e) => e.slice(0, VALIDATION_AUDIT_MAX_ERROR_CHARS)),
              },
            );
            if (reviewCycle?.secondPass)
              return await finishReview(
                reviewCycle.fallback(
                  'second pass returned an invalid report; retry would exceed the reserved cost',
                ),
              );
            if (requirementsAttempt++ === 0) {
              taskData.task.brief = options.qa
                ? qaBrief(options.reviewer!, qaEvidence!, error.errors, qaRequestsUsed)
                : options.reviewer
                  ? reviewerBrief(options.reviewer, error.errors, reviewCycle?.pass)
                  : options.architect
                    ? architectBrief(options.architect, designContext, error.errors)
                    : requirementsBrief(options.requirements!, error.errors);
              compiled = compileAgent(spec, role, taskData);
              await telemetry!.finish('error');
              slot!.release();
              slot = undefined;
              executionId = randomUUID();
              handle = undefined;
              eventsStarted = false;
              executionFinished = false;
              telemetry = undefined;
              continue;
            }
            if (options.reviewer) {
              // Preserve the reviewed SHA and release the lease before opening the existing human gate.
              await lifecycle!.finish(
                options.qa ? 'QA' : 'REVIEW',
                `${options.qa ? QA_FAILURE_PREFIX : REVIEW_FAILURE_PREFIX}category=invalid_report; exit_code=0`,
              );
              telemetryStatus = 'error';
              process.exitCode = 3;
              return { branch: tree.branch, commit: null, stat: '' };
            }
            if (options.architect)
              return { branch: tree.branch, commit: null, stat: '', designErrors: error.errors };
            throw new WorkerExecutionError(
              'FeatureSpec validation failed after two attempts; schema or Requirements contract invalid',
            );
          }
          lifecycle?.assertOwned();
          const draftFeature = options.architect?.key ?? options.requirements?.key;
          if (
            draftFeature &&
            workStore?.getFeatureRun(draftFeature) &&
            !options.requirements?.revision &&
            !options.architect?.revision
          ) {
            const paths = architectPaths(config.project.brain.path, draftFeature);
            const files =
              designFiles ?? new Map([[featureDoc!, serializeRequirements(featureSpec!)]]);
            for (const relative of files.keys())
              if (fs.existsSync(taskPath(tree.path, relative)))
                throw new Error('Runtime artifact already exists without registration');
            await workStore.prepareWorkerPublication(
              {
                feature: draftFeature,
                task: args.task,
                execution: executionId,
                branch: tree.branch,
                worktree: tree.path,
                before: startingHead!,
                sha: startingHead!,
                base,
                tree: git(tree.path, ['rev-parse', `${startingHead}^{tree}`]),
                ...(featureSpec ? { spec: featureSpec } : {}),
                ...(options.architect
                  ? {
                      design: {
                        record: {
                          feature_key: draftFeature,
                          doc_path: paths.doc,
                          dag_path: paths.dag,
                          git_sha: startingHead!,
                          feature_sha: options.architect.gitSha,
                        },
                        dag: designProposal!.dag,
                      },
                    }
                  : {}),
                draft: {
                  files: Object.fromEntries(files),
                  snapshot: [...requirementsBefore!],
                  subject: `feat(${draftFeature}): proponer ${options.architect ? 'diseño técnico' : 'requisitos'}`,
                },
              },
              lifecycle!.owner,
            );
          }
          if (options.architect) writeArchitectArtifacts(tree.path, designFiles!);
          else
            writeRequirements(
              tree.path,
              featureDoc!,
              featureSpec!,
              options.requirements!.revision?.spec,
            );
          guardRequirementsWrites(
            tree.path,
            requirementsBefore!,
            designFiles ? [...designFiles.keys()] : featureDoc!,
          );
        }
      }
      // One free correction on the same tree, before any verifier or cascade accounting.
      // Containment itself still stops Codex; Claude continues after its hook denial.
      let developerTests: string[] | undefined;
      if (options.developer && !interrupted && executionFinished) {
        let rejection:
          ChangeZonesExceededError | MissingTestError | DeveloperGuardError | undefined;
        if (exitCode !== 0 && containmentCorrection)
          rejection = new DeveloperGuardError(containmentCorrection);
        else if (exitCode === 0) {
          try {
            developerTests = guardDeveloperChanges(
              options.developer,
              config,
              tree.path,
              base,
              startingHead,
            );
          } catch (error) {
            if (!(
              error instanceof ChangeZonesExceededError ||
              error instanceof MissingTestError ||
              error instanceof DeveloperGuardError
            ))
              throw error;
            rejection = error;
          }
        }
        if (guardCorrection && correctionPending) {
          audit('guard_correction', {
            detail: JSON.stringify({
              before: guardCorrection.before,
              after: rejection?.diagnostic() ?? (exitCode === 0 ? 'pass' : executionDiagnostic),
              phase: 'after',
            }),
          });
          correctionPending = false;
        }
        if (rejection) {
          // One free correction per task: an attempt that already carries the
          // previous failure was told the cause and pays for a repeat.
          if (guardCorrection || options.developer.previousFailure) throw rejection;
          // Never relaunch over changed Git identity or an unconfirmed process close.
          if (
            git(tree.path, ['rev-parse', 'HEAD']) !== startingHead ||
            git(tree.path, ['symbolic-ref', '--short', 'HEAD']) !== tree.branch
          )
            throw rejection;
          guardCorrection = {
            before: rejection.diagnostic(),
            executor: selectedExecutor,
            selection: JSON.stringify(tierSelection?.choice ?? selection?.choice ?? null),
          };
          correctionPending = true;
          const diagnostic = {
            ...JSON.parse(rejection.diagnostic().slice('Developer failed: '.length)),
            detail: rejection.message,
            action:
              'Correct only the rejected changes on this same tree. Respect allowedScope/changeZones. Move tests to executed test roots, remove temporary directories/nested .git you created, use os.tmpdir() for fixtures, and use apply_patch/Edit for file writes. Never bypass containment or modify protected paths.',
          };
          taskData.task.brief = JSON.stringify({
            ...JSON.parse(taskData.task.brief),
            guardCorrection: diagnostic,
          });
          compiled = compileAgent(spec, role, taskData);
          audit('guard_correction', {
            detail: JSON.stringify({
              before: guardCorrection.before,
              after: 'pending',
              phase: 'before',
            }),
          });
          await telemetry!.finish('error');
          slot!.release();
          slot = undefined;
          executionId = randomUUID();
          handle = undefined;
          eventsStarted = false;
          executionFinished = false;
          telemetry = undefined;
          continue;
        }
      }
      if (verifier) {
        let results: CriterionResult[] = [];
        const failures: VerifierFailure[] = [];
        if (!interrupted && exitCode === 0) {
          const scratch = resolveInside(common, 'softwareagents/runtime/verifiers');
          fs.mkdirSync(scratch, { recursive: true });
          try {
            results = await checkCascadeCriteria(
              options.developer
                ? {
                    ...verifier,
                    commands: [...verifier.commands, ...developerStyleCommands(tree.path, base)],
                  }
                : verifier,
              base,
              tree.path,
              scratch,
              verifierAbort.signal,
              usingDefaultVerifier ? config.operator.protectedPaths : undefined,
              options.developer?.task.type === 'doc' ? undefined : developerTests,
              startingHead,
              {
                failures,
                writableMetadataPaths,
                ...(options.developer
                  ? {
                      autoFix: () => {
                        guardDeveloperChanges(
                          options.developer!,
                          config,
                          tree.path,
                          base,
                          startingHead,
                        );
                      },
                      generated: (file: string, changed: boolean, result: CriterionResult) => {
                        audit('generated_autofix', {
                          detail: JSON.stringify({ file, changed, result }),
                        });
                      },
                    }
                  : {}),
              },
            );
            if (options.developer)
              guardDeveloperChanges(options.developer, config, tree.path, base, startingHead);
          } catch (error) {
            if (error instanceof EvalCriterionTerminationError) {
              verifierClosed = false;
            }
            throw error;
          }
        }
        const passed =
          !interrupted &&
          exitCode === 0 &&
          (results.length > 0 || options.developer?.task.type === 'doc') &&
          results.every(
            (r) =>
              r === 'pass' ||
              (r === 'not_tested' && !!options.developer && isQaAuthorTask(options.developer.task)),
          );
        await recordAttempt(
          results,
          exitCode === 0 ? (passed ? 'pass' : 'fail') : 'executor_error',
          passed
            ? undefined
            : exitCode !== 0
              ? (executionDiagnostic ?? failureDiagnostic('', exitCode))
              : failures.length
                ? verifierFailureReason(failures)
                : 'verifier_failed: no passing criteria',
        );
        if (!passed) {
          // Only deterministic verifier failures permit another admitted attempt.
          const styleOnly = styleOnlyFailures(failures);
          const retryStyle = styleOnly && styleRetries < VERIFIER_STYLE_RETRIES;
          const escalateModel =
            !styleOnly &&
            !failures.some((f) => f.verifier === 'generator') &&
            failures.length > 0 &&
            tierIndex + 1 < levels.length;
          if (!interrupted && exitCode === 0 && (retryStyle || escalateModel)) {
            await telemetry!.finish('error');
            options.evaluation?.settled(telemetry.rootSpan, true);
            slot.release();
            slot = undefined;
            resetCascadeWorktree(
              verifier,
              tree.path,
              base,
              usingDefaultVerifier ? config.operator.protectedPaths : undefined,
              options.developer
                ? guardDeveloperChanges(options.developer, config, tree.path, base, startingHead)
                : undefined,
              startingHead,
              writableMetadataPaths,
            );
            escalatedFrom = escalateModel ? tierSelection!.tier! : undefined;
            if (escalateModel) {
              tierIndex++;
              styleRetries = 0;
            } else styleRetries++;
            taskData.task.verifierFailures = failures;
            compiled = compileAgent(spec, role, taskData);
            attempt++;
            executionId = randomUUID();
            handle = undefined;
            eventsStarted = false;
            executionFinished = false;
            telemetry = undefined;
            attemptRecorded = false;
            continue;
          }
          if (options.evaluation)
            return {
              branch: '',
              commit: null,
              stat: '',
              evaluationSuccess: false,
              evaluationVerifierFailed: !interrupted && exitCode === 0,
            };
          if (exitCode !== 0)
            throw new WorkerExecutionError(
              `${options.developer ? 'Execution failed' : 'Cascade failed'} (${executionDiagnostic ?? failureDiagnostic('', exitCode)})`,
            );
          throw new WorkerExecutionError(
            (options.developer
              ? 'Developer verifier failed; changes retained for review'
              : 'Cascade failed; changes retained for review') +
              (failures.length ? ` (${verifierFailureReason(failures)})` : '') +
              failures
                .filter((failure) => failure.verifier === 'generator')
                .map((failure) => ` ${failure.command.join(' ')}: ${failure.detail}`)
                .join(''),
          );
        }
      }
      break;
    }
    if (options.evaluation) {
      if (interrupted) throw new Error('Evaluation interrupted');
      if (git(tree.path, ['rev-parse', 'HEAD']) !== base)
        throw new Error('Evaluation changed Git HEAD');
      telemetryStatus = exitCode === 0 ? 'ok' : 'error';
      return { branch: '', commit: null, stat: '', evaluationSuccess: telemetryStatus === 'ok' };
    }
    lifecycle?.assertOwned();
    audit('commits_checked');
    if (interrupted || exitCode !== 0)
      throw new WorkerExecutionError(
        `Execution failed or was interrupted; changes retained for review (${executionDiagnostic ?? failureDiagnostic(interrupted ? 'interrupted' : '', exitCode)})`,
      );
    if (
      git(tree.path, ['symbolic-ref', '--short', 'HEAD']) !== tree.branch ||
      git(tree.path, ['rev-parse', 'HEAD']) !== startingHead
    )
      throw new Error('Execution changed Git HEAD; refusing runtime commit');
    if (options.developer)
      guardDeveloperChanges(options.developer, config, tree.path, base, startingHead);
    if (!git(tree.path, ['status', '--porcelain', '--untracked-files=all'])) {
      if (options.developer && workStore!.getTask(args.task)!.review_reports?.length)
        throw new WorkerExecutionError(
          'Developer rework produced no changes; findings remain unresolved',
        );
      audit('protected_paths_checked', { detail: 'No changes' });
      telemetryStatus = 'ok';
      audit('no_changes');
      log(`sin cambios\nRama: ${tree.branch}`);
      return { branch: tree.branch, commit: null, stat: '' };
    }
    git(tree.path, ['add', '--all']);
    if (options.developer)
      guardDeveloperChanges(options.developer, config, tree.path, base, startingHead);
    if (options.requirements || options.architect) {
      const allowed = designFiles ? [...designFiles.keys()] : [featureDoc!];
      guardRequirementsWrites(tree.path, requirementsBefore!, allowed);
      const staged = git(tree.path, ['diff', '--cached', '--name-only', '-z', base])
        .split('\0')
        .filter(Boolean);
      if (staged.length !== allowed.length || staged.some((file) => !allowed.includes(file)))
        throw new Error('Requirements containment: staged paths exceed the FeatureSpec artifact');
    }
    const gate = guardProtectedPaths({
      cwd: tree.path,
      base,
      staged: true,
      operator: config.operator,
      projectId: config.project.id,
      taskKey: args.task,
      executionId,
    });
    audit('protected_paths_checked', { detail: gate.decision.outcome });
    if (gate.decision.outcome !== 'allow') {
      await lifecycle?.finish('REVIEW', 'Protected paths require review');
      telemetryStatus = gate.decision.outcome === 'require_human' ? 'require_human' : 'error';
      if (gate.decision.outcome === 'require_human') {
        const { openWorkStore } = await import('./workstore/SqliteWorkStore.js');
        const store = await openWorkStore({ repositoryPath: cwd, projectId: config.project.id });
        try {
          if (!store.getTask(args.task))
            store.createTask({
              key: args.task,
              type: 'implementation',
              // The executor has finished; review holds no lease.
              status: 'REVIEW',
              branch: tree.branch,
              worktree_ref: tree.path,
            });
          await new HumanDecisions(store).requireHuman(
            'touch_protected_path',
            'system',
            config.operator.autonomyLevel,
            'Rama: ' + tree.branch + '\nRutas protegidas: ' + gate.paths.join(', '),
            [args.task],
          );
        } finally {
          store.close();
        }
      }
      log('require_human: rutas protegidas: ' + gate.paths.join(', ') + '\nRama: ' + tree.branch);
      return { branch: tree.branch, commit: null, stat: '', policyDecision: gate.decision };
    }
    const orchestratedFeature =
      options.developer?.key ?? options.architect?.key ?? options.requirements?.key;
    if (
      orchestratedFeature &&
      workStore?.getFeatureRun(orchestratedFeature) &&
      !options.requirements?.revision &&
      !options.architect?.revision
    ) {
      lifecycle!.assertOwned();
      const treeHash = git(tree.path, ['write-tree']);
      const subject = options.developer
        ? workerCommitSubject(args.task, options.developer.task.title.toLowerCase())
        : `feat(${orchestratedFeature}): proponer ${options.architect ? 'diseño técnico' : 'requisitos'}`;
      const sha = execFileSync(
        'git',
        ['-c', 'commit.gpgSign=false', 'commit-tree', treeHash, '-p', startingHead!],
        {
          env: withoutOperatorToken(process.env),
          cwd: tree.path,
          input: `${subject}\n\nSoftwareAgents-Execution: ${executionId}\n`,
          encoding: 'utf8',
          windowsHide: true,
        },
      ).trim();
      const paths = architectPaths(config.project.brain.path, orchestratedFeature);
      const publication = {
        feature: orchestratedFeature,
        task: args.task,
        execution: executionId,
        branch: tree.branch,
        worktree: tree.path,
        before: startingHead!,
        sha,
        base,
        tree: treeHash,
        ...(options.developer ? { developer: true } : {}),
        ...(featureSpec ? { spec: featureSpec } : {}),
        ...(options.architect
          ? {
              design: {
                record: {
                  feature_key: orchestratedFeature,
                  doc_path: paths.doc,
                  dag_path: paths.dag,
                  git_sha: sha,
                  feature_sha: options.architect.gitSha,
                },
                dag: designProposal!.dag,
              },
            }
          : {}),
      };
      await workStore.prepareWorkerPublication(publication, lifecycle!.owner);
      await publishWorkerResult(workStore, config, publication, lifecycle!);
      const stat = git(tree.path, ['diff', '--stat', base, sha]);
      audit('ready_for_review');
      telemetryStatus = 'ok';
      log(`rama lista para revisión\nRama: ${tree.branch}\nCommit: ${sha}\n${stat}`);
      return { branch: tree.branch, commit: sha, stat };
    }
    const commitChanges = () => {
      git(tree.path, [
        '-c',
        'core.hooksPath=',
        'commit',
        '-m',
        `${options.developer ? workerCommitSubject(args.task, options.developer.task.title.toLowerCase()) : options.architect ? `feat(${options.architect.key}): proponer dise?o t?cnico` : options.requirements ? `feat(${args.task}): proponer requisitos` : workerCommitSubject(args.task, brief)}\n\nSoftwareAgents-Execution: ${executionId}`,
      ]);
      return git(tree.path, ['rev-parse', 'HEAD']);
    };
    let commit: string;
    try {
      commit = options.developer
        ? await workStore!.withIdempotency(
            `developer-commit/${args.task}/${options.developer.designSha}${workStore!.getTask(args.task)!.review_reports?.length ? `/rework-${workStore!.getTask(args.task)!.attempt}` : ''}`,
            async () => {
              lifecycle!.assertOwned();
              const sha = commitChanges();
              await workStore!.setTaskReview(args.task, lifecycle!.owner, {
                branch: tree.branch,
                sha,
                base,
              });
              audit('developer_review_registered', {
                detail: JSON.stringify({ branch: tree.branch, sha, base }),
              });
              return sha;
            },
          )
        : commitChanges();
    } catch {
      throw new CliUsageError('Runtime Git commit failed; changes retained for review');
    }
    if (options.requirements) {
      const feature = {
        key: args.task,
        title: featureSpec!.title,
        doc_path: featureDoc!,
        git_sha: commit,
        status: 'in_review',
      };
      const revision = options.requirements.revision;
      if (revision) {
        const evidence = {
          version: featureSpec!.version,
          answersHash: createHash('sha256').update(revision.answers).digest('hex'),
        };
        const auditAnswers = (status: string) =>
          recordAudit(
            'answer_decision',
            'human_decision',
            revision.decisionId,
            {
              status,
              detail: JSON.stringify({
                ...evidence,
                gitSha: commit,
                decisionId: revision.decisionId,
              }),
            },
            {
              projectId: config.project.id,
              actorType: 'human',
              actorId: 'operator',
              taskKey: args.task,
              executionId,
              policyDecision: evaluatePolicy(
                'answer_decision',
                'human',
                config.operator.autonomyLevel,
              ),
            },
          );
        await workStore!.reviseFeature(
          feature,
          revision.gitSha,
          revision.decisionId,
          lifecycle!.owner,
          evidence,
          () => auditAnswers('featurespec_answers_registered'),
        );
        try {
          auditAnswers('featurespec_answers_incorporated');
        } catch (cause) {
          throw new Error(
            'Feature revision registered; audit confirmation pending. Inspect WorkStore before retrying.',
            { cause },
          );
        }
      } else workStore!.createFeature(feature);
    }
    if (options.architect) {
      const input = options.architect;
      const paths = architectPaths(config.project.brain.path, input.key);
      const revision = input.revision;
      const evidence = revision
        ? {
            decisionId: revision.decisionId,
            answersHash: createHash('sha256').update(revision.answers).digest('hex'),
            beforeCommit: () =>
              audit('design_answers_registered', {
                detail: JSON.stringify({
                  gitSha: commit,
                  answersHash: createHash('sha256').update(revision!.answers).digest('hex'),
                }),
              }),
          }
        : undefined;
      await workStore!.importTaskDag(designProposal!.dag, workStore!.getFeature(input.key)!, {
        design: {
          feature_key: input.key,
          doc_path: paths.doc,
          dag_path: paths.dag,
          git_sha: commit,
          feature_sha: input.gitSha,
        },
        owner: lifecycle!.owner,
        revision: evidence,
      });
      audit('design_registered', { detail: JSON.stringify({ gitSha: commit }) });
    }
    const stat = git(tree.path, ['diff', '--stat', base, commit]);
    audit('ready_for_review');
    telemetryStatus = 'ok';
    log(`rama lista para revisión\nRama: ${tree.branch}\nCommit: ${commit}\n${stat}`);
    return {
      branch: tree.branch,
      commit,
      stat,
      ...(featureSpec
        ? {
            requirementsQuestions: featureSpec.openQuestions,
            requirementsVersion: featureSpec.version,
          }
        : {}),
    };
  } catch (error) {
    if (error instanceof EvalCriterionTerminationError) {
      verifierClosed = false;
      if (workStore && lifecycle)
        await workStore.markVerifierInfrastructureFailure(args.task, lifecycle.owner);
    }
    telemetryStatus = 'error';
    const guard =
      error instanceof ChangeZonesExceededError ||
      error instanceof MissingTestError ||
      error instanceof DeveloperGuardError;
    const infrastructure =
      error instanceof VerifierInfrastructureError ||
      error instanceof EvalCriterionTerminationError;
    const reason = guard
      ? error.diagnostic()
      : error instanceof EvalCriterionTerminationError
        ? VERIFIER_INFRASTRUCTURE_PREFIX +
          'verifier termination unconfirmed; SA-026 recovery required'
        : error instanceof VerifierInfrastructureError || error instanceof WorkerExecutionError
          ? error.message
          : 'Worker failed (' +
            failureDiagnostic(error instanceof Error ? error.message : '', exitCode) +
            '): ' +
            verifierFailure('tests', [], [], 'fail', String(error), [
              common,
              process.env.HOME ?? '',
              process.env.USERPROFILE ?? '',
            ]).detail;
    audit(interrupted ? 'interrupted' : 'failed', {
      reason,
      detail: JSON.stringify({ exitCode: exitCode ?? null }),
    });
    await recordAttempt(
      error instanceof EvalCriterionTerminationError ? [error.result] : [],
      guard
        ? 'guard_rejected'
        : infrastructure
          ? 'infrastructure_error'
          : error instanceof EvalIntegrityError
            ? 'criteria_tampered'
            : exitCode === 0
              ? 'runtime_error'
              : 'executor_error',
      reason,
    );
    if (error instanceof Error) workerFailureReasons.set(error, reason);
    throw error;
  } finally {
    stopBudgetWatch();
    try {
      await persistUsage();
      await telemetry?.finish(telemetryStatus);
    } finally {
      process.removeListener('SIGINT', cancel);
      process.removeListener('SIGTERM', cancel);
      const confirmed = verifierClosed && (!handle || !eventsStarted || executionFinished);
      if (!confirmed) await lifecycle?.retainForRecovery();
      try {
        if (confirmed) {
          try {
            slot?.release();
          } finally {
            release();
          }
        } else log('Lease and executor slot retained: executor termination was not confirmed.');
      } finally {
        try {
          if (!confirmed) qaSession?.retain();
          qaSession?.dispose();
        } finally {
          options.evaluation?.settled(telemetry?.rootSpan, confirmed);
          if (options.architect && workStore)
            restoreArchitectureWorktree(workStore, config, options.architect.key);
        }
      }
    }
  }
}
