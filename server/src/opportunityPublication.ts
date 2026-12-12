import * as fs from 'fs';
import * as path from 'path';

import type { MarketBrief } from '../../core/src/marketBrief.js';
import type { ProjectConfig } from '../../core/src/project.js';
import { taskDirectory, taskPath } from './commands/taskFiles.js';
import { MARKET_ATTENTION_TEXT } from './constants.js';
import { evalGit } from './evalTasks.js';
import { guardProtectedPaths } from './executors/protectedPaths.js';
import { type GithubCommandRunner, runGithubCommand } from './githubCommand.js';
import { marketTraceability, renderMarketBrief } from './marketProvenance.js';
import { opportunityDocPath } from './opportunityContext.js';
import { guardRequirementsWrites, requirementsSnapshot } from './requirements.js';
import type { WorkerLifecycle } from './workerLifecycle.js';
import type { WorkStore } from './workstore/WorkStore.js';

export class OpportunityPublicationNeedsHuman extends Error {}

/** Local proposals carry no human authority to push protected paths. */
export async function publishOpportunity(
  brief: MarketBrief,
  config: ProjectConfig,
  store: WorkStore,
  lifecycle: WorkerLifecycle,
  tree: { path: string; branch: string },
  base: string,
  run: GithubCommandRunner = runGithubCommand,
): Promise<string> {
  lifecycle.assertOwned();
  const relative = opportunityDocPath(config.project.brain.path, brief.key);
  const before = requirementsSnapshot(tree.path);
  taskDirectory(tree.path, path.dirname(relative));
  fs.writeFileSync(taskPath(tree.path, relative), renderMarketBrief(brief), { flag: 'wx' });
  guardRequirementsWrites(tree.path, before, relative);
  const command = async (binary: 'git' | 'gh', args: string[], cwd = tree.path) => {
    const result = await run(binary, args, cwd);
    if (result.code !== 0) throw new Error('Opportunity publication command failed');
    return result.stdout.trim();
  };
  await command('git', ['add', '--', relative]);
  await command('git', [
    '-c',
    'core.hooksPath=',
    '-c',
    'commit.gpgSign=false',
    'commit',
    '-m',
    `docs(${brief.key}): registrar análisis de mercado`,
    '--',
    relative,
  ]);
  const sha = evalGit(tree.path, ['rev-parse', 'HEAD']);
  await store.setTaskReview(brief.key, lifecycle.owner, { branch: tree.branch, sha, base });
  // The Task binds the document's exact branch/SHA; it is not a Feature and cannot enter feature run.
  lifecycle.audit('opportunity_document_registered');
  const gate = guardProtectedPaths({
    cwd: tree.path,
    base,
    operator: config.operator,
    projectId: store.projectId,
    taskKey: brief.key,
  });
  if (gate.decision.outcome !== 'allow')
    throw new OpportunityPublicationNeedsHuman(
      'Protected paths require human review before push; document retained in its registered branch.',
    );
  const url = evalGit(config.repoRoot, ['remote', 'get-url', '--push', 'origin']);
  if (!url || url.startsWith('-') || /[\r\n]/.test(url))
    throw new Error('Invalid push destination');
  lifecycle.assertOwned();
  lifecycle.audit('opportunity_push_pending');
  await command(
    'git',
    ['-c', 'core.hooksPath=', 'push', '--', url, `${sha}:refs/heads/${tree.branch}`],
    config.repoRoot,
  );
  const body = taskPath(tree.path, '.opportunity-pr-body');
  fs.writeFileSync(
    body,
    `${brief.recommendation.attention ? MARKET_ATTENTION_TEXT + '\n\n' : ''}${brief.key} · ${brief.requestRef}\n${marketTraceability(brief)}\n\nDocumento: ${relative}\nRecomendación advisory; la petición conserva la autoridad.`,
    { flag: 'wx' },
  );
  let pr: string;
  try {
    pr = await command(
      'gh',
      [
        'pr',
        'create',
        '--draft',
        '--base',
        config.project.repo.defaultBranch,
        '--head',
        tree.branch,
        '--title',
        `${brief.key}: análisis de mercado`,
        '--body-file',
        body,
      ],
      config.repoRoot,
    );
  } finally {
    fs.unlinkSync(body);
  }
  await store.bindPullRequest(brief.key, store.getTask(brief.key)!.version, pr);
  lifecycle.audit('opportunity_draft_pr_created');
  return pr;
}
