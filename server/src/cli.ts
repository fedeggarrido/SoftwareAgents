#!/usr/bin/env node

/**
 * Standalone CLI entry point: `npx pixel-agents`
 *
 * Starts the Fastify server in standalone mode with SPA serving and WebSocket.
 * Loads all assets (PNGs -> SpriteData) on startup and caches in memory.
 * Each connecting WebSocket client receives the full state on webviewReady.
 */

import * as fs from 'fs';
import * as path from 'path';

import { RoleResolver } from './agentRoles.js';
import { AgentRuntime } from './agentRuntime.js';
import { AgentStateStore } from './agentStateStore.js';
import {
  buildAssetCache,
  loadAllCharacters,
  loadAllFurniture,
  loadAllPets,
} from './assetReload.js';
import { loadBoardSelection } from './boardSources.js';
import { BoardWatcher, latestBoardMessage } from './boardWatcher.js';
import {
  type AssetCache,
  executorProject,
  type ReloadAssetsSideEffect,
} from './clientMessageHandler.js';
import { cliErrorOutput, CliUsageError } from './cliErrors.js';
import { CodexWatcher } from './codexWatcher.js';
import { runClickUpCommand } from './commands/clickup.js';
import { runDesignCommand } from './commands/design.js';
import { runFeatureCommand } from './commands/feature.js';
import { runLearningCommand } from './commands/learning.js';
import { runOpportunityCommand } from './commands/opportunity.js';
import { PROJECT_INIT_HELP, runProjectCommand } from './commands/project.js';
import { runResearchCommand } from './commands/research.js';
import { runReviewCommand } from './commands/review.js';
import { runTaskCommand } from './commands/task.js';
import { companyWorkspaceRoot, configureCompanyControl } from './companyControl.js';
import {
  getHooksConsent,
  getHooksEnabled,
  grantHooksConsent,
  readConfig,
} from './configPersistence.js';
import { MAX_PORT, MIN_PORT, PR_SHUTDOWN_TIMEOUT_MS } from './constants.js';
import { designCaptureHost } from './designCaptureHost.js';
import { createDomainEventRelay } from './domainEventRelay.js';
import { runEvalCommand } from './evalCommand.js';
import { runExecutorsCommand } from './executorAvailability.js';
import { startExecutorMonitoring } from './executorProbes.js';
import { ExecutionRegistry } from './executors/executionRegistry.js';
import { confirmHumanIngress } from './featureIngress.js';
import { FileStateAdapter } from './fileStateAdapter.js';
import { runFlowCommand } from './flowCommand.js';
import { startClickUpMirror } from './integrations/clickup/sync.js';
import { MachineCapacityPublisher } from './machineCapacity.js';
import { presentOfficeAccess, runOpenCommand } from './openOffice.js';
import { createPullRequestMonitor, type PullRequestMonitor } from './prMonitor.js';
import { loadProjectConfig } from './projectConfig.js';
import { claudeProvider, copyHookScript, hookProviderById } from './providers/index.js';
import { parseQuotaArgs, runQuotaCheck } from './quotaCommand.js';
import { runSandboxCommand } from './sandboxCommand.js';
import { PixelAgentsServer } from './server.js';
import { runTelemetryCommand } from './telemetryCommand.js';
import { runTokenCommand } from './tokenCommand.js';
import { runUsageCommand } from './usageCommand.js';
import { parseWorkerArgs, runWorker } from './worker.js';
import { runZonesCommand } from './zonesCheck.js';

// ── Argument parsing ──────────────────────────────────────────

export interface CliArgs {
  /** Unset reuses the user's saved standalone port, assigning one on first run. */
  port?: number;
  host: string;
  noOpen?: boolean;
}

/** Thrown by parseArgs on an invalid --port. Kept separate from process.exit so
 *  the parsing logic stays a pure, unit-testable function -- main() is the only
 *  place that turns a bad argument into an exit code. */
export class CliArgsError extends CliUsageError {}

