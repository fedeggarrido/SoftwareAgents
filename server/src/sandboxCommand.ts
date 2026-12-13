import { spawnSync } from 'child_process';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

import { DOCKER_SANDBOX_DEFAULTS } from './constants.js';
import { dockerRunArgs } from './executors/dockerSandbox.js';
import { runDockerCommand, sandboxProfile } from './executors/sandboxLifecycle.js';
import { withoutOperatorToken } from './featureIngress.js';

export function runSandboxCommand(argv: string[]): void {
  if (argv[0] === 'status' && argv.length === 1) {
    let reachable = false,
      imagePresent = false;
    try {
      runDockerCommand(['info', '--format', '{{.ServerVersion}}']);
      reachable = true;
    } catch {
      /* Report availability without exposing Docker diagnostics or host paths. */
    }
    if (reachable) {
      try {
        runDockerCommand(['image', 'inspect', DOCKER_SANDBOX_DEFAULTS.image]);
        imagePresent = true;
      } catch {
        /* Image has not been built. */
      }
    }
    const profiles = Object.fromEntries(
      (['claude', 'codex'] satisfies ('claude' | 'codex')[]).map((kind) => [
        kind,
        { initialised: fs.existsSync(path.join(sandboxProfile(kind), `.${kind}`)) },
      ]),
    );
    console.log(JSON.stringify({ reachable, imagePresent, profiles }, null, 2));
    return;
  }
  if (argv[0] === 'build' && argv.length === 1) {
    const root = fs.existsSync(path.join(__dirname, '../docker/executor.Dockerfile'))
      ? path.resolve(__dirname, '..')
      : path.resolve(__dirname, '../..');
    const result = spawnSync(
      'docker',
      [
        'build',
        '-t',
        DOCKER_SANDBOX_DEFAULTS.image,
        '-f',
        path.join(root, 'docker/executor.Dockerfile'),
        path.join(root, 'docker'),
      ],
      {
        stdio: 'inherit',
        env: withoutOperatorToken(process.env),
        windowsHide: true,
      },
    );
    if (result.error) throw new Error('Docker build could not start');
    process.exitCode = result.status ?? 1;
    return;
  }
  if (argv[0] === 'login' && argv.length === 2 && (argv[1] === 'claude' || argv[1] === 'codex')) {
    const kind = argv[1],
      profile = sandboxProfile(kind);
    fs.mkdirSync(profile, { recursive: true, mode: 0o700 });
    const args = dockerRunArgs(
      {
        config: DOCKER_SANDBOX_DEFAULTS,
        executor: kind,
        executionId: `login-${randomUUID()}`,
        worktree: profile,
        profile,
      },
      kind,
      kind === 'claude' ? ['auth', 'login'] : ['login', '--device-auth'],
      {},
    );
    args.splice(1, 0, '-t');
    const result = spawnSync('docker', args, {
      stdio: 'inherit',
      env: withoutOperatorToken(process.env),
      windowsHide: true,
    });
    if (result.error) throw new Error('Docker login could not start');
    process.exitCode = result.status ?? 1;
    return;
  }
  throw new Error('Usage: pixel-agents sandbox build | status | login <claude|codex>');
}
