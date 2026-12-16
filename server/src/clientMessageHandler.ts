import { EXECUTOR_IDS } from '../../core/src/executorCatalog.js';
import type {
  AuditLogSnapshot,
  CompanyNotice,
  FeaturesSnapshot,
  OfficeAccess,
} from '../../core/src/messages.js';
import type { HookProvider } from '../../core/src/provider.js';
import { resendAgentActivity } from './agentActivityResend.js';
import { buildAgentDiagnostics } from './agentDiagnostics.js';
import type { AgentRuntime } from './agentRuntime.js';
import type { AgentStateStore } from './agentStateStore.js';
import type { LoadedAssets, LoadedCharacterSprites, LoadedPetSprites } from './assetLoader.js';
import { recordAudit } from './auditLog.js';
import { readAuditView } from './auditView.js';
import { loadBoardSelection } from './boardSources.js';
import {
  answerDecision,
  companyWorkspaceRoot,
  configureCompanyControl,
  setAutopilot,
} from './companyControl.js';
import {
  getHooksConsent,
  getHooksEnabled,
  projectConfigError,
  readConfig,
  setHooksEnabled,
  writeConfig,
} from './configPersistence.js';
import { HUE_SHIFT_MAX_DEG, PALETTE_COUNT } from './constants.js';
import { currentWorkSnapshot } from './domainEventRelay.js';
import {
  hasPendingChange,
  setExecutorAvailability,
  setExecutorLevels,
} from './executorAvailability.js';
import { executorMonitor } from './executorProbes.js';
import {
  buildExecutorState,
  clientWantsExecutorControls,
  parseRequestExecutorState,
  parseSetExecutorEnabled,
  parseSetExecutorLevels,
  toggleResult,
} from './executorState.js';
import { handleIdeaMessage } from './featureIdeas.js';
import { featureIngressActor } from './featureIngress.js';
import { handleFeaturePlanMessage } from './featurePlan.js';
import { readFeaturesView } from './featuresView.js';
import { handleGithubHostingMessage } from './githubHosting.js';
import { answerProjectDecision } from './humanDecisions.js';
import { handleIdeaDocumentMessage } from './ideaDocument.js';
import { layoutRevision, readLayoutFromFile, saveLayoutIfCurrent } from './layoutPersistence.js';
import { handleNewProjectMessage } from './newProject.js';
import { evaluatePolicy, type PolicyAction, type PolicyDecision } from './policy.js';
import { loadProjectConfig } from './projectConfig.js';
import { handlePrepareProjectMessage } from './projectPreparation.js';
import { handleProjectSummaryMessage } from './projectSummary.js';
import type { ConsentEffects } from './providers/hook/consentExecutor.js';
import { applyConsentChoice } from './providers/hook/consentExecutor.js';
import { hooksConsentRequest } from './providers/hook/consentGate.js';
import { claudeProvider, hookProviderById, hookProviders } from './providers/index.js';
import { readSelectionSnapshot } from './quotaCommand.js';
import { handleTaskDetailMessage } from './taskDetail.js';
import { handleTaskTitlesMessage } from './taskTitles.js';
import { uiCopy } from './uiCopy.js';

type WsSend = (message: Record<string, unknown>) => void;

/** Async hook toggle side effect (install/uninstall + script copy). Provided by cli.ts. */
export type SetHooksEnabledSideEffect = (
  providerId: string,
  enabled: boolean,
) => Promise<void> | void;

/**
 * Reload server-side assets after an external-asset-directory change and
 * re-broadcast the updated sprites to the requesting client. Provided by cli.ts,
 * which owns the dist root needed to re-run the loaders.
 */
export type ReloadAssetsSideEffect = (send: WsSend) => Promise<void> | void;

/** Cached assets loaded at server startup. Sent to each WebSocket client on webviewReady. */
export interface AssetCache {
  characters: LoadedCharacterSprites | null;
  pets: LoadedPetSprites | null;
  floorTiles: string[][][] | null;
  wallTiles: string[][][][] | null;
  carpetTiles: string[][][][] | null;
  furniture: LoadedAssets | null;
  defaultLayout: Record<string, unknown> | null;
}

