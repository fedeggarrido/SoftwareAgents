import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { expect, it, vi } from 'vitest';
import { parse } from 'yaml';

import type { AgentSpec } from '../../core/src/agentSpec.js';
import type { ProjectConfig } from '../../core/src/project.js';
import type { Executor } from '../src/executors/executor.js';
import { marketConfig } from '../src/marketConfig.js';
import { marketExecutor } from '../src/marketExecution.js';
import { WorkerLifecycle } from '../src/workerLifecycle.js';
import { openWorkStore } from '../src/workstore/SqliteWorkStore.js';

vi.mock('os', async (original) => ({
  ...(await original<typeof import('os')>()),
  homedir: () => process.env.HOME!,
}));

it.each(['READY', 'RUNNING'] as const)(
  'pending slice %s skips before probing, reserving slots or creating an execution',
  async (status) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'market-executor-'));
    vi.stubEnv('HOME', root);
    vi.stubEnv('USERPROFILE', root);
    execFileSync('git', ['init', root], { windowsHide: true, stdio: 'pipe' });
    const store = await openWorkStore({ repositoryPath: root, projectId: 'test' });
    store.createTask({
      key: 'OPP-001',
      type: 'research',
      status: 'READY',
      agent_role: 'market-analyst',
    });
    store.createTask({
      key: 'SLICE',
      type: 'implementation',
      status: 'READY',
      agent_role: 'developer',
    });
    const lifecycle = new WorkerLifecycle(store, 'OPP-001');
    const slice = new WorkerLifecycle(store, 'SLICE');
    const start = vi.fn<Executor['start']>(() => {
      throw new Error('Must never launch');
    });
    const probe = vi.fn(() => {
      throw new Error('Must never probe');
    });
    try {
      if (status === 'RUNNING') {
        await slice.claim();
        await slice.running(() => {});
      }
      await lifecycle.claim();
      const spec: AgentSpec = parse(
        fs.readFileSync(
          path.resolve(__dirname, '../../agents/templates/market-analyst.yaml'),
          'utf8',
        ),
      );
      const operator = marketConfig({ enabled: true });
      const config: ProjectConfig = {
        project: {
          apiVersion: 'softwareagents.io/v1alpha1',
          kind: 'Project',
          id: 'test',
          name: 'test',
          repo: { remote: 'local', defaultBranch: 'main' },
          brain: { path: '.softwareagents/brain' },
        },
        repoRoot: root,
        paths: { brain: path.join(root, '.softwareagents/brain') },
        operator: { autonomyLevel: 'A1', allowedExecutors: ['claude'], market: operator },
      };
      const executor = marketExecutor(
        { id: 'claude', start },
        config,
        store,
        lifecycle,
        'a'.repeat(40),
        probe,
      );
      const events = [];
      for await (const event of executor.start({
        executionId: 'market-run',
        projectId: 'test',
        taskKey: 'OPP-001',
        role: 'market-analyst',
        prompt: '',
        flags: [],
        agentSpec: spec,
        taskData: {
          task: {},
          market: {
            config: operator,
            request: 'Public question',
            metadata: { confidentiality: 'public' },
          },
        },
        worktreePath: root,
        timeoutMin: 15,
      }).events)
        events.push(event);
      expect(events).toEqual([
        { type: 'admissionSkipped', reason: 'slice_pending' },
        { type: 'finished', exitCode: 0, resultSummary: 'skipped: slice_pending' },
      ]);
      expect(start).not.toHaveBeenCalled();
      expect(probe).not.toHaveBeenCalled();
      expect(store.listExecutions()).toEqual([]);
      expect(fs.existsSync(path.join(root, '.pixel-agents/executor-slots'))).toBe(false);
    } finally {
      await lifecycle.finish('FAILED_RETRYABLE', 'test cleanup');
      if (status === 'RUNNING') await slice.finish('FAILED_RETRYABLE', 'test cleanup');
      store.close();
      vi.unstubAllEnvs();
      fs.rmSync(root, { recursive: true, force: true });
    }
  },
);