export function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { host: '127.0.0.1' };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--port' || argv[i] === '-p') {
      const raw = argv[i + 1];
      if (raw === undefined) {
        throw new CliArgsError(
          `Missing value for ${argv[i]}: expected an integer between ${MIN_PORT} and ${MAX_PORT}.`,
        );
      }
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed < MIN_PORT || parsed > MAX_PORT) {
        throw new CliArgsError(
          `Invalid --port "${raw}": must be an integer between ${MIN_PORT} and ${MAX_PORT}.`,
        );
      }
      args.port = parsed;
      i++;
    } else if (argv[i] === '--host' && argv[i + 1]) {
      args.host = argv[i + 1];
      i++;
    } else if (argv[i] === '--no-open') {
      args.noOpen = true;
    } else if (argv[i] === '--help') {
      console.log(`Uso: pixel-agents [opciones]

Opciones:
  --port, -p <number>   Puerto de escucha (por defecto: el guardado para esta oficina)
  --host <string>      Dirección de escucha (por defecto: 127.0.0.1)
  --no-open            No abrir el navegador automáticamente
  --help               Mostrar esta ayuda

Comandos:
  sandbox build | status | login <claude|codex>  Preparar el sandbox Docker opcional
  open [--no-open]       Abrir la oficina con acceso de operador de un solo uso
  ${PROJECT_INIT_HELP.replace('pixel-agents ', '')}  Preparar el proyecto
  feature <acción>      Preparar requisitos y diseño, aprobar y ejecutar el flujo de una feature
  opportunity check <REQ> | publish OPP-###  Analizar una petición y proponer un brief de mercado en PR draft, o reintentar su publicación
  research <acción>     Investigar una pregunta o contrastar una feature construida con su plan
  design <acción>       Revisar el diseño visual y proponer o aplicar una dirección de producto
  task <acción>         Consultar y gestionar tareas, dependencias, reintentos y vínculos a PR
  clickup sync [--dry-run]  Reflejar el estado de las tareas en ClickUp (opcional, por proyecto)
  worker run            Ejecutar una tarea mediante un Executor autorizado
  executors recover     Recuperar un cambio interrumpido de disponibilidad de Executors
  quota check           Comprobar cuota y admisión para un Executor o una selección
  zones check           Detectar solapes entre ramas locales y zonas de cambio
  telemetry summary     Consultar un resumen JSON de métricas de ejecuciones
  usage                 Consultar uso de modelos, costes estimados y caché
  flow                  Consultar métricas de flujo y límites de trabajo en curso
  review <acción>       Aceptar o rechazar hallazgos y consultar precisión de revisión
  learning <acción>     Listar, aprobar o rechazar aprendizajes propuestos
  eval <acción>         Listar, validar y ejecutar evaluaciones o consultar sus informes
  token --rotate        Revocar el acceso de todas las pestañas de la oficina`);
      process.exit(0);
    }
  }
  return args;
}

// ── Hooks consent ─────────────────────────────────────────────
// First-run consent is asked IN THE APP, not here: the server sends a
// hooksConsentRequest to privileged (tokened) connections during the
// webviewReady handshake (clientMessageHandler.ts), and the browser renders
// the dialog — the same UX the VS Code webview shows. The CLI itself never
// prompts; a headless run just starts without hooks until consent is granted
// through the UI. The one exception that needs no dialog is the silent-grant
// migration below (our hooks already installed by a pre-consent version).

/**
 * Copy the bundled hook script into ~/.pixel-agents/hooks/, reporting failure.
 *
 * Callers run this BEFORE installing the settings.json entries and abort when
 * it returns false: an entry whose command points at a missing script makes
 * Claude Code spawn a dead `node` process for every event, which is strictly
 * worse than no hooks at all.
 */
function copyHookScriptOrReport(packageRoot: string, context = ''): boolean {
  if (copyHookScript(packageRoot)) return true;
  console.error(`[Pixel Agents] Hooks NOT installed${context}: hook script missing.`);
  return false;
}

/**
 * Workers run in worktrees inside the workspace (`.worktrees/<name>` or Claude's
 * `.claude/worktrees/<name>`); Claude files their sessions under a project dir of
 * their own, named after the workspace's. Track those too, as they appear.
 */
