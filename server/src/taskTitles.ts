import type { DatabaseSync } from 'node:sqlite';

import type { TaskTitle, TaskTitles } from '../../core/src/messages.js';
import type { ProjectConfig } from '../../core/src/project.js';
import { companyWorkspaceRoot } from './companyControl.js';
import { MARKET_ROLE, PROPOSAL_TITLE_CACHE_MAX } from './constants.js';
import { readOpportunityBrief } from './opportunityContext.js';
import { proposalTitle } from './opportunityProposal.js';
import { loadProjectConfig } from './projectConfig.js';
import { openReadOnlyWorkStore } from './workstore/readOnlyWorkStore.js';

/** A commit never changes, so each proposal is read from Git once. Oldest entries leave first. */
const readTitles = new Map<string, string>();

function committedTitle(config: ProjectConfig, key: string, sha: string): string {
  const id = `${config.project.id}/${key}@${sha}`;
  const known = readTitles.get(id);
  if (known !== undefined) return known;
  const title = proposalTitle(readOpportunityBrief(config, key, sha));
  const [oldest] = readTitles.keys();
  if (readTitles.size >= PROPOSAL_TITLE_CACHE_MAX && oldest !== undefined)
    readTitles.delete(oldest);
  readTitles.set(id, title);
  return title;
}

function proposalTitles(db: DatabaseSync, config: ProjectConfig): TaskTitle[] {
  return db
    .prepare(
      "SELECT key, json_extract(review_ref, '$.sha') AS sha FROM tasks WHERE project_id = ? AND agent_role = ? AND json_type(review_ref, '$.sha') = 'text' ORDER BY key",
    )
    .all(config.project.id, MARKET_ROLE)
    .flatMap((row) => {
      const key = String(row.key);
      try {
        return [{ key, title: committedTitle(config, key, String(row.sha)) }];
      } catch {
        // One unreadable document keeps its generic title; opening it reports the failure.
        return [];
      }
    });
}

/** Declared Task and feature titles for the operator only: the board every viewer receives shows Task keys. */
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
        `SELECT key, json_extract(declaration, '$.title') AS title FROM tasks
         WHERE project_id = ? AND json_type(declaration, '$.title') = 'text'
         UNION ALL SELECT key, title FROM features WHERE project_id = ? AND title IS NOT NULL
         ORDER BY key`,
      )
      .all(projectId, projectId);
    reply({
      titles: [
        ...rows.map((row) => ({ key: String(row.key), title: String(row.title) })),
        ...proposalTitles(db, config),
      ],
      errorCode: null,
    });
  } catch {
    reply({ titles: [], errorCode: 'unavailable' });
  } finally {
    db?.close();
  }
}
