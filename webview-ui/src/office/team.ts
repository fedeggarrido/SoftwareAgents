import type { BoardItem, BoardState } from '../../../core/src/messages.js';
import { TEAM_ROLES } from '../constants.js';
import { roleLabel } from '../i18n/roles.js';
import type { OfficeAgent } from './officeAgents.js';

/** Only a Project with a WorkStore has a company; any other office shows Sessions alone. */
export function freeTeamRoles(
  board: BoardState | null | undefined,
  agents: readonly OfficeAgent[],
): string[] {
  if (!board?.sources.workStore) return [];
  const present = new Set(agents.map((agent) => agent.role));
  return TEAM_ROLES.filter((role) => !present.has(roleLabel(role)));
}

export function lastTaskOf(role: string, items: readonly BoardItem[]): BoardItem | undefined {
  return items
    .filter((item) => item.owner?.worker === role && item.lastEvent)
    .sort((a, b) => (b.lastEvent?.at ?? 0) - (a.lastEvent?.at ?? 0))[0];
}
