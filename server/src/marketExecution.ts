import type { ProjectConfig } from '../../core/src/project.js';
import { compileAgent } from './agentCompiler.js';
import { MARKET_ROLE, USAGE_BUDGET_MINUTE_MS } from './constants.js';
import { executorAuthorityBlock } from './executorAvailability.js';
import { observeExecutors, type ProbeRunner } from './executorProbes.js';
import type { ExecutionEvent, Executor } from './executors/executor.js';
import { snapshotExecutionRequest } from './executors/executor.js';
import { selectExecutor } from './executorSelection.js';
import { acquireExecutorSlot, withMachineAdmission } from './executorSlots.js';
import { marketConfig } from './marketConfig.js';
import { marketAdmission } from './marketPolicy.js';
import { loadModelPolicy, loadTierRule } from './modelPolicy.js';
import { selectModelTier } from './modelTiers.js';
import { evaluatePolicy } from './policy.js';
import { readSelectionSnapshot } from './quotaCommand.js';
import { usageEntry } from './usageLedger.js';
import type { WorkerLifecycle } from './workerLifecycle.js';
import type { WorkStore } from './workstore/WorkStore.js';

/** Admission is a runtime fact; model summary text cannot claim a skipped launch. */
function* marketSkipped(reason: string): Generator<ExecutionEvent> {
  yield { type: 'admissionSkipped', reason };
  yield { type: 'finished', exitCode: 0, resultSummary: `skipped: ${reason}` };
}

/** Optional market runs use machine admission and the Project ledger, never a quota override.
 * The opportunity command supplies a registered task and validated HumanDecision context.
 */