function watchWorktreeProjectDirs(projectDir: string, onFound: (dir: string) => void): void {
  const root = path.dirname(projectDir);
  const base = path.basename(projectDir).toLowerCase();
  const prefixes = [`${base}--worktrees-`, `${base}--claude-worktrees-`, `${base}--meetings-`];
  const seen = new Set<string>();
  const scan = () => {
    let names: string[];
    try {
      names = fs.readdirSync(root);
    } catch {
      return;
    }
    for (const name of names) {
      const lower = name.toLowerCase();
      if (seen.has(lower) || !prefixes.some((p) => lower.startsWith(p))) continue;
      seen.add(lower);
      onFound(path.join(root, name));
    }
  };
  scan();
  setInterval(scan, 5000).unref();
}

// ── Main ──────────────────────────────────────────────────────

export async function dispatchCli(
  argv: string[],
  handlers = { server: startServer, worker: runWorker },
): Promise<void> {
  if (argv[0] === '--design-capture-host' && process.send) {
    designCaptureHost();
  } else if (argv[0] === 'sandbox') {
    runSandboxCommand(argv.slice(1));
  } else if (argv[0] === 'token') {
    await runTokenCommand(argv.slice(1));
  } else if (argv[0] === 'open') {
    await runOpenCommand(argv.slice(1));
  } else if (argv[0] === 'project') {
    await runProjectCommand(argv.slice(1));
  } else if (argv[0] === 'design') {
    await runDesignCommand(argv.slice(1));
  } else if (argv[0] === 'research') {
    await runResearchCommand(argv.slice(1));
  } else if (argv[0] === 'quota') {
    process.exitCode = runQuotaCheck(parseQuotaArgs(argv.slice(1)));
  } else if (argv[0] === 'zones') {
    await runZonesCommand(argv.slice(1));
  } else if (argv[0] === 'executors') {
    runExecutorsCommand(argv.slice(1));
  } else if (argv[0] === 'worker') {
    const args = argv.slice(1);
    await handlers.worker(
      parseWorkerArgs(args[0] === 'run' ? await confirmHumanIngress(args) : args),
    );
  } else if (argv[0] === 'telemetry') {
    await runTelemetryCommand(argv.slice(1));
  } else if (argv[0] === 'usage') {
    await runUsageCommand(argv.slice(1));
  } else if (argv[0] === 'flow') {
    await runFlowCommand(argv.slice(1));
  } else if (argv[0] === 'review') {
    await runReviewCommand(argv.slice(1));
  } else if (argv[0] === 'learning') {
    await runLearningCommand(argv.slice(1));
  } else if (argv[0] === 'eval') {
    await runEvalCommand(argv.slice(1));
  } else if (argv[0] === 'clickup') {
    await runClickUpCommand(argv.slice(1));
  } else if (argv[0] === 'task') {
    await runTaskCommand(argv.slice(1));
  } else if (argv[0] === 'feature') {
    await runFeatureCommand(argv.slice(1));
  } else if (argv[0] === 'opportunity') {
    await runOpportunityCommand(argv.slice(1));
  } else {
    await handlers.server(argv);
  }
}

