import { ChildProcess, execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { parseProjects, projectConfigError } from '../src/configPersistence.js';
import { DOCKER_SANDBOX_DEFAULTS, SANDBOX_HOME } from '../src/constants.js';
import { claudeToolContainment } from '../src/executors/agentContainment.js';
import {
  dockerMountPath,
  dockerRunArgs,
  type DockerSandboxLaunch,
  sandboxMount,
} from '../src/executors/dockerSandbox.js';
import { processCancellation } from '../src/executors/processCancellation.js';
import { spawnRegisteredProcess } from '../src/executors/registeredProcess.js';
import {
  projectSandbox,
  recordSandboxLaunch,
  recoverSandboxExecution,
  removeSandboxContainers,
  sandboxGit,
} from '../src/executors/sandboxLifecycle.js';
import {
  prepareSandboxRuntime,
  sandboxContainmentCommand,
  sandboxHostInput,
  stageSandboxImages,
} from '../src/executors/sandboxPaths.js';
import { sandboxConfig } from '../src/sandboxConfig.js';

vi.mock('os', async (original) => {
  const actual = await original<typeof import('os')>();
  return { ...actual, homedir: () => process.env.HOME ?? actual.homedir() };
});
vi.mock('child_process', async (original) => {
  const actual = await original<typeof import('child_process')>();
  return {
    ...actual,
    spawn: vi.fn(() => {
      const child = new actual.ChildProcess();
      Object.defineProperty(child, 'pid', { value: 123 });
      vi.spyOn(child, 'kill').mockReturnValue(true);
      return child;
    }),
  };
});
let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'sandbox-policy-'));
  vi.stubEnv('HOME', root);
});
afterEach(() => {
  vi.unstubAllEnvs();
  fs.rmSync(root, { recursive: true, force: true });
});

