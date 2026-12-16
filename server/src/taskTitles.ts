import type { DatabaseSync } from 'node:sqlite';

import type { TaskTitles } from '../../core/src/messages.js';
import { companyWorkspaceRoot } from './companyControl.js';
import { loadProjectConfig } from './projectConfig.js';
import { openReadOnlyWorkStore } from './workstore/readOnlyWorkStore.js';

/** Declared titles for the operator only: the board every viewer receives shows Task keys. */
export function handleTaskTitlesMessage(
  msg: Record<string, unknown>,
  send: (message: Record<string, unknown>) => void,
  privileged: boolean,
): void {
  const { projectId, requestId } = msg;
  if (typeof projectId !== 'string' || typeof requestId !== 'string') return;
  const reply = (result: Pick<TaskTitles, 'titles' | 'errorCode'>) =>
    send({ type: 'taskTitles', projectId, requestId, ...result } satisfies TaskTitles);
  if (!privileged) return reply({ titles: [], errorCode: 'denied' });
  let db: DatabaseSync | undefined;
  try {
    const root = companyWorkspaceRoot();
    const config = root && loadProjectConfig(root);
    if (!config || config.project.id !== projectId)
      return reply({ titles: [], errorCode: 'unknown_project' });
    db = openReadOnlyWorkStore(config.repoRoot);
    const rows = db
      .prepare(
        "SELECT key, json_extract(declaration, '$.title') AS title FROM tasks WHERE project_id = ? AND json_type(declaration, '$.title') = 'text' ORDER BY key",
      )
      .all(projectId);
    reply({
      titles: rows.map((row) => ({ key: String(row.key), title: String(row.title) })),
      errorCode: null,
    });
  } catch {
    reply({ titles: [], errorCode: 'unavailable' });
  } finally {
    db?.close();
  }
}
