import type { BoardItem, BoardState } from '../../../core/src/messages.js';
import { TEAM_ROLES } from '../constants.js';
import { es } from '../i18n/es.js';
import { roleLabel } from '../i18n/roles.js';
import { featureTitle } from './boardStore.js';
import type { OfficeAgent } from './officeAgents.js';
import { taskTitle } from './taskDetailPresentation.js';

/** Only a Project with a WorkStore has a company; any other office shows Sessions alone. */
export function freeTeamRoles(
  board: BoardState | null | undefined,
  agents: readonly OfficeAgent[],
): string[] {
  if (!board?.sources.workStore) return [];
  const present = new Set(agents.map((agent) => agent.role));
  return TEAM_ROLES.filter((role) => !present.has(roleLabel(role)));
}

/** Feature documents are Tasks too, but the board does not list them. */
function workTitle(task: string, items: readonly BoardItem[]): string {
  const item = items.find((candidate) => candidate.id === task);
  if (item) return taskTitle(item);
  const [, feature, document] = /^(FEAT-\d+)-(DESIGN|REQUIREMENTS)$/.exec(task) ?? [];
  if (document === 'DESIGN') return es.workingNow.design(featureTitle(feature));
  if (document === 'REQUIREMENTS') return es.workingNow.requirements(featureTitle(feature));
  return featureTitle(task);
}

export function lastWorkOf(
  role: string,
  board: Pick<BoardState, 'lastWork' | 'items'>,
): { title: string; at: number } | undefined {
  const work = board.lastWork?.find((candidate) => candidate.role === role);
  return work && { title: workTitle(work.task, board.items), at: work.at };
}