export interface ClientMessageContext {
  accessPersistent?: boolean;
  /** Embedded VS Code has no Project selection contract for draft ingress. */
  ideasSupported?: boolean;
  /** Embedded adapters cannot authenticate human plan approval. */
  featurePlansSupported?: boolean;
  store: AgentStateStore;
  runtime?: AgentRuntime;
  cache: AssetCache | null;
  /** Install/uninstall hooks side effect. Needs server url+token known only to cli.ts. */
  onSetHooksEnabled?: SetHooksEnabledSideEffect;
  /** Reload assets after an external-asset-directory change. Needs the dist root, known only to cli.ts. */
  onReloadAssets?: ReloadAssetsSideEffect;
  /** Restart standalone services against the newly prepared canonical repository. */
  onProjectPrepared?: (root: string) => void;
  /**
   * Whether this client may send messages that reach OUTSIDE `~/.pixel-agents/`
   * — including hooks consent and company controls. Decided per-connection by the transport
   * (httpServer's standaloneTokenValid, or the embedded Bearer token); defaults
   * to false so a caller that forgets to pass it gets the safe answer.
   */
  privileged?: boolean;
}

// ── Setting key constants (mirror adapters/vscode/constants.ts) ──
const KEY_SOUND_ENABLED = 'pixel-agents.soundEnabled';
const KEY_LAST_SEEN_VERSION = 'pixel-agents.lastSeenVersion';
const KEY_ALWAYS_SHOW_LABELS = 'pixel-agents.alwaysShowLabels';
const KEY_GHOST_HEADLESS_AGENTS = 'pixel-agents.ghostHeadlessAgents';
const KEY_WATCH_ALL_SESSIONS = 'pixel-agents.watchAllSessions';
const KEY_HOOKS_INFO_SHOWN = 'pixel-agents.hooksInfoShown';
const KEY_SHOW_AREAS = 'pixel-agents.showAreas';

/**
 * Handle incoming ClientMessage from a WebSocket client.
 *
 * In standalone mode, the server is the authority for all state: assets,
 * layout, settings, agents. Assets are loaded once at startup and cached
 * in memory. Each connecting client receives the full state on webviewReady.
 */