const launch: DockerSandboxLaunch = {
  config: { kind: 'docker' },
  executor: 'claude',
  executionId: 'run-123',
  worktree: 'D:\\Tasks\\a space',
  profile: 'D:\\Profiles\\sandbox\\claude-home',
};
describe('Docker sandbox policy', () => {
  it('sets identity, lifecycle labels, resource and privilege limits', () => {
    const args = dockerRunArgs(launch, 'claude', ['-p'], {});
    for (const [flag, value] of [
      ['--user', '1000:1000'],
      ['--name', 'pa-exec-run-123'],
      ['--label', 'pixel-agents.execution=run-123'],
      ['--pids-limit', '256'],
      ['--cpus', '2'],
      ['--memory', '2048m'],
      ['--cap-drop', 'ALL'],
      ['--security-opt', 'no-new-privileges'],
      ['--network', 'bridge'],
    ])
      expect(args[args.indexOf(flag) + 1]).toBe(value);
    expect(args).toContain('--read-only');
    expect(args).toContain('--tmpfs');
    expect(args).toContain('--rm');
    expect(args).toContain('/usr/bin/timeout');
    expect(args).toContain('--signal=KILL');
    expect(args).toContain('900s');
    expect(args.join(' ')).not.toMatch(/docker\.sock|docker_engine/);
    expect(args).toContain('type=bind,source=D:/Tasks/a space,target=/work');
    expect(args).toContain(`HOME=${SANDBOX_HOME}`);
  });
  it.each([
    '/var/run/docker.sock',
    '/run/podman/podman.sock',
    '\\\\.\\pipe\\docker_engine',
    '/tmp/custom.sock',
  ])('rejects socket/pipe source and target %s', (socket) => {
    expect(() => sandboxMount({ source: socket, target: '/work' }, false)).toThrow();
    expect(() => sandboxMount({ source: '/work', target: socket }, true)).toThrow();
  });
  it('scrubs operator token, API keys, unrelated secrets and host config paths', () => {
    const args = dockerRunArgs(launch, 'claude', [], {
      LANG: 'es_ES.UTF-8',
      PIXEL_AGENTS_OPERATOR_TOKEN: 'operator-secret',
      pixel_agents_operator_token: 'case-secret',
      AWS_SECRET_ACCESS_KEY: 'aws-secret',
      ANTHROPIC_API_KEY: 'api-secret',
      CLAUDE_CONFIG_DIR: '/host/.claude',
    }).join(' ');
    expect(args).toContain('LANG=es_ES.UTF-8');
    expect(args).not.toMatch(/secret|\/host\/\.claude/);
  });
  it('supports no network and rejects ambiguous mount paths and execution names', () => {
    expect(
      dockerRunArgs({ ...launch, config: { kind: 'docker', network: 'none' } }, 'true', [], {}),
    ).toContain('none');
    expect(dockerMountPath('C:\\work\\task')).toBe('C:/work/task');
    expect(() => dockerMountPath('relative')).toThrow();
    expect(() => dockerMountPath('/work,readonly')).toThrow();
    expect(() => dockerRunArgs({ ...launch, executionId: '../x' }, 'true', [], {})).toThrow();
  });
  it('removes stale containers by label and deterministic name through an injected runner', () => {
    const run = vi.fn((args: string[]) =>
      args[0] === 'ps' ? (args.includes('-aq') ? 'abc123\ndef456\n' : 'pa-exec-run-123') : '',
    );
    removeSandboxContainers('run-123', run);
    expect(run).toHaveBeenCalledWith(['rm', '-f', 'abc123']);
    expect(run).toHaveBeenCalledWith(['rm', '-f', 'def456']);
    expect(run).toHaveBeenCalledWith(['rm', '-f', 'pa-exec-run-123']);
    expect(() =>
      removeSandboxContainers('run-123', () => {
        throw new Error('offline');
      }),
    ).toThrow('offline');
  });
  it('cancels the container through an injected runner as well as its client', () => {
    const run = vi.fn((args: string[]) =>
      args[0] === 'ps' && args.includes('-aq') ? 'abc123' : '',
    );
    const child: ChildProcess = spawnRegisteredProcess(
      'claude',
      [],
      root,
      undefined,
      undefined,
      undefined,
      'inherit',
      { ...launch, worktree: root, profile: root },
      run,
    );
    // This test checks the container command independently of native process termination.
    const kill = vi.spyOn(process, 'kill').mockReturnValue(true);
    try {
      processCancellation(() => child).cancel();
    } finally {
      kill.mockRestore();
    }
    expect(run).toHaveBeenCalledWith(['rm', '-f', 'abc123']);
  });
  it('recovers a journalled container after operator config was removed', () => {
    recordSandboxLaunch('stale');
    const run = vi.fn((args: string[]) =>
      args[0] === 'ps' && args.includes('-aq') ? 'abc123' : '',
    );
    recoverSandboxExecution('stale', run);
    expect(run).toHaveBeenCalledWith(['rm', '-f', 'abc123']);
  });
  it('still removes a container when its client has already exited, without reopening its PID', () => {
    const run = vi.fn((args: string[]) =>
      args[0] === 'ps' && args.includes('-aq') ? 'abc123' : '',
    );
    const child = spawnRegisteredProcess(
      'claude',
      [],
      root,
      undefined,
      undefined,
      undefined,
      'inherit',
      { ...launch, worktree: root, profile: root },
      run,
    );
    Object.defineProperty(child, 'exitCode', { value: 1 });
    const kill = vi.spyOn(process, 'kill');
    try {
      processCancellation(() => child).cancel();
    } finally {
      kill.mockRestore();
    }
    expect(run).toHaveBeenCalledWith(['rm', '-f', 'abc123']);
    expect(child.kill).not.toHaveBeenCalled();
  });
  it('maps container writes back to host containment without weakening protected paths', () => {
    expect(
      claudeToolContainment('Write', sandboxHostInput({ file_path: '/work/src/a.ts' }, root), root),
    ).toEqual({ allowed: true });
    expect(
      claudeToolContainment(
        'Write',
        sandboxHostInput({ file_path: '/work/.git/config' }, root),
        root,
      ),
    ).toMatchObject({ allowed: false, rule: 'protected_write' });
    expect(
      claudeToolContainment('Write', sandboxHostInput({ file_path: '/etc/passwd' }, root), root),
    ).toMatchObject({ allowed: false, rule: 'outside_worktree' });
  });
  it('writes container context and mounts runtime/hooks read-only', () => {
    const directory = path.join(root, 'runtime');
    fs.mkdirSync(directory);
    const sandbox = { ...launch, worktree: root, profile: root };
    prepareSandboxRuntime(sandbox, directory, {
      script: path.join(root, 'hooks', 'containment-hook.js'),
      context: {
        worktreeRoot: root,
        projectId: 'test',
        taskKey: 'SA-058',
        executionId: 'run-123',
        executor: 'claude',
      },
    });
    expect(
      JSON.parse(fs.readFileSync(path.join(directory, 'containment.json'), 'utf8')).worktreeRoot,
    ).toBe('/work');
    expect(sandboxContainmentCommand('containment-hook.js')).toBe(
      'node "/opt/pixel-agents/hooks/containment-hook.js" "/opt/pixel-agents/runtime/containment.json"',
    );
    const mounts = dockerRunArgs(sandbox, 'claude', [], {}).filter((arg) =>
      arg.startsWith('type=bind'),
    );
    expect(mounts.filter((mount) => mount.endsWith(',readonly'))).toHaveLength(2);
  });

  it('stages only the named regular PNGs into the read-only runtime directory', () => {
    const review = path.join(root, 'review');
    const runtime = path.join(root, 'staged');
    for (const dir of [review, runtime]) fs.mkdirSync(dir);
    fs.writeFileSync(path.join(review, 'office.png'), 'png');
    fs.writeFileSync(path.join(review, 'private.json'), '{}');
    fs.mkdirSync(path.join(review, 'folder.png'));
    stageSandboxImages([path.join(review, 'office.png')], runtime);
    expect(fs.readdirSync(runtime)).toEqual(['office.png']);
    for (const refused of ['private.json', 'folder.png', 'office.png'])
      expect(() => stageSandboxImages([path.join(review, refused)], runtime)).toThrow();
  });
  it('writes Brain research paths with POSIX separators for the Linux hook', () => {
    const directory = path.join(root, 'runtime-research');
    fs.mkdirSync(directory);
    prepareSandboxRuntime({ ...launch, worktree: root, profile: root }, directory, {
      script: path.join(root, 'hooks', 'containment-hook.js'),
      context: {
        worktreeRoot: root,
        projectId: 'test',
        taskKey: 'SA-058',
        executionId: 'run-123',
        executor: 'claude',
        research: {
          web: true,
          brainPaths: ['.softwareagents\\brain\\RULES.md'],
          maxWebCalls: 3,
          webAllowlist: [],
          counterFile: path.join(root, 'counter'),
          deadline: Date.now() + 60_000,
        },
      },
    });
    const written = JSON.parse(fs.readFileSync(path.join(directory, 'containment.json'), 'utf8'));
    expect(written.research.brainPaths).toEqual(['.softwareagents/brain/RULES.md']);
  });

  it('computes the wall-time limit at launch and rejects an expired deadline', () => {
    const now = Date.now();
    const spy = vi.spyOn(Date, 'now').mockReturnValue(now + 30_000);
    try {
      const args = dockerRunArgs({ ...launch, deadlineAt: now + 60_000 }, 'claude', [], {});
      expect(args).toContain('30s');
      expect(() =>
        dockerRunArgs({ ...launch, deadlineAt: now + 10_000 }, 'claude', [], {}),
      ).toThrow(/wall-time/);
    } finally {
      spy.mockRestore();
    }
  });
  it('fails closed on unreadable operator configuration', () => {
    fs.mkdirSync(path.join(root, '.pixel-agents'));
    fs.writeFileSync(path.join(root, '.pixel-agents', 'config.json'), '{broken');
    expect(() => projectSandbox('project', 'claude', 'run-123', root)).toThrow();
  });
});

