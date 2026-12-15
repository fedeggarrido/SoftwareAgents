import * as fs from 'fs';
import * as path from 'path';

import type { MarketBrief } from '../../core/src/marketBrief.js';
import type { ProjectConfig } from '../../core/src/project.js';
import { taskDirectory, taskPath } from './commands/taskFiles.js';
import { MARKET_ATTENTION_TEXT, MARKET_FAILURE_DETAIL_MAX } from './constants.js';
import { evalGit } from './evalTasks.js';
import { guardProtectedPaths } from './executors/protectedPaths.js';
import {
  type GithubCommandResult,
  type GithubCommandRunner,
  runGithubCommand,
} from './githubCommand.js';
import { validateMarketBrief } from './marketBrief.js';
import { marketTraceability, renderMarketBrief } from './marketProvenance.js';
import { opportunityDocPath } from './opportunityContext.js';
import { guardRequirementsWrites, requirementsSnapshot } from './requirements.js';
import { WorkerLifecycle } from './workerLifecycle.js';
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
    if (result.code !== 0) throw new Error(publicationFailure(binary, args, result));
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
  return publishRegisteredOpportunity(brief, config, store, lifecycle, tree, base, run);
}

async function publishRegisteredOpportunity(
  brief: MarketBrief,
  config: ProjectConfig,
  store: WorkStore,
  lifecycle: WorkerLifecycle,
  tree: { path: string; branch: string },
  base: string,
  run: GithubCommandRunner,
): Promise<string> {
  lifecycle.assertOwned();
  const task = store.getTask(brief.key)!;
  const sha = task.review_ref?.sha;
  if (
    !sha ||
    task.review_ref?.branch !== tree.branch ||
    evalGit(tree.path, ['rev-parse', 'HEAD']) !== sha ||
    evalGit(tree.path, ['status', '--porcelain'])
  )
    throw new Error('Registered opportunity worktree changed');
  const relative = opportunityDocPath(config.project.brain.path, brief.key);
  const command = async (binary: 'git' | 'gh', args: string[], cwd = tree.path) => {
    lifecycle.assertOwned();
    const result = await run(binary, args, cwd);
    if (result.code !== 0) throw new Error(publicationFailure(binary, args, result));
    return result.stdout.trim();
  };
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
  // With an `upstream` remote gh would pick the parent project: always name the push destination.
  const existing: unknown = JSON.parse(
    await command(
      'gh',
      ['pr', 'list', '--repo', url, '--head', tree.branch, '--state', 'all', '--json', 'url'],
      config.repoRoot,
    ),
  );
  if (!Array.isArray(existing) || existing.length > 1)
    throw new Error('Invalid opportunity PR lookup');
  const urls = existing.map((item: unknown) => {
    if (
      !item ||
      typeof item !== 'object' ||
      !('url' in item) ||
      typeof item.url !== 'string' ||
      !item.url
    )
      throw new Error('Invalid opportunity PR lookup');
    return item.url;
  });
  if (urls.length) {
    const pr = urls[0];
    await store.bindPullRequest(brief.key, store.getTask(brief.key)!.version, pr);
    lifecycle.audit('opportunity_draft_pr_reconciled');
    return pr;
  }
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
        '--repo',
        url,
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

/** Explicit publication retry uses the registered artifact, never a new model execution. */
export async function resumeOpportunityPublication(
  key: string,
  config: ProjectConfig,
  store: WorkStore,
  run: GithubCommandRunner = runGithubCommand,
): Promise<{ key: string; status: 'draft'; pr: string }> {
  const task = store.getTask(key);
  if (
    !/^OPP-\d{3}$/.test(key) ||
    task?.agent_role !== 'market-analyst' ||
    !task.review_ref ||
    !task.worktree_ref ||
    task.branch !== task.review_ref.branch ||
    !['FAILED_RETRYABLE', 'WAITING_HUMAN', 'REVIEW'].includes(task.status)
  )
    throw new Error('Opportunity requires a registered document and an idle publication state');
  if (task.status === 'REVIEW' && task.pr_ref) return { key, status: 'draft', pr: task.pr_ref };
  const source = evalGit(task.worktree_ref, [
    'show',
    task.review_ref.sha + ':' + opportunityDocPath(config.project.brain.path, key),
  ]);
  const json = /```json\n([\s\S]*?)\n```/.exec(source)?.[1];
  if (!json) throw new Error('Registered opportunity has no MarketBrief');
  const brief = validateMarketBrief(JSON.parse(json));
  if (brief.key !== key || brief.projectId !== config.project.id)
    throw new Error('Opportunity document binding mismatch');
  const lifecycle = new WorkerLifecycle(store, key);
  try {
    if (task.status !== 'REVIEW')
      await store.transition(
        key,
        task.version,
        'READY',
        'Explicit opportunity publication retry',
        lifecycle.owner,
      );
    await lifecycle.claim();
    await lifecycle.running(() => {});
    const pr = await publishRegisteredOpportunity(
      brief,
      config,
      store,
      lifecycle,
      { path: task.worktree_ref, branch: task.branch },
      task.review_ref.base,
      run,
    );
    await lifecycle.finish('REVIEW', 'Opportunity draft ready for human review');
    return { key, status: 'draft', pr };
  } catch (error) {
    await lifecycle.finish(
      error instanceof OpportunityPublicationNeedsHuman ? 'WAITING_HUMAN' : 'FAILED_RETRYABLE',
      'Opportunity publication requires explicit retry',
    );
    throw error;
  } finally {
    await lifecycle.stopHeartbeat();
  }
}

/** Name the subcommand and the tool's first stderr line; never echo argv (URLs, bodies). */
export function publicationFailure(
  binary: 'git' | 'gh',
  args: readonly string[],
  result: Pick<GithubCommandResult, 'code' | 'stderr'>,
): string {
  const subcommand = args.filter((arg) => /^[a-z]+$/.test(arg)).slice(0, binary === 'gh' ? 2 : 1);
  const detail = result.stderr.trim().split(/\r?\n/, 1)[0]?.slice(0, MARKET_FAILURE_DETAIL_MAX);
  return `Opportunity publication command failed: ${[binary, ...subcommand].join(' ')} (exit ${result.code})${detail ? `: ${detail}` : ''}`;
}
