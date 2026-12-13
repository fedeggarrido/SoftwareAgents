import * as childProcess from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { DOCKER_SANDBOX_DEFAULTS } from '../src/constants.js';
import { runSandboxCommand } from '../src/sandboxCommand.js';

vi.mock('child_process', async (original) => ({
  ...(await original<typeof import('child_process')>()),
  spawnSync: vi.fn(() => ({ status: 0 })),
  execFileSync: vi.fn(() => ''),
}));
vi.mock('os', async (original) => {
  const actual = await original<typeof import('os')>();
  return { ...actual, homedir: () => process.env.HOME ?? actual.homedir() };
});

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'sandbox-command-'));
  vi.stubEnv('HOME', root);
  vi.stubEnv('PIXEL_AGENTS_OPERATOR_TOKEN', 'operator-secret');
  vi.clearAllMocks();
});
afterEach(() => {
  process.exitCode = 0;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(root, { recursive: true, force: true });
});

it.each(['claude', 'codex'])(
  'offers interactive %s login only with a dedicated profile',
  (executor) => {
    runSandboxCommand(['login', executor]);
    const call = vi.mocked(childProcess.spawnSync).mock.calls[0];
    expect(call[0]).toBe('docker');
    expect(call[1]).toContain('-t');
    expect(call[1]).toContain('--read-only');
    expect(call[1]).toContain('1000:1000');
    expect(call[1]).toContain(
      `type=bind,source=${root.replace(/\\/g, '/')}/.pixel-agents/sandbox/${executor}-home,target=/home/agent`,
    );
    expect(call[1]?.join(' ')).not.toContain('operator-secret');
    expect(call[2]?.env?.PIXEL_AGENTS_OPERATOR_TOKEN).toBeUndefined();
    expect(fs.existsSync(path.join(root, '.pixel-agents', 'sandbox', `${executor}-home`))).toBe(
      true,
    );
  },
);

it('builds the bundled Dockerfile with the canonical image name', () => {
  runSandboxCommand(['build']);
  const call = vi.mocked(childProcess.spawnSync).mock.calls[0];
  expect(call[1]).toEqual(expect.arrayContaining(['build', '-t', DOCKER_SANDBOX_DEFAULTS.image]));
  expect(call[1]?.join(' ')).toContain('executor.Dockerfile');
});

it('reports daemon, image and profile initialisation without credentials', () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  runSandboxCommand(['status']);
  expect(JSON.parse(String(log.mock.calls[0][0]))).toEqual({
    reachable: true,
    imagePresent: true,
    profiles: { claude: { initialised: false }, codex: { initialised: false } },
  });
});

it('refuses unknown commands without invoking Docker', () => {
  expect(() => runSandboxCommand(['login', 'other'])).toThrow('Usage:');
  expect(childProcess.spawnSync).not.toHaveBeenCalled();
});