export function handleClientMessage(
  msg: Record<string, unknown>,
  send: WsSend,
  ctx: ClientMessageContext,
): void {
  const { store, runtime, cache } = ctx;
  const adapter = store.getAdapter();

  const bindProject = (root: string) => {
    const selection = loadBoardSelection(root);
    configureCompanyControl(root, selection);
    store.bindProjectWorkspace(root);
    ctx.onProjectPrepared?.(root);
    const snapshot = currentWorkSnapshot();
    if (snapshot) store.broadcast({ ...snapshot });
    if (selection.kind === 'project')
      store.notifyExecutorStateChanged(selection.project.project.id);
  };

  switch (msg.type) {
    case 'requestGithubHosting':
    case 'confirmGithubHosting':
      void handleGithubHostingMessage(msg, send, ctx.privileged === true);
      break;
    case 'requestNewProject':
    case 'browseProjectDirectories':
    case 'validateNewProject':
    case 'createNewProject':
      handleNewProjectMessage(msg, send, ctx.privileged === true, 'standalone', bindProject);
      break;
    case 'requestTaskTitles':
      handleTaskTitlesMessage(msg, send, ctx.privileged === true);
      break;
    case 'requestTaskDetail':
    case 'submitTaskChange':
    case 'answerOpportunity':
      void handleTaskDetailMessage(
        msg,
        send,
        ctx.privileged === true,
        ctx.featurePlansSupported !== false,
      );
      break;
    case 'prepareProject':
      handlePrepareProjectMessage(
        msg,
        send,
        ctx.privileged === true,
        ctx.ideasSupported !== false,
        bindProject,
      );
      break;
    case 'requestFeaturePlan':
    case 'approveFeaturePlan':
      void handleFeaturePlanMessage(
        msg,
        send,
        ctx.privileged === true,
        ctx.featurePlansSupported !== false,
      );
      break;
    case 'requestIdeas':
    case 'submitIdea':
      handleIdeaMessage(msg, send, ctx.privileged === true, ctx.ideasSupported !== false);
      break;
    case 'extractIdeaDocument':
      void handleIdeaDocumentMessage(
        msg,
        send,
        ctx.privileged === true,
        ctx.ideasSupported !== false,
      );
      break;

    case 'webviewReady':
      send({
        type: 'officeAccess',
        privileged: ctx.privileged === true,
        ...(ctx.accessPersistent === undefined ? {} : { persistent: ctx.accessPersistent }),
        reason: !ctx.privileged
          ? 'token_required'
          : featureIngressActor() === 'agent'
            ? 'managed_process'
            : null,
      } satisfies OfficeAccess);
      handleWebviewReady(send, ctx);
      // Capability-gated: legacy clients never receive executorState.
      if (clientWantsExecutorControls(msg)) {
        executorControlClients.add(send);
        sendExecutorState(send, ctx);
      }
      break;

    case 'requestAuditLog': {
      if (typeof msg.projectId !== 'string' || typeof msg.requestId !== 'string') break;
      const { projectId, requestId } = msg;
      const reply = (status: AuditLogSnapshot['status']) =>
        send({
          type: 'auditLog',
          projectId,
          requestId,
          status,
          entries: [],
          totalValid: 0,
          truncated: false,
          corruptLines: [],
          excludedCount: 0,
        } satisfies AuditLogSnapshot);
      // Reads reuse the connection privilege and Project binding, without audit writes.
      if (!ctx.privileged) {
        reply('denied');
        break;
      }
      if (executorProject()?.id !== projectId) {
        reply('unknown_project');
        break;
      }
      void readAuditView(projectId)
        .then((snapshot) =>
          send({ type: 'auditLog', projectId, requestId, ...snapshot } satisfies AuditLogSnapshot),
        )
        .catch(() => reply('read_error'));
      break;
    }

    case 'requestProjectSummary':
      void handleProjectSummaryMessage(msg, send, ctx.privileged === true);
      break;

    case 'requestFeatures': {
      if (typeof msg.projectId !== 'string' || typeof msg.requestId !== 'string') break;
      const { projectId, requestId } = msg;
      const reply = (
        status: FeaturesSnapshot['status'],
        reason: FeaturesSnapshot['reason'] = null,
      ) =>
        send({
          type: 'featuresSnapshot',
          projectId,
          requestId,
          status,
          reason,
          features: [],
        } satisfies FeaturesSnapshot);
      if (ctx.privileged !== true) {
        reply('denied');
        break;
      }
      if (executorProject()?.id !== projectId) {
        reply('unknown_project');
        break;
      }
      const root = companyWorkspaceRoot();
      if (!root) {
        reply('read_error', 'unavailable');
        break;
      }
      void readFeaturesView(root, projectId)
        .then((snapshot) =>
          send({
            type: 'featuresSnapshot',
            projectId,
            requestId,
            ...snapshot,
          } satisfies FeaturesSnapshot),
        )
        .catch(() => reply('read_error', 'query_failed'));
      break;
    }

    case 'requestExecutorState': {
      const request = parseRequestExecutorState(msg);
      // Only the server's own Project; other ids get nothing (no config probing on request).
      if (request && executorProject()?.id === request.projectId) sendExecutorState(send, ctx);
      break;
    }

    case 'setExecutorEnabled': {
      const parsed = parseSetExecutorEnabled(msg);
      if (!parsed.ok) {
        if (parsed.echo) send({ ...toggleResult(parsed.echo, 'rejected', parsed.errorCode) });
        break;
      }
      const echo = {
        projectId: parsed.msg.projectId,
        executorId: parsed.msg.executorId,
        requestId: parsed.msg.requestId,
      };
      // One common service: privilege first, then binding, policy, CAS, audit, persist.
      const outcome = setExecutorAvailability(parsed.msg, {
        privileged: ctx.privileged === true,
        boundProjectId: executorProject()?.id,
      });
      send({ ...toggleResult(echo, outcome.status, outcome.errorCode, outcome.revision) });
      // Every capable connection re-reads its own snapshot (canManage is per recipient).
      if (outcome.status === 'applied' || outcome.errorCode === 'recovery_required')
        ctx.store.notifyExecutorStateChanged(parsed.msg.projectId);
      break;
    }

    case 'setExecutorLevels': {
      // SA-092: same validation, service and broadcast as setExecutorEnabled.
      const parsed = parseSetExecutorLevels(msg);
      if (!parsed.ok) {
        if (parsed.echo) send({ ...toggleResult(parsed.echo, 'rejected', parsed.errorCode) });
        break;
      }
      const echo = {
        projectId: parsed.msg.projectId,
        executorId: parsed.msg.executorId,
        requestId: parsed.msg.requestId,
      };
      const outcome = setExecutorLevels(parsed.msg, {
        privileged: ctx.privileged === true,
        boundProjectId: executorProject()?.id,
      });
      send({ ...toggleResult(echo, outcome.status, outcome.errorCode, outcome.revision) });
      if (outcome.status === 'applied' || outcome.errorCode === 'recovery_required')
        ctx.store.notifyExecutorStateChanged(parsed.msg.projectId);
      break;
    }

    case 'closeAgent': {
      // Standalone agents are always external (no terminal), so mirror the VS
      // Code external-agent branch: dismiss the file (so the external scanner
      // doesn't re-adopt it) then remove. removeAgent fires the agentRemoved
      // store event, which httpServer maps to an agentClosed broadcast.
      const id = msg.id as number;
      const agent = store.get(id);
      if (agent && runtime) {
        runtime.dismissalTracker.dismiss(agent.jsonlFile);
        runtime.removeAgent(id);
      }
      break;
    }

    case 'requestDiagnostics':
      // Point-to-point reply to the requesting socket (NOT a broadcast).
      send({ type: 'agentDiagnostics', agents: buildAgentDiagnostics(store) });
      break;

    case 'saveLayout':
      if (msg.layout) {
        // SAFETY: the layout is opaque to the server; the schema only guarantees an object.
        const layout = msg.layout as Record<string, unknown>;
        const base = typeof msg.baseRevision === 'string' ? msg.baseRevision : undefined;
        send({ ...saveLayoutIfCurrent(layout, base) });
      }
      break;

    case 'saveAgentSeats':
      if (msg.seats) {
        const seats = msg.seats as Record<
          string,
          { palette?: number; hueShift?: number; seatId?: string }
        >;
        // Sync palette/hueShift back to AgentState so existingAgents stays
        // consistent across reconnects. Validate ranges to keep a remote
        // client (or a hand-edited payload) from corrupting the stored
        // values with out-of-range inputs that would render as a glitch.
        // Palette ceiling is dynamic: external asset directories can add
        // char_N.png beyond the bundled 6, so read the count from the asset
        // cache instead of hardcoding PALETTE_COUNT.
        const paletteCount = cache?.characters?.characters.length ?? PALETTE_COUNT;
        for (const [idStr, meta] of Object.entries(seats)) {
          const id = Number(idStr);
          const agent = store.get(id);
          if (agent) {
            if (
              meta.palette !== undefined &&
              Number.isInteger(meta.palette) &&
              meta.palette >= 0 &&
              meta.palette < paletteCount
            ) {
              agent.palette = meta.palette;
            }
            if (
              meta.hueShift !== undefined &&
              Number.isInteger(meta.hueShift) &&
              meta.hueShift >= 0 &&
              meta.hueShift <= HUE_SHIFT_MAX_DEG
            ) {
              agent.hueShift = meta.hueShift;
            }
          }
        }
        adapter?.saveSeats(seats);
      }
      break;

    case 'setSoundEnabled':
      adapter?.setSetting(KEY_SOUND_ENABLED, msg.enabled);
      break;

    case 'setLastSeenVersion':
      adapter?.setSetting(KEY_LAST_SEEN_VERSION, msg.version as string);
      break;

    case 'setAlwaysShowLabels':
      adapter?.setSetting(KEY_ALWAYS_SHOW_LABELS, msg.enabled);
      break;

    case 'setGhostHeadlessAgents':
      adapter?.setSetting(KEY_GHOST_HEADLESS_AGENTS, msg.enabled);
      break;

    // Agent company controls: autopilot on/off and answering an owner decision.
    // Only the operator (tokened URL) may change what the company does.
    case 'companyAutopilot': {
      if (!ctx.privileged) {
        recordAudit(
          'companyAutopilot',
          'authorization',
          null,
          { status: 'rejected' },
          { actorType: 'unknown', actorId: null },
        );
        send({
          type: 'companyNotice',
          text: uiCopy.pilotAccess,
        } satisfies CompanyNotice);
        break;
      }
      const decision = allowCompanyAction('autopilot_toggle', send);
      if (!decision) break;
      send({
        type: 'companyNotice',
        text: setAutopilot(msg.enabled === true, decision),
      } satisfies CompanyNotice);
      break;
    }
    case 'companyDecision': {
      if (!ctx.privileged) {
        recordAudit(
          'companyDecision',
          'authorization',
          null,
          { status: 'rejected' },
          { actorType: 'unknown', actorId: null },
        );
        send({
          type: 'companyNotice',
          text: uiCopy.decisionAccess,
        } satisfies CompanyNotice);
        break;
      }
      const decision = allowCompanyAction('answer_decision', send);
      if (!decision) break;
      const root = companyWorkspaceRoot();
      const project = root ? loadProjectConfig(root) : undefined;
      if (root && project) {
        void answerProjectDecision(
          root,
          project.project.id,
          project.operator.autonomyLevel,
          String(msg.id ?? ''),
          String(msg.answer ?? ''),
          ctx.privileged === true,
        )
          .then((text) =>
            send({
              type: 'companyNotice',
              text:
                text || answerDecision(String(msg.id ?? ''), String(msg.answer ?? ''), decision),
            }),
          )
          .catch((error) =>
            send({
              type: 'companyNotice',
              text: error instanceof Error ? error.message : String(error),
            }),
          );
        break;
      }
      send({
        type: 'companyNotice',
        text: answerDecision(String(msg.id ?? ''), String(msg.answer ?? ''), decision),
      } satisfies CompanyNotice);
      break;
    }

    case 'setWatchAllSessions': {
      const enabled = msg.enabled as boolean;
      adapter?.setSetting(KEY_WATCH_ALL_SESSIONS, enabled);
      if (runtime) runtime.watchAllSessions.current = enabled;
      break;
    }

    case 'setHooksEnabled': {
      const enabled = msg.enabled as boolean;
      // The provider id is echoed by the client, never originated: an unknown
      // id names nothing to install into, so it is dropped like a junk choice.
      const provider = hookProviderById(msg.providerId);
      if (!provider) break;
      if (!ctx.privileged) {
        recordAudit(
          'setHooksEnabled',
          'authorization',
          null,
          { status: 'rejected' },
          { actorType: 'unknown', actorId: null },
        );
        // No server token on this connection: the toggle would grant durable
        // consent to modify a settings file on THIS machine, and only the
        // operator — who was handed the tokened URL — gets to decide that.
        // Answer with the truth so the checkbox still shows reality instead of
        // silently appearing to have worked.
        console.warn(
          '[Pixel Agents] Ignoring setHooksEnabled from an untokened client — open Pixel Agents interactively to approve hooks in Settings.',
        );
        void provider
          .areHooksInstalled()
          .then((installed) => send({ type: 'hooksStatus', providerId: provider.id, installed }));
        break;
      }
      void applyHooksPreference(ctx, send, provider, enabled);
      break;
    }

    case 'hooksConsentResponse': {
      // Privilege: the request is only ever sent to tokened connections, so a
      // response from an untokened one is a crafted message — ignored, same
      // reasoning as setHooksEnabled above.
      if (!ctx.privileged) {
        recordAudit(
          'hooksConsentResponse',
          'authorization',
          null,
          { status: 'rejected' },
          { actorType: 'unknown', actorId: null },
        );
        console.warn(
          '[Pixel Agents] Ignoring hooksConsentResponse from an untokened client — open Pixel Agents interactively to approve hooks in Settings.',
        );
        break;
      }
      // Fail-closed on the provider exactly like on the choice: an id naming
      // no registered provider writes nothing.
      const provider = hookProviderById(msg.providerId);
      if (!provider) break;
      void applyConsentChoice(
        provider.id,
        msg.choice,
        standaloneConsentEffects(ctx, send, provider),
      );
      break;
    }

    case 'setHooksInfoShown':
      if (ctx.privileged === true) adapter?.setSetting(KEY_HOOKS_INFO_SHOWN, true);
      break;

    case 'addExternalAssetDirectory': {
      const newPath = msg.path as string | undefined;
      if (!newPath) break;
      const cfg = readConfig();
      if (!cfg.externalAssetDirectories.includes(newPath)) {
        cfg.externalAssetDirectories.push(newPath);
        writeConfig(cfg);
      }
      send({ type: 'externalAssetDirectoriesUpdated', dirs: cfg.externalAssetDirectories });
      void ctx.onReloadAssets?.(send);
      break;
    }

    case 'removeExternalAssetDirectory': {
      const removePath = msg.path as string | undefined;
      if (!removePath) break;
      const cfg = readConfig();
      cfg.externalAssetDirectories = cfg.externalAssetDirectories.filter((d) => d !== removePath);
      writeConfig(cfg);
      send({ type: 'externalAssetDirectoriesUpdated', dirs: cfg.externalAssetDirectories });
      void ctx.onReloadAssets?.(send);
      break;
    }

    case 'saveAreaMappings': {
      const rawMappings = msg.mappings;
      if (!rawMappings || typeof rawMappings !== 'object') {
        break;
      }
      const cfg = readConfig();
      cfg.standalone.areaMappings = rawMappings as Record<string, string[]>;
      writeConfig(cfg);
      break;
    }

    case 'setShowAreas': {
      const enabled = msg.enabled as boolean;
      adapter?.setSetting(KEY_SHOW_AREAS, enabled);
      break;
    }

    default:
      // focusAgent, exportLayout, importLayout
      // require IDE-specific handling (not yet implemented for standalone)
      break;
  }
}