export async function shutdownPullRequestMonitor(
  monitor: Pick<PullRequestMonitor, 'dispose'> | undefined,
): Promise<void> {
  if (!monitor) return;
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      monitor.dispose(),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, PR_SHUTDOWN_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function startServer(argv: string[]): Promise<void> {
  let args: CliArgs;
  try {
    args = parseArgs(argv);
  } catch (err) {
    console.error(`[Pixel Agents] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  const cwd = process.cwd();
  let boardSelection = loadBoardSelection(cwd);

  // dist/ contains both the CLI bundle and the assets/ + webview/ directories
  const distRoot = __dirname;
  const packageRoot = path.dirname(distRoot);
  const staticDir = path.join(distRoot, 'webview');

  // ── Load assets on startup (same pipeline as VS Code extension) ──
  // External asset directories are merged at startup too, so directories added
  // in a previous session survive a restart. buildAssetCache is the shared
  // loader used by both the standalone server and the VS Code adapter.
  console.log('[Pixel Agents] Loading assets...');
  const assetCache: AssetCache = await buildAssetCache(
    distRoot,
    readConfig().externalAssetDirectories,
  );
  const charCount = assetCache.characters?.characters.length ?? 0;
  const petCount = assetCache.pets?.pets.length ?? 0;
  const furnitureCount = assetCache.furniture?.catalog.length ?? 0;
  console.log(
    `[Pixel Agents] Assets loaded: ${charCount} characters, ${petCount} pets, ${furnitureCount} furniture items`,
  );

  // ── Store + adapter (shared settings + standalone-scoped agents/seats) ──
  const store = new AgentStateStore();
  configureCompanyControl(cwd, boardSelection);
  store.bindProjectWorkspace(cwd);
  const adapter = new FileStateAdapter({ namespace: 'standalone' });
  store.setAdapter(adapter);

  // ── Create server ──
  const server = new PixelAgentsServer();
  let pullRequestMonitor: PullRequestMonitor | undefined;

  try {
    // Create runtime first (before server.start, so we can pass it in)
    const runtime = new AgentRuntime(store, claudeProvider);

    // Wire hook events: HTTP POST -> runtime -> hookEventHandler -> agents
    server.onHookEvent((providerId, event) => {
      runtime.handleHookEvent(providerId, event);
    });

    // onSetHooksEnabled side effect: install/uninstall the named provider's
    // hooks when the user toggles in the UI (or answers the consent ask).
    // Captures config from the outer scope after server.start().
    let currentConfig: { port: number; token: string } | null = null;
    const onSetHooksEnabled = async (providerId: string, enabled: boolean): Promise<void> => {
      if (!currentConfig) return;
      const provider = hookProviderById(providerId);
      if (!provider) return; // unknown id: nothing to install into
      if (enabled) {
        // An explicit toggle in the UI IS the consent to modify the
        // provider's settings file. The bundled claude-hook.js script belongs
        // to the Claude provider alone; another provider's install must
        // neither copy it nor be blocked by it.
        grantHooksConsent(provider.id);
        if (
          provider.id === claudeProvider.id &&
          !copyHookScriptOrReport(packageRoot, ' (user toggle)')
        ) {
          return;
        }
        try {
          await provider.installHooks(
            `http://127.0.0.1:${currentConfig.port}`,
            currentConfig.token,
          );
        } catch (err) {
          console.error(`[Pixel Agents] ${err instanceof Error ? err.message : String(err)}`);
          return;
        }
        console.log('[Pixel Agents] Hooks installed (user toggle)');
      } else {
        try {
          await provider.uninstallHooks();
          console.log('[Pixel Agents] Hooks uninstalled (user toggle)');
        } catch (err) {
          console.error(`[Pixel Agents] ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    };

    // onReloadAssets side effect: re-run the shared loaders (bundled + external
    // dirs) after an external-asset-directory change, then re-broadcast the
    // updated sprites to the requesting client. Mutates the assetCache object in
    // place so already-open sockets (which captured the same reference) and
    // future webviewReady handshakes both observe the new assets. Only
    // characters/pets/furniture can come from external dirs, so only those three
    // are reloaded and re-sent (mirrors the VS Code reload path).
    const onReloadAssets: ReloadAssetsSideEffect = async (send): Promise<void> => {
      const externalDirs = readConfig().externalAssetDirectories;
      const [characters, pets, furniture] = await Promise.all([
        loadAllCharacters(distRoot, externalDirs),
        loadAllPets(distRoot, externalDirs),
        loadAllFurniture(distRoot, externalDirs),
      ]);
      assetCache.characters = characters;
      assetCache.pets = pets;
      assetCache.furniture = furniture;
      if (characters) {
        send({ type: 'characterSpritesLoaded', characters: characters.characters });
      }
      if (pets) {
        send({
          type: 'petSpritesLoaded',
          pets: pets.pets,
          petNames: pets.manifests.map((m) => m.name),
        });
      }
      if (furniture) {
        send({
          type: 'furnitureAssetsLoaded',
          catalog: furniture.catalog,
          sprites: Object.fromEntries(furniture.sprites),
        });
      }
      console.log('[Pixel Agents] Assets reloaded (external directory change)');
    };

    let roleResolver: RoleResolver | undefined;
    let boardWatcher: BoardWatcher | undefined;
    let domainEventRelay: ReturnType<typeof createDomainEventRelay>;
    let clickUpMirror: { dispose(): void } | undefined;
    const refreshProjectBinding = (root: string) => {
      roleResolver?.dispose();
      boardWatcher?.dispose();
      domainEventRelay?.dispose();
      clickUpMirror?.dispose();
      void shutdownPullRequestMonitor(pullRequestMonitor);
      boardSelection = loadBoardSelection(root);
      configureCompanyControl(root, boardSelection);
      store.bindProjectWorkspace(root);
      let executionRegistry: ExecutionRegistry | undefined;
      const registry = () => (executionRegistry ??= new ExecutionRegistry(root));
      runtime.setLaunchedSessions({
        root,
        has: (sessionId) => {
          try {
            return registry().hasSession(sessionId);
          } catch {
            return false; // Without Git or a WorkStore nothing was launched from here.
          }
        },
      });
      // Who each character is (Manager, Analista, DEV, QA...).
      roleResolver = new RoleResolver(
        store,
        2000,
        () => registry().sessionMap(),
        (project, task, session) => executionRegistry?.characterDetail(project, task, session),
        (() => {
          try {
            return loadProjectConfig(root)?.project.id;
          } catch {
            return undefined; // An invalid project.yaml only loses the detail fallback.
          }
        })(),
      );
      roleResolver.start();

      // The company's backlog (docs/backlog/board.json + claims + progress), if any.
      boardWatcher = new BoardWatcher(store, root, Date.now, boardSelection);
      boardWatcher.start();
      // Work domain events of the bound Project: snapshot on connect + live notices (SA-029).
      domainEventRelay = createDomainEventRelay(store, root, boardSelection);
      domainEventRelay?.start();
      pullRequestMonitor = createPullRequestMonitor(boardSelection);
      pullRequestMonitor?.start();
      clickUpMirror = boardSelection.kind === 'project' ? startClickUpMirror(root) : undefined;
    };

    const config = await server.start({
      store,
      runtime,
      embedded: false,
      host: args.host,
      port: args.port,
      staticDir,
      assetCache,
      onSetHooksEnabled,
      onReloadAssets,
      onProjectPrepared: refreshProjectBinding,
    });
    currentConfig = config;

    // Sync runtime refs with persisted settings BEFORE first scan tick. The
    // runtime's single hooksEnabled ref follows the Claude provider until the
    // scanners grow per-provider awareness alongside the Settings UI.
    runtime.hooksEnabled.current = getHooksEnabled(claudeProvider.id);
    runtime.watchAllSessions.current = adapter.getSetting('pixel-agents.watchAllSessions', false);

    // Install hooks on startup if the persisted setting says so — gated on the
    // one-time consent to modify ~/.claude/settings.json.
    if (runtime.hooksEnabled.current) {
      let consent = getHooksConsent(claudeProvider.id) === 'granted';
      if (!consent && (await claudeProvider.areHooksInstalled())) {
        // Our hooks are already installed and already firing — a pre-consent
        // version put them there. Grant and continue with NO prompt: the
        // install below is the 14 -> 12 migration, and it only ever REDUCES
        // scope (it drops UserPromptSubmit and TaskCreated, the two events that
        // forwarded prompt text and were consumed by nothing). Asking would buy
        // this user no protection they do not already have, so they are not
        // asked. A fresh install still is, in full — in the browser UI, when a
        // tokened client connects (clientMessageHandler's webviewReady).
        grantHooksConsent(claudeProvider.id);
        consent = true;
      }
      if (!consent) {
        console.log(
          '[Pixel Agents] Hooks pendientes de aprobación: abre Pixel Agents de forma interactiva y revisa Settings.',
        );
      } else if (copyHookScriptOrReport(packageRoot)) {
        try {
          await claudeProvider.installHooks(`http://127.0.0.1:${config.port}`, config.token);
          console.log('[Pixel Agents] Hooks installed');
        } catch (err) {
          console.error(`[Pixel Agents] ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    } else {
      // Without this line, a persisted hooks-off makes startup skip the entire
      // consent/install flow with zero output — indistinguishable from a bug.
      console.log(
        '[Pixel Agents] Hooks disabled — enable "Instant Detection (Hooks)" in the UI settings to install them.',
      );
    }

    // Start scanning for external sessions (Claude running in user's terminal)
    const dirs = claudeProvider.getSessionDirs?.(cwd);
    if (dirs && dirs[0]) {
      const projectDir = dirs[0];
      console.log(`[Pixel Agents] Scanning project dir: ${projectDir}`);
      runtime.startProjectScan(projectDir);
      runtime.startExternalScanning(projectDir);
      runtime.startStaleCheck();
      watchWorktreeProjectDirs(projectDir, (dir) => {
        console.log(`[Pixel Agents] Scanning worktree project dir: ${dir}`);
        runtime.startProjectScan(dir);
      });
    }

    // Codex sessions started in this workspace (rollouts under ~/.codex/sessions).
    const codexWatcher = new CodexWatcher({
      store,
      workspaceDir: cwd,
      removeAgent: (id) => runtime.removeAgent(id),
    });
    codexWatcher.start();
    console.log(`[Pixel Agents] Watching Codex sessions for: ${cwd}`);

    refreshProjectBinding(companyWorkspaceRoot() ?? cwd);
    // Technical availability of the bound Project's enabled Executors (SA-089).
    startExecutorMonitoring(store, executorProject);

    // Office-scoped evidence; only the process owning HTTP may publish.
    const machineCapacity = new MachineCapacityPublisher(
      store,
      () => {
        const quota = latestBoardMessage()?.quota;
        return { claude: quota?.claude.capacity, codex: quota?.codex.capacity };
      },
      Date.now,
      undefined,
      [process.cwd()],
      () => server.isServerOwner(),
    );
    machineCapacity.start();

    // The public address grants no access. Only interactive human starts receive
    // a one-time link, opened in the browser or printed when --no-open is set.
    const displayHost =
      args.host === '0.0.0.0' || args.host === '::' || args.host === '' ? '127.0.0.1' : args.host;
    const officeUrl = `http://${displayHost.includes(':') ? `[${displayHost}]` : displayHost}:${config.port}/`;
    console.log(`\n  Pixel Agents server running at ${officeUrl}\n`);
    try {
      await presentOfficeAccess(() => server.officeOpenUrl(), args.noOpen);
    } catch {
      console.error('No se pudo abrir Pixel Agents. Para reintentar: pixel-agents open');
    }

    // ── Graceful shutdown ──
    let shuttingDown = false;
    async function shutdown(): Promise<void> {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log('\nShutting down...');
      codexWatcher.dispose();
      roleResolver?.dispose();
      boardWatcher?.dispose();
      domainEventRelay?.dispose();
      clickUpMirror?.dispose();
      try {
        await shutdownPullRequestMonitor(pullRequestMonitor);
      } finally {
        machineCapacity.dispose();
        runtime.dispose();
        server.stop();
      }
      process.exit(0);
    }

    process.on('SIGINT', () => void shutdown());
    process.on('SIGTERM', () => void shutdown());
  } catch (err) {
    await shutdownPullRequestMonitor(pullRequestMonitor);
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

// Only auto-run when this file is executed directly (`node dist/cli.js`), not
// when it's imported for its exports (e.g. `parseArgs` in tests) -- importing
// it unconditionally used to start a real server and install real Claude
// hooks as a side effect of module load.
if (require.main === module) {
  dispatchCli(process.argv.slice(2)).catch((err) => {
    console.error(cliErrorOutput(err));
    process.exit(1);
  });
}