export function marketExecutor(
  underlying: Executor,
  config: ProjectConfig,
  store: WorkStore,
  lifecycle: WorkerLifecycle,
  projectBrainSha: string,
  probe?: ProbeRunner,
  budget?: { deadline: number; remainingWebCalls: number },
  suppliedContext?: (paths: readonly string[]) => void,
): Executor {
  return {
    id: underlying.id,
    start(request) {
      request = snapshotExecutionRequest(request);
      let active: ReturnType<Executor['start']> | undefined;
      let cancelled = false;
      return {
        cancel() {
          cancelled = true;
          active?.cancel();
        },
        events: (async function* (): AsyncGenerator<ExecutionEvent> {
          lifecycle.assertOwned();
          if (!/^[a-f0-9]{40,64}$/.test(projectBrainSha))
            throw new Error('Market requires a pinned Brain SHA');
          if (
            request.role !== MARKET_ROLE ||
            underlying.id !== 'claude' ||
            !request.agentSpec ||
            !request.taskData?.market
          )
            throw new Error(
              'Market requires a Claude research_web declaration and bounded context',
            );
          const operator = marketConfig(config.operator.market);
          if (budget) {
            operator.maxWebCalls = Math.min(operator.maxWebCalls, budget.remainingWebCalls);
          }
          const deadline = Math.min(
            budget?.deadline ?? Infinity,
            request.deadline ?? Infinity,
            Date.now() + operator.maxMinutesPerRun * USAGE_BUDGET_MINUTE_MS,
          );
          if (Date.now() >= deadline) throw new Error('Market time budget exhausted');
          const decision = request.taskData.market.confidentialContextDecision;
          const trustedDecision =
            decision &&
            store
              .listDecisions()
              .find((row) => row.id === decision.id && row.blocks.includes(lifecycle.task));
          const taskData = {
            ...request.taskData,
            market: {
              ...request.taskData.market,
              config: operator,
              confidentialContextDecision: trustedDecision,
            },
          };
          const compiled = compileAgent(request.agentSpec, request.role, taskData);
          const spec = request.agentSpec;
          if (compiled.claude.research?.web) {
            const policy = evaluatePolicy('web_research', 'agent', config.operator.autonomyLevel, {
              profile: spec.permissions.profile,
              withinBudget: operator.maxWebCalls > 0,
            });
            if (policy.outcome !== 'allow') {
              yield* marketSkipped(policy.reason);
              return;
            }
          }
          const task = store.getTask(lifecycle.task);
          if (!task) throw new Error('Market requires a registered task');
          const eligible = (gate: Parameters<typeof marketAdmission>[2]) => {
            const admission = marketAdmission(
              operator,
              store.listUsage(),
              gate,
              store
                .listTasks()
                .filter((row) => row.agent_role !== MARKET_ROLE)
                .map((row) => row.status),
            );
            // Ledger rows are written on closure. Include current/crashed attempts too.
            const today = new Date().toISOString().slice(0, 10);
            const attempts = store
              .listExecutions()
              .filter(
                (row) => row.agent_role === MARKET_ROLE && row.started_at.slice(0, 10) === today,
              );
            return attempts.length >= operator.maxRunsPerDay
              ? { status: 'skipped', reason: 'maxRunsPerDay' }
              : admission;
          };
          const preflight = eligible({ status: 'go', concurrencyLimit: 1, reason: 'preflight' });
          if (preflight.status === 'skipped' || cancelled) {
            yield* marketSkipped(cancelled ? 'cancelled' : preflight.reason);
            return;
          }
          const availability = await observeExecutors(
            config.operator.allowedExecutors.includes('claude') ? ['claude'] : [],
            config.operator,
            probe,
          );
          const admission = withMachineAdmission(request.executionId, (owners) => {
            const invalid = executorAuthorityBlock(config.project.id, config.operator);
            if (invalid) throw new Error(invalid);
            const snapshot = readSelectionSnapshot(config.operator);
            snapshot.availability = availability;
            const tierPolicy = config.operator.modelTiers;
            const tier = tierPolicy
              ? selectModelTier(
                  spec,
                  tierPolicy.rule ?? loadTierRule(config.repoRoot),
                  tierPolicy,
                  { workType: 'review', size: 'M' },
                  snapshot,
                )
              : undefined;
            const selection =
              tier ?? selectExecutor(spec, loadModelPolicy(config.repoRoot), snapshot);
            const decision = eligible(selection.gate);
            const { choice, gate } = selection;
            return {
              selection,
              decision,
              tier,
              slot:
                decision.status !== 'skipped' &&
                choice?.executor === 'claude' &&
                gate.status !== 'wait'
                  ? acquireExecutorSlot(
                      'claude',
                      gate.concurrencyLimit,
                      owners.claude,
                      snapshot.machinePolicy?.maxExecutions,
                    )
                  : undefined,
            };
          });
          if (!admission) {
            yield* marketSkipped('machine admission busy');
            return;
          }
          const { slot, selection } = admission;
          if (!slot || admission.decision.status === 'skipped' || !selection.choice || cancelled) {
            slot?.release();
            yield* marketSkipped(admission.decision.reason);
            return;
          }
          const execution = {
            project_id: store.projectId,
            key: request.executionId,
            task_key: lifecycle.task,
            agent_template_version: request.agentSpec.metadata.version,
            agent_role: MARKET_ROLE,
            executor: 'claude',
            model_id: selection.choice.model ?? '',
            session_id: null,
            pid: null,
            started_at: new Date().toISOString(),
            system_prompt_hash: compiled.systemPromptHash,
            project_brain_sha: projectBrainSha,
            task_version: task.version,
            tool_policy_version: compiled.toolPolicyVersion,
          };
          const attributes: Record<string, string | number> = {};
          let closed = false;
          try {
            await store.createExecution(execution);
            // Registration is durable before launching. Recheck after it to fence
            // concurrent admissions whose preflight observed the same daily count.
            const registeredToday = store
              .listExecutions()
              .filter(
                (row) =>
                  row.agent_role === MARKET_ROLE &&
                  row.started_at.slice(0, 10) === execution.started_at.slice(0, 10),
              ).length;
            if (registeredToday > operator.maxRunsPerDay) {
              yield* marketSkipped('maxRunsPerDay');
              return;
            }
            await lifecycle.running(() => active?.cancel());
            if (cancelled) throw new Error('Market cancelled');
            if (Date.now() >= deadline) throw new Error('Market time budget exhausted');
            suppliedContext?.(
              (compiled.claude.research?.brainPaths ?? []).filter((file) =>
                Object.hasOwn(taskData.brainContents ?? {}, file),
              ),
            );

            slot.markLaunching('registered_wrapper');
            active = underlying.start({
              ...request,
              taskData,
              deadline,
              timeoutMin: Math.min(
                request.timeoutMin,
                (deadline - Date.now()) / USAGE_BUDGET_MINUTE_MS,
              ),
              model: selection.choice.model,
              effort: admission.tier?.choice?.effort,
              tier: admission.tier?.tier ?? undefined,
              registerProcess: async (pid) => {
                await store.setExecutionProcess(request.executionId, lifecycle.owner, pid);
                slot.setExecutionProcess(pid);
              },
              persistProcessClose: () => store.closeExecution(request.executionId, lifecycle.owner),
            });
            for await (const event of active.events) {
              if (event.type === 'started') {
                await store.setExecutionSession(request.executionId, event.sessionId);
                slot.setSession(event.sessionId);
              }
              if (event.type === 'usage') {
                attributes['gen_ai.usage.input_tokens'] =
                  Number(attributes['gen_ai.usage.input_tokens'] ?? 0) + event.inputTokens;
                attributes['gen_ai.usage.output_tokens'] =
                  Number(attributes['gen_ai.usage.output_tokens'] ?? 0) + event.outputTokens;
              }
              if (event.type === 'finished') {
                closed = true;
                await store.closeExecution(request.executionId, lifecycle.owner);
                const entry = usageEntry(
                  execution,
                  task,
                  attributes,
                  config.operator.telemetry?.prices,
                );
                entry.costUsd = event.costUsd ?? entry.costUsd;
                await store.recordUsage(entry);
              }
              yield event;
            }
          } finally {
            active?.cancel();
            if (!active || closed) {
              if (!active && store.getExecution(request.executionId)) {
                await store.closeExecution(request.executionId, lifecycle.owner);
                await store.recordUsage(
                  usageEntry(execution, task, attributes, config.operator.telemetry?.prices),
                );
              }
              slot.release();
            } else await lifecycle.retainForRecovery();
          }
        })(),
      };
    },
  };
}
