import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { expect, it } from 'vitest';

import { ExecutionRegistry } from '../src/executors/executionRegistry.js';
import { openWorkStore } from '../src/workstore/SqliteWorkStore.js';

it('names a Session after its own role, not after the role of the Task it reviews', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'execution-role-'));
  try {
    execFileSync('git', ['init', root], { windowsHide: true, stdio: 'pipe' });
    const store = await openWorkStore({ repositoryPath: root, projectId: 'fixture' });
    store.createTask({ key: 'T1', type: 'code', agent_role: 'developer' });
    await store.createExecution({
      key: 'run-1',
      task_key: 'T1',
      agent_template_version: '1',
      agent_role: 'reviewer',
      executor: 'claude',
      model_id: 'model',
      session_id: 'review-session',
      pid: null,
      started_at: new Date().toISOString(),
      system_prompt_hash: 'fixture',
      project_brain_sha: 'fixture',
      task_version: 1,
      tool_policy_version: 'fixture',
    });
    expect(new ExecutionRegistry(root).sessionMap().get('review-session')?.role).toBe('reviewer');
    store.close();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