/** Per-connection ordering of executorState snapshots (restarts with each connection). */
const executorStateSequence = new WeakMap<WsSend, number>();
/** Connections that announced executorControls; only they ever receive executorState. */
const executorControlClients = new WeakSet<WsSend>();

/** Re-send this connection's snapshot after an availability change, if it negotiated one. */
export function refreshExecutorState(send: WsSend, ctx: ClientMessageContext): void {
  if (executorControlClients.has(send)) sendExecutorState(send, ctx);
}

/** The Project this server is bound to, with its Operator policy (undefined if rejected). */
export function executorProject():
  | { id: string; operator: ReturnType<typeof readConfig>['projects'][string] | undefined }
  | undefined {
  const root = companyWorkspaceRoot();
  if (!root) return undefined;
  try {
    const config = loadProjectConfig(root);
    if (!config) return undefined;
    const rejected = projectConfigError(readConfig().projects, config.project.id);
    return { id: config.project.id, operator: rejected ? undefined : config.operator };
  } catch {
    return undefined;
  }
}

function sendExecutorState(send: WsSend, ctx: ClientMessageContext): void {
  const project = executorProject();
  if (!project) return;
  let snapshot: ReturnType<typeof readSelectionSnapshot> | undefined;
  try {
    snapshot = project.operator ? readSelectionSnapshot(project.operator) : undefined;
  } catch {
    snapshot = undefined;
  }
  const sequence = executorStateSequence.get(send) ?? 0;
  executorStateSequence.set(send, sequence + 1);
  send({
    ...buildExecutorState({
      projectId: project.id,
      operator: project.operator,
      snapshot,
      sequence,
      canManage: ctx.privileged === true,
      nowS: Date.now() / 1000,
      recoveryRequired: hasPendingChange(project.id),
      observations: project.operator
        ? Object.fromEntries(
            EXECUTOR_IDS.map((id) => [id, executorMonitor.observation(id, project.operator!)]),
          )
        : undefined,
    }),
  });
}

