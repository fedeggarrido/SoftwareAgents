import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const home = vi.hoisted(() => ({ dir: '' }));
vi.mock('os', async (original) => {
  const actual = await original<typeof import('os')>();
  return { ...actual, homedir: () => home.dir };
});
vi.mock('child_process', async (original) => {
  const actual = await original<typeof import('child_process')>();
  return { ...actual, execFileSync: vi.fn() };
});

const query = vi.mocked(execFileSync);
const platform = process.platform;

beforeEach(() => {
  vi.resetModules();
  query.mockReset();
  home.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'admission-identity-'));
  Object.defineProperty(process, 'platform', { value: 'win32' });
});
afterEach(() => {
  Object.defineProperty(process, 'platform', { value: platform });
  fs.rmSync(home.dir, { recursive: true, force: true });
});

const timeout = () => {
  throw new Error('ETIMEDOUT');
};

it('admits after one identity query timed out on a loaded host', async () => {
  const { withExecutorAdmission } = await import('../src/executorSlots.js');
  query.mockImplementationOnce(timeout).mockReturnValueOnce('639327786576459856');
  expect(withExecutorAdmission('claude', 'run', (owner) => owner.startIdentity)).toBe(
    '639327786576459856',
  );
  expect(query).toHaveBeenCalledTimes(2);
});

it('still refuses when its identity stays unverifiable', async () => {
  const { withExecutorAdmission } = await import('../src/executorSlots.js');
  query.mockImplementation(timeout);
  const action = vi.fn();
  expect(() => withExecutorAdmission('claude', 'run', action)).toThrow(
    /Cannot verify admission owner/,
  );
  expect(query).toHaveBeenCalledTimes(2);
  expect(action).not.toHaveBeenCalled();
});
