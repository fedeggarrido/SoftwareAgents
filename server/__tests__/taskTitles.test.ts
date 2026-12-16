import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { ProjectConfig } from '../../core/src/project.js';
import { companyWorkspaceRoot } from '../src/companyControl.js';
import { loadProjectConfig } from '../src/projectConfig.js';
import { handleTaskTitlesMessage } from '../src/taskTitles.js';
import { openWorkStore } from '../src/workstore/SqliteWorkStore.js';

vi.mock('../src/companyControl.js', () => ({ companyWorkspaceRoot: vi.fn() }));
vi.mock('../src/projectConfig.js', () => ({ loadProjectConfig: vi.fn() }));

let root: string;
beforeEach(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'task-titles-'));
  execFileSync('git', ['init', root], { windowsHide: true, stdio: 'pipe' });
  const store = await openWorkStore({ repositoryPath: root, projectId: 'pedidos' });
  store.createTask({ key: 'T1', type: 'code' });
  store.createTask({ key: 'T2', type: 'code' });
  store.close();
  const db = new DatabaseSync(path.join(root, '.git/softwareagents/work.sqlite3'));
  db.prepare("UPDATE tasks SET declaration = ? WHERE key = 'T1'").run(
    JSON.stringify({ title: 'Exportar pedidos', description: 'private prompt' }),
  );
  db.exec(
    "INSERT INTO features(project_id,key,doc_path,git_sha,status,title) VALUES ('pedidos','FEAT-001','spec.md','sha','approved','Recibos'), ('pedidos','FEAT-002','spec.md','sha','approved',NULL)",
  );
  db.close();
  const config: ProjectConfig = {
    repoRoot: root,
    paths: { brain: path.join(root, 'brain') },
    project: {
      apiVersion: 'softwareagents.io/v1alpha1',
      kind: 'Project',
      id: 'pedidos',
      name: 'Pedidos',
      repo: { remote: 'local', defaultBranch: 'main' },
      brain: { path: 'brain' },
    },
    operator: { autonomyLevel: 'A0', allowedExecutors: [] },
  };
  vi.mocked(companyWorkspaceRoot).mockReturnValue(root);
  vi.mocked(loadProjectConfig).mockReturnValue(config);
});
afterEach(() => {
  vi.clearAllMocks();
  fs.rmSync(root, { recursive: true, force: true });
});

function ask(projectId: string, privileged: boolean): unknown {
  const send = vi.fn<(message: Record<string, unknown>) => void>();
  handleTaskTitlesMessage(
    { type: 'requestTaskTitles', projectId, requestId: 'r' },
    send,
    privileged,
  );
  return send.mock.calls[0][0];
}

it('tells the operator the declared titles and nothing else of the declaration', () => {
  const reply = ask('pedidos', true);
  expect(reply).toMatchObject({
    titles: [
      { key: 'FEAT-001', title: 'Recibos' },
      { key: 'T1', title: 'Exportar pedidos' },
    ],
    errorCode: null,
  });
  expect(JSON.stringify(reply)).not.toContain('private prompt');
});

it('denies a viewer before touching the Project, and another Project', () => {
  expect(ask('pedidos', false)).toMatchObject({ titles: [], errorCode: 'denied' });
  expect(loadProjectConfig).not.toHaveBeenCalled();
  expect(ask('otro', true)).toMatchObject({ titles: [], errorCode: 'unknown_project' });
});