function allowCompanyAction(action: PolicyAction, send: WsSend): PolicyDecision | null {
  try {
    const root = companyWorkspaceRoot();
    const level = (root ? loadProjectConfig(root)?.operator.autonomyLevel : undefined) ?? 'A0';
    // This operator UI uses the transport-verified privileged token as human
    // authority. Future Agent ingress must authenticate a separate server-owned
    // identity and call policy as agent; neither msg.actor nor a token shared
    // with an Executor can establish human identity.
    const decision = evaluatePolicy(action, 'human', level);
    if (decision.outcome === 'allow') return decision;
    recordAudit(action, 'policy', null, { status: 'rejected' }, { policyDecision: decision });
    // Operator requests normally allow; invalid policy still fails closed.
    send({
      type: 'companyNotice',
      text: `Acción rechazada: ${decision.reason}`,
    } satisfies CompanyNotice);
  } catch {
    recordAudit(action, 'policy', null, { status: 'failure' });
    send({
      type: 'companyNotice',
      text: uiCopy.invalidProject,
    } satisfies CompanyNotice);
  }
  return null;
}

/**
 * Run the install/uninstall side effect, then persist the provider's preference — only after it settled and only when
 * the on-disk result agrees. Writing it first strands the user when an uninstall fails: entries keep firing while the
 * persisted hooks-off makes the next startup skip the gate entirely. Shared by the Settings toggle and the consent
 * dialog's Install (both are grants). Never rejects — it is fire-and-forget and bound by the ConsentEffects contract,
 * so a failure surfaces on the console here or nowhere.
 */
