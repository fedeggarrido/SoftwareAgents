import type { MarketBrief } from '../../core/src/marketBrief.js';
import type { ProjectConfig } from '../../core/src/project.js';
import { MARKET_OPPORTUNITY_DIRECTORY } from './constants.js';
import { evalGit } from './evalTasks.js';
import { validateMarketBrief } from './marketBrief.js';

export function opportunityDocPath(brain: string, key: string): string {
  if (!/^OPP-\d{3}$/.test(key)) throw new Error('Invalid opportunity key');
  return `${brain}/${MARKET_OPPORTUNITY_DIRECTORY}/${key}.md`;
}

/** Read the merged document from main; a draft worktree never supplies Requirements context. */
export function loadOpportunityContext(
  config: ProjectConfig,
  key: string,
  request: string,
): MarketBrief {
  const source = evalGit(config.repoRoot, [
    'show',
    `${config.project.repo.defaultBranch}:${opportunityDocPath(config.project.brain.path, key)}`,
  ]);
  const json = /```json\n([\s\S]*?)\n```/.exec(source)?.[1];
  if (!json) throw new Error('Opportunity document has no MarketBrief');
  const brief = validateMarketBrief(JSON.parse(json));
  if (brief.key !== key || brief.projectId !== config.project.id || brief.requestRef !== request)
    throw new Error('Opportunity context binding mismatch');
  if (Date.parse(brief.validUntil) <= Date.now()) throw new Error('Opportunity context expired');
  return brief;
}