describe('sandbox git metadata', () => {
  it('mounts a linked worktree repository read-only and points git at it', () => {
    const repo = path.join(root, 'repo');
    fs.mkdirSync(repo);
    execFileSync('git', ['init', '-q', repo]);
    execFileSync('git', ['-C', repo, 'commit', '-q', '--allow-empty', '-m', 'init'], {
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: 't',
        GIT_AUTHOR_EMAIL: 't@t',
        GIT_COMMITTER_NAME: 't',
        GIT_COMMITTER_EMAIL: 't@t',
      },
    });
    const worktree = path.join(root, 'wt');
    execFileSync('git', ['-C', repo, 'worktree', 'add', '-q', worktree]);
    const git = sandboxGit(worktree);
    expect(git).toEqual({
      commonDir: fs.realpathSync(path.join(repo, '.git')),
      worktreeGitDir: 'worktrees/wt',
    });
    const args = dockerRunArgs({ ...launch, git }, 'claude', [], {});
    expect(args.find((arg) => arg.includes('target=/opt/pixel-agents/repo.git'))).toMatch(
      /,readonly$/,
    );
    expect(args).toContain('GIT_DIR=/opt/pixel-agents/repo.git/worktrees/wt');
    expect(args).toContain('GIT_WORK_TREE=/work');
    expect(sandboxGit(path.join(root, 'no-git'))).toBeUndefined();
  });

  it('rejects a gitdir that escapes its repository', () => {
    expect(() =>
      dockerRunArgs(
        { ...launch, git: { commonDir: root, worktreeGitDir: '../other' } },
        'claude',
        [],
        {},
      ),
    ).toThrow(/escapes/);
  });
});