async function applyHooksPreference(
  ctx: ClientMessageContext,
  send: WsSend,
  provider: HookProvider,
  enabled: boolean,
): Promise<void> {
  try {
    await ctx.onSetHooksEnabled?.(provider.id, enabled);
    const installed = await provider.areHooksInstalled();
    if (installed === enabled) {
      setHooksEnabled(provider.id, enabled);
      // The runtime's single hooksEnabled ref gates the CLAUDE scanners; it
      // follows only the Claude provider until the scanners grow per-provider
      // awareness alongside the Settings UI.
      if (ctx.runtime && provider.id === claudeProvider.id) {
        ctx.runtime.hooksEnabled.current = enabled;
      }
    }
    // Always report the ACTUAL install state — the toggle expresses intent,
    // not outcome (the installer refuses to touch an unparseable file).
    recordAudit(
      'setHooksEnabled',
      'hookProvider',
      provider.id,
      { status: installed === enabled ? 'success' : 'failure' },
      { input: { enabled } },
    );
    send({ type: 'hooksStatus', providerId: provider.id, installed });
  } catch (err) {
    recordAudit(
      'setHooksEnabled',
      'hookProvider',
      provider.id,
      { status: 'failure' },
      { input: { enabled } },
    );
    console.error('[Pixel Agents] Applying the hooks preference failed:', err);
  }
}

