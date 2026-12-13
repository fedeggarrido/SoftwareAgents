import { randomUUID } from 'crypto';

import type { DockerSandboxConfig } from '../../../core/src/project.js';
import { EXECUTOR_PROBE_TIMEOUT_MS } from '../constants.js';
import type { ProbeRunner } from '../executorProbes.js';
import { claudeEffortsFromHelp } from '../modelTiers.js';
import { dockerRunArgs, type DockerSandboxLaunch } from './dockerSandbox.js';
import { runDockerCommand, sandboxProfile } from './sandboxLifecycle.js';

/** Probe the same image and credentials as execution, never the operator's host CLI. */
export function sandboxProbeRunner(
  executor: 'claude' | 'codex',
  config: DockerSandboxConfig,
  run: ProbeRunner,
): ProbeRunner {
  return (_binary, args) => {
    const profile = sandboxProfile(executor);
    return run(
      'docker',
      dockerRunArgs(
        {
          config,
          executor,
          executionId: `probe-${randomUUID()}`,
          worktree: profile,
          profile,
          deadlineAt: Date.now() + EXECUTOR_PROBE_TIMEOUT_MS,
        },
        executor,
        args,
        {},
      ),
    );
  };
}

export function sandboxClaudeEfforts(launch: DockerSandboxLaunch): readonly string[] {
  const args = dockerRunArgs(
    {
      ...launch,
      executionId: `effort-${randomUUID()}`,
      deadlineAt: Date.now() + EXECUTOR_PROBE_TIMEOUT_MS,
    },
    'claude',
    ['--help'],
    {},
  );
  return claudeEffortsFromHelp(runDockerCommand(args));
}
