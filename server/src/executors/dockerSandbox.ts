import type { DockerSandboxConfig } from '../../../core/src/project.js';
import {
  SANDBOX_ENV_ALLOWLIST,
  SANDBOX_GIT,
  SANDBOX_HOME,
  SANDBOX_HOOKS,
  SANDBOX_LABEL,
  SANDBOX_NAME_PREFIX,
  SANDBOX_RUNTIME,
  SANDBOX_TIMEOUT_BINARY,
  SANDBOX_TMPFS,
  SANDBOX_USER,
  SANDBOX_WALL_TIMEOUT_MS,
  SANDBOX_WORK,
  USAGE_BUDGET_SECOND_MS,
} from '../constants.js';
import { withoutOperatorToken } from '../featureIngress.js';
import { sandboxConfig } from '../sandboxConfig.js';

export interface SandboxMount {
  source: string;
  target: string;
}
/** Host git common dir and the worktree's gitdir relative to it (POSIX separators). */
export interface SandboxGit {
  commonDir: string;
  worktreeGitDir: string;
}
export interface DockerSandboxLaunch {
  config: DockerSandboxConfig;
  executor: 'claude' | 'codex';
  executionId: string;
  worktree: string;
  profile: string;
  runtime?: string;
  hooks?: string;
  git?: SandboxGit;
  /** Absolute epoch ms; the remaining wall time is computed when the container is launched. */
  deadlineAt?: number;
}

export function sandboxContainerName(id: string): string {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(id)) throw new Error('Invalid sandbox execution id');
  return SANDBOX_NAME_PREFIX + id;
}

/** Docker Desktop accepts drive:/path; preserve drive letters and spaces without shell quoting. */
export function dockerMountPath(value: string): string {
  const portable = value.replace(/\\/g, '/');
  if (!/^(?:[a-zA-Z]:\/|\/)/.test(portable) || /[\0\r\n,]/.test(portable))
    throw new Error('Sandbox mount requires an absolute, unambiguous path');
  return portable;
}

export function sandboxMount(mount: SandboxMount, readonly: boolean): string[] {
  for (const value of [mount.source, mount.target]) {
    const portable = value.replace(/\\/g, '/').toLowerCase();
    if (
      /(?:docker|podman|containerd|cri)[^/]*(?:\.sock|_engine)|\/pipe\/|\.sock(?:\/|$)/.test(
        portable,
      )
    )
      throw new Error('Container engine sockets and named pipes are forbidden');
  }
  return [
    '--mount',
    `type=bind,source=${dockerMountPath(mount.source)},target=${dockerMountPath(mount.target)}${readonly ? ',readonly' : ''}`,
  ];
}

/** An explicit allowlist, after the common token scrubber. No API keys or host config paths. */
export function sandboxEnvironment(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(withoutOperatorToken(env)).filter(
      ([key, value]) => SANDBOX_ENV_ALLOWLIST.includes(key) && value !== undefined,
    ),
  );
}

/** Pure argv construction; never evaluates a shell command or accepts arbitrary Docker flags. */
export function dockerRunArgs(
  launch: DockerSandboxLaunch,
  binary: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
): string[] {
  const config = sandboxConfig(launch.config);
  const timeoutMs = Math.min(SANDBOX_WALL_TIMEOUT_MS, (launch.deadlineAt ?? Infinity) - Date.now());
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0)
    throw new Error('Invalid sandbox wall-time limit');
  return [
    'run',
    '--rm',
    '-i',
    '--name',
    sandboxContainerName(launch.executionId),
    '--label',
    `${SANDBOX_LABEL}=${launch.executionId}`,
    '--user',
    SANDBOX_USER,
    '--read-only',
    '--tmpfs',
    SANDBOX_TMPFS,
    '--cap-drop',
    'ALL',
    '--security-opt',
    'no-new-privileges',
    '--pids-limit',
    String(config.pidsLimit),
    '--cpus',
    String(config.cpus),
    '--memory',
    `${config.memoryMb}m`,
    '--network',
    config.network === 'default' ? 'bridge' : 'none',
    ...sandboxMount({ source: launch.worktree, target: SANDBOX_WORK }, false),
    '-w',
    SANDBOX_WORK,
    ...sandboxMount({ source: launch.profile, target: SANDBOX_HOME }, false),
    ...(launch.runtime
      ? sandboxMount({ source: launch.runtime, target: SANDBOX_RUNTIME }, true)
      : []),
    ...(launch.hooks ? sandboxMount({ source: launch.hooks, target: SANDBOX_HOOKS }, true) : []),
    ...(launch.git ? sandboxGitArgs(launch.git) : []),
    '-e',
    `HOME=${SANDBOX_HOME}`,
    ...(launch.executor === 'codex' ? ['-e', `CODEX_HOME=${SANDBOX_HOME}/.codex`] : []),
    ...Object.entries(sandboxEnvironment(env)).flatMap(([key, value]) => ['-e', `${key}=${value}`]),
    '--entrypoint',
    SANDBOX_TIMEOUT_BINARY,
    config.image,
    '--signal=KILL',
    `${Math.max(1, Math.ceil(timeoutMs / USAGE_BUDGET_SECOND_MS))}s`,
    binary,
    ...args,
  ];
}

/** The worktree `.git` file names a host path; point git at the read-only mount instead. */
function sandboxGitArgs(git: SandboxGit): string[] {
  if (/(^|\/)\.\.(\/|$)/.test(git.worktreeGitDir))
    throw new Error('Sandbox gitdir escapes its repository');
  return [
    ...sandboxMount({ source: git.commonDir, target: SANDBOX_GIT }, true),
    '-e',
    `GIT_DIR=${[SANDBOX_GIT, git.worktreeGitDir].filter(Boolean).join('/')}`,
    '-e',
    `GIT_WORK_TREE=${SANDBOX_WORK}`,
    // Owner uid differs inside the container; trust only this mount, without writing config.
    '-e',
    'GIT_CONFIG_COUNT=1',
    '-e',
    'GIT_CONFIG_KEY_0=safe.directory',
    '-e',
    `GIT_CONFIG_VALUE_0=${SANDBOX_GIT}`,
  ];
}
