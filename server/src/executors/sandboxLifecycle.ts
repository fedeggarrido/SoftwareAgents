import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { parseProjects, projectConfigError, readRawConfig } from '../configPersistence.js';
import {
  LAYOUT_FILE_DIR,
  SANDBOX_COMMAND_TIMEOUT_MS,
  SANDBOX_DIRECTORY,
  SANDBOX_LABEL,
  SANDBOX_RUNS_DIRECTORY,
  SANDBOX_WORK,
} from '../constants.js';
import { withoutOperatorToken } from '../featureIngress.js';
import {
  type DockerSandboxLaunch,
  sandboxContainerName,
  type SandboxGit,
  sandboxMount,
} from './dockerSandbox.js';

export type DockerCommandRunner = (args: string[]) => string;
export const runDockerCommand: DockerCommandRunner = (args) =>
  execFileSync('docker', args, {
    env: withoutOperatorToken(process.env),
    encoding: 'utf8',
    windowsHide: true,
    timeout: SANDBOX_COMMAND_TIMEOUT_MS,
  });

export function sandboxProfile(executor: 'claude' | 'codex'): string {
  const profile = path.join(os.homedir(), LAYOUT_FILE_DIR, SANDBOX_DIRECTORY, `${executor}-home`);
  for (const directory of [path.dirname(profile), profile]) {
    if (fs.lstatSync(directory, { throwIfNoEntry: false })?.isSymbolicLink())
      throw new Error('Sandbox profiles must not be links to host profiles');
  }
  return profile;
}

function launchMarker(id: string): string {
  return path.join(
    os.homedir(),
    LAYOUT_FILE_DIR,
    SANDBOX_DIRECTORY,
    SANDBOX_RUNS_DIRECTORY,
    sandboxContainerName(id),
  );
}

/** Durable before spawn, retained until daemon-confirmed closure. Config removal cannot
 * make recovery forget that an execution may own a container. */
export function recordSandboxLaunch(id: string): void {
  const marker = launchMarker(id);
  fs.mkdirSync(path.dirname(marker), { recursive: true, mode: 0o700 });
  const fd = fs.openSync(marker, 'w', 0o600);
  try {
    fs.writeFileSync(fd, id);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

export function forgetSandboxLaunch(id: string): void {
  fs.rmSync(launchMarker(id), { force: true });
}

export function projectSandbox(
  projectId: string,
  executor: 'claude' | 'codex',
  executionId: string,
  worktree: string,
  deadlineAt?: number,
): DockerSandboxLaunch | undefined {
  const projects = parseProjects(readRawConfig()?.projects);
  const error = projectConfigError(projects, projectId);
  if (error) throw error;
  const config = projects[projectId]?.sandbox;
  if (!config) return undefined;
  const profile = sandboxProfile(executor);
  if (!fs.statSync(profile, { throwIfNoEntry: false })?.isDirectory())
    throw new Error(`Sandbox profile missing: run pixel-agents sandbox login ${executor}`);
  return {
    config,
    executor,
    executionId,
    worktree,
    profile,
    deadlineAt,
    git: sandboxGit(worktree),
  };
}

/** Query labels as well as the deterministic name. Absence is success; daemon errors are not. */
export function removeSandboxContainers(
  id: string,
  run: DockerCommandRunner = runDockerCommand,
): void {
  const name = sandboxContainerName(id);
  const containers = run(['ps', '-aq', '--filter', `label=${SANDBOX_LABEL}=${id}`])
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  for (const container of containers) {
    if (!/^[a-f0-9]+$/i.test(container)) throw new Error('Invalid Docker container identity');
    run(['rm', '-f', container]);
  }
  // Name inspection prevents treating a failed rm (daemon unavailable) as proven closure.
  const names = run(['ps', '-a', '--format', '{{.Names}}', '--filter', `name=^/${name}$`]).trim();
  if (names) run(['rm', '-f', name]);
}

/** Durable markers survive config changes; local runs never need Docker or config reads. */
export function recoverSandboxExecution(
  id: string,
  run: DockerCommandRunner = runDockerCommand,
): void {
  if (fs.existsSync(launchMarker(id))) removeSandboxContainers(id, run);
}

/** Resolve links and require directory mounts, including sockets with unconventional names. */
export function assertSandboxSources(launch: DockerSandboxLaunch): void {
  for (const source of [launch.worktree, launch.profile, launch.runtime, launch.hooks]) {
    if (source === undefined) continue;
    const resolved = fs.realpathSync.native(source);
    sandboxMount({ source: resolved, target: SANDBOX_WORK }, true);
    if (!fs.statSync(resolved).isDirectory()) throw new Error('Sandbox mounts must be directories');
  }
}

/** Resolve a linked worktree (`.git` file + commondir) or a plain checkout; absent means no git. */
export function sandboxGit(worktree: string): SandboxGit | undefined {
  const dotGit = path.join(worktree, '.git');
  const stat = fs.statSync(dotGit, { throwIfNoEntry: false });
  if (!stat) return undefined;
  if (stat.isDirectory()) return { commonDir: dotGit, worktreeGitDir: '' };
  const gitDir = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(dotGit, 'utf8'))?.[1]?.trim();
  if (!gitDir) throw new Error('Sandbox worktree has an unreadable .git file');
  const absoluteGitDir = path.resolve(worktree, gitDir);
  const commonDir = path.resolve(
    absoluteGitDir,
    fs.readFileSync(path.join(absoluteGitDir, 'commondir'), 'utf8').trim(),
  );
  const relative = path.relative(commonDir, absoluteGitDir);
  if (relative.startsWith('..') || path.isAbsolute(relative))
    throw new Error('Sandbox gitdir lies outside its common repository');
  return { commonDir, worktreeGitDir: relative.split(path.sep).join('/') };
}
