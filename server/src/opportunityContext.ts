import type { MarketBrief } from '../../core/src/marketBrief.js';
import type { ProjectConfig } from '../../core/src/project.js';
import { MARKET_OPPORTUNITY_DIRECTORY } from './constants.js';
import { evalGit } from './evalTasks.js';
import { validateMarketBrief } from './marketBrief.js';

export function opportunityDocPath(brain: string, key: string): string {
  if (!/^OPP-\d{3}$/.test(key)) throw new Error('Invalid opportunity key');
  return `${brain}/${MARKET_OPPORTUNITY_DIRECTORY}/${key}.md`;
}

/** Read and validate the document at an exact revision, bound to its key and Project. */
export function readOpportunityBrief(
  config: ProjectConfig,
  key: string,
  revision: string,
  cwd = config.repoRoot,
): MarketBrief {
  const source = evalGit(cwd, [
    'show',
    `${revision}:${opportunityDocPath(config.project.brain.path, key)}`,
  ]);
  const json = /```json\r?\n([\s\S]*?)\r?\n```/.exec(source)?.[1];
  if (!json) throw new Error('Opportunity document has no MarketBrief');
  const brief = validateMarketBrief(JSON.parse(json));
  if (brief.key !== key || brief.projectId !== config.project.id)
    throw new Error('Opportunity document binding mismatch');
  return brief;
}

/** Read the merged document from main; a draft worktree never supplies Requirements context. */
export function loadOpportunityContext(
  config: ProjectConfig,
  key: string,
  request: string,
): MarketBrief {
  const brief = readOpportunityBrief(config, key, config.project.repo.defaultBranch);
  if (brief.requestRef !== request) throw new Error('Opportunity context binding mismatch');
  if (Date.parse(brief.validUntil) <= Date.now()) throw new Error('Opportunity context expired');
  return brief;
}