/**
 * This surface's half of carrying out a consent answer for one provider. The choice→action rule and the write order
 * live in the shared consent modules; only these effects are standalone-specific (console, socket), each bound to the
 * one provider being answered.
 */
function standaloneConsentEffects(
  ctx: ClientMessageContext,
  send: WsSend,
  provider: HookProvider,
): ConsentEffects {
  return {
    setHooksEnabled: (enabled) => applyHooksPreference(ctx, send, provider, enabled),
    uninstallHooks: async () => {
      // The same side effect the toggle runs, minus the preference write. The
      // catch keeps the never-reject contract true by construction — the host
      // callback's own contract is unstated.
      try {
        await ctx.onSetHooksEnabled?.(provider.id, false);
      } catch (err) {
        console.error('[Pixel Agents] Hook uninstall failed:', err);
      }
    },
    areHooksInstalled: () => provider.areHooksInstalled(),
    syncHooksPreferenceOff: () => {
      // Durable writes are the executor's own atomic recordHooksDecline; this
      // only mirrors the live runtime ref the CLAUDE scanners read, so another
      // provider's answer can never flip Claude's fallback behavior.
      if (ctx.runtime && provider.id === claudeProvider.id) {
        ctx.runtime.hooksEnabled.current = false;
      }
    },
    reportHooksStatus: async () => {
      try {
        send({
          type: 'hooksStatus',
          providerId: provider.id,
          installed: await provider.areHooksInstalled(),
        });
      } catch {
        // Never let a status broadcast mask the error already surfaced.
      }
    },
  };
}