describe('sandbox operator config', () => {
  it('keeps absent configuration local and supplies validated defaults', () => {
    const base = { autonomyLevel: 'A0', allowedExecutors: ['claude'] };
    expect(parseProjects({ test: base }).test.sandbox).toBeUndefined();
    expect(parseProjects({ test: { ...base, sandbox: { kind: 'docker' } } }).test.sandbox).toEqual(
      DOCKER_SANDBOX_DEFAULTS,
    );
  });
  it.each([
    { kind: 'podman' },
    { kind: 'docker', cpus: 0 },
    { kind: 'docker', memoryMb: -1 },
    { kind: 'docker', pidsLimit: 1.5 },
    { kind: 'docker', network: 'host' },
    { kind: 'docker', mounts: ['/var/run/docker.sock'] },
    { kind: 'docker', image: '--privileged' },
  ])('rejects unsafe configuration %j without falling back locally', (sandbox) => {
    const projects = parseProjects({
      test: { autonomyLevel: 'A0', allowedExecutors: ['claude'], sandbox },
    });
    expect(projects.test).toBeUndefined();
    expect(projectConfigError(projects, 'test')).toBeDefined();
  });
  it('validates direct builder inputs too', () => {
    expect(() => sandboxConfig({ kind: 'docker', cpus: Infinity })).toThrow();
  });
});

let dockerAvailable = false;
try {
  execFileSync('docker', ['image', 'inspect', DOCKER_SANDBOX_DEFAULTS.image], {
    stdio: 'ignore',
    timeout: 5000,
  });
  dockerAvailable = true;
} catch {
  /* Optional real Docker/image; unit tests never require it. */
}
it.skipIf(!dockerAvailable)(
  'runs uid 1000 with read-only root and no engine socket in the built image',
  () => {
    const output = execFileSync(
      'docker',
      dockerRunArgs(
        { ...launch, worktree: root, profile: root, config: { kind: 'docker', network: 'none' } },
        'node',
        [
          '-e',
          "const fs=require('fs');if(process.getuid()!==1000)process.exit(1);if(fs.existsSync('/var/run/docker.sock'))process.exit(2);const root=fs.readFileSync('/proc/mounts','utf8').split('\\n').map(l=>l.split(' ')).find(l=>l[1]==='/');if(!root||!root[3].split(',').includes('ro'))process.exit(3);try{fs.writeFileSync('/etc/pa-test','x');process.exit(4)}catch(e){if(e.code!=='EROFS'&&e.code!=='EACCES')throw e}console.log('contained')",
        ],
        {},
      ),
      { encoding: 'utf8', timeout: 30_000 },
    );
    expect(output.trim()).toBe('contained');
  },
);