function handleWebviewReady(send: WsSend, ctx: ClientMessageContext): void {
  const { store, runtime, cache } = ctx;
  const adapter = store.getAdapter();

  // 1. Provider capabilities (must arrive before any agent messages)
  send({
    type: 'providerCapabilities',
    readingTools: [...claudeProvider.readingTools],
    subagentToolNames: [...claudeProvider.subagentToolNames],
  });

  // 2. Assets (from server cache, loaded at startup via pngjs)
  if (cache) {
    if (cache.characters) {
      send({ type: 'characterSpritesLoaded', characters: cache.characters.characters });
    }
    if (cache.pets) {
      send({
        type: 'petSpritesLoaded',
        pets: cache.pets.pets,
        petNames: cache.pets.manifests.map((m) => m.name),
      });
    }
    if (cache.floorTiles) {
      send({ type: 'floorTilesLoaded', sprites: cache.floorTiles });
    }
    if (cache.wallTiles) {
      send({ type: 'wallTilesLoaded', sets: cache.wallTiles });
    }
    if (cache.carpetTiles) {
      send({ type: 'carpetTilesLoaded', sets: cache.carpetTiles });
    }
    if (cache.furniture) {
      send({
        type: 'furnitureAssetsLoaded',
        catalog: cache.furniture.catalog,
        sprites: Object.fromEntries(cache.furniture.sprites),
      });
    }
  }

  // 3. Layout is sent AFTER existingAgents — see step 7 below. The webview
  // buffers agents from existingAgents and only materializes them on the next
  // layoutLoaded (useExtensionMessages.ts: "Buffer agents — they'll be added
  // in layoutLoaded"), so layout-first would leave a client that connects
  // after agent creation with no characters.

  // 4. Settings (from adapter, with sensible defaults when adapter is absent)
  const cfg = readConfig();
  const watchAllSessions = adapter?.getSetting(KEY_WATCH_ALL_SESSIONS, false) ?? false;
  // settingsLoaded.hooksEnabled stays a single boolean carrying the CLAUDE
  // provider's preference until the Settings UI grows a per-provider list —
  // its sole webview reader is the hooks tooltip gate.
  const hooksEnabled = getHooksEnabled(claudeProvider.id);
  const showAreas = adapter?.getSetting(KEY_SHOW_AREAS, false) ?? false;
  send({
    type: 'settingsLoaded',
    soundEnabled: adapter?.getSetting(KEY_SOUND_ENABLED, true) ?? true,
    lastSeenVersion: adapter?.getSetting(KEY_LAST_SEEN_VERSION, '') ?? '',
    extensionVersion: process.env.PIXEL_AGENTS_VERSION ?? '',
    watchAllSessions,
    alwaysShowLabels: adapter?.getSetting(KEY_ALWAYS_SHOW_LABELS, false) ?? false,
    ghostHeadlessAgents: adapter?.getSetting(KEY_GHOST_HEADLESS_AGENTS, false) ?? false,
    hooksEnabled,
    hooksInfoShown: adapter?.getSetting(KEY_HOOKS_INFO_SHOWN, false) ?? false,
    externalAssetDirectories: cfg.externalAssetDirectories,
    showAreas,
  });

  // 4a. Actual install state, distinct from the hooksEnabled preference —
  // hooksEnabled defaults true while first-run consent is still pending. The
  // provider checks are async, so these land as follow-ups right after the
  // synchronous handshake; the webview's default (not installed) is the safe
  // assumption until each arrives. One status + at most one ask PER PROVIDER.
  for (const provider of hookProviders) {
    // One provider's unreadable settings file must degrade to
    // installed=false (matching the executor's fail-closed read: no choice
    // ever uninstalls on a guess) rather than surface as an unhandled
    // rejection that can take the process down — and must never block the
    // other providers' statuses.
    void provider
      .areHooksInstalled()
      .catch((err: unknown) => {
        console.error(`[Pixel Agents] hooks status check failed for provider ${provider.id}:`, err);
        return false;
      })
      .then((installed) => {
        send({ type: 'hooksStatus', providerId: provider.id, installed });
        // 4a-bis. First-run consent, asked in the app: this connect is the moment the user can be asked, so the ask
        // rides the handshake and consentGate owns every condition (VS Code calls the same function). The record is
        // re-read here rather than taken from startup — another tab may have answered while this one loaded.
        // Closing the tour persists dismissal separately from hook consent.
        const request = hooksConsentRequest(
          {
            installed,
            hooksEnabled: getHooksEnabled(provider.id),
            consentAnswered: getHooksConsent(provider.id) !== 'unanswered',
            privileged: ctx.privileged === true,
            introDismissed: adapter?.getSetting(KEY_HOOKS_INFO_SHOWN, false) ?? false,
          },
          provider,
        );
        if (request) send({ ...request }); // spread: WsSend takes an index-signature shape
      });
  }

  // 4b. Folder→Area mappings (must arrive before existingAgents so the
  // webview seat-preference logic has the dict when characters are created).
  send({
    type: 'areaMappingsLoaded',
    mappings: cfg.standalone.areaMappings ?? {},
  });

  // Sync runtime refs with the persisted settings so scanners behave correctly
  // from the first tick after a server restart.
  if (runtime) {
    runtime.watchAllSessions.current = watchAllSessions;
    runtime.hooksEnabled.current = hooksEnabled;
  }

  // 5. Restore persisted external agents (standalone only; VS Code handles its own restore)
  runtime?.restoreExternalAgents();

  // 6. Existing agents (either just restored, or from VS Code adapter if present)
  const agentIds: number[] = [];
  const folderNames: Record<number, string> = {};
  const externalAgents: Record<number, boolean> = {};
  const persistedSeats = adapter?.loadSeats() ?? {};
  const agentMeta: Record<
    number,
    { projectId?: string; palette?: number; hueShift?: number; seatId?: string }
  > = {};
  for (const [id, agent] of store) {
    agentIds.push(id);
    if (agent.folderName) {
      folderNames[id] = agent.folderName;
    }
    if (agent.isExternal) {
      externalAgents[id] = true;
    }
    const persisted = persistedSeats[String(id)];
    agentMeta[id] = {
      projectId: agent.projectId,
      palette: agent.palette,
      hueShift: agent.hueShift,
      seatId: persisted?.seatId,
    };
  }
  send({
    type: 'existingAgents',
    agents: agentIds,
    agentMeta,
    folderNames,
    externalAgents,
  });

  // 7. Layout last (see step 3): flushes the webview's buffered existingAgents
  // into characters once seats are rebuilt.
  const savedLayout = readLayoutFromFile();
  const layout = savedLayout ?? cache?.defaultLayout ?? null;
  // The default carries a revision too: a save from it must not replace a layout saved since.
  send({ type: 'layoutLoaded', layout, ...(layout ? { revision: layoutRevision(layout) } : {}) });

  // 7b. Work state of the server's Project (SA-029): live domainEvent notices only
  // say that something changed since; this snapshot is the state itself.
  const work = currentWorkSnapshot();
  if (work) send({ ...work });

  // 8. Agent state, AFTER layoutLoaded -- the characters they target only
  // exist once the layout flush creates them. Without this a reconnecting
  // client shows bare characters until each agent takes another turn.
  resendAgentActivity(send, store);
}
