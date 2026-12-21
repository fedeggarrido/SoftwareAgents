import type { BoardState } from '../../../core/src/messages.js';
import { OWNER_SESSION_ROLE } from '../constants.js';
import { roleLabel } from '../i18n/roles.js';
import { agentTask } from './agentHistory.js';
import type { CharacterActivity } from './characterActivity.js';
import {
  characterActivity,
  characterActivityLabel,
  characterDisplayName,
} from './characterActivity.js';
import type { CharacterLook } from './characterLook.js';
import type { OfficeState } from './engine/officeState.js';
import { getAgentRole, getProviderLabel } from './toolUtils.js';
import type { ToolActivity } from './types.js';

export interface OfficeAgent {
  id: number;
  name: string;
  activity: string;
  state: CharacterActivity;
  /** False for a conversation the owner opened, which has no role in the company. */
  team: boolean;
  /** Spanish role name, even when the agent has a name of its own. */
  role?: string;
  task?: string;
  /** Which character plays it, so windows can show the same face. */
  look: CharacterLook;
}

/** Who is in the office and what they do, the team before the owner's own Sessions. */
export function officeAgents(
  officeState: Pick<OfficeState, 'getCharacters' | 'agentProjects'>,
  agentTools: Record<number, ToolActivity[]>,
  board?: BoardState | null,
): OfficeAgent[] {
  return officeState
    .getCharacters()
    .filter((ch) => ch.id > 0 && !ch.isSubagent && ch.matrixEffect !== 'despawn')
    .map((ch) => {
      const role = getAgentRole(ch.id);
      const task = agentTask(ch.id, role, officeState.agentProjects.get(ch.id), board);
      return {
        id: ch.id,
        name: characterDisplayName(ch, role?.label, getProviderLabel(ch.id)),
        activity: characterActivityLabel(ch, agentTools[ch.id]),
        state: characterActivity(ch),
        look: { palette: ch.palette, hueShift: ch.hueShift },
        team: role !== undefined && role.label !== OWNER_SESSION_ROLE,
        role: role && roleLabel(role.label),
        task: [...new Set([task.title, task.key])].filter(Boolean).join(' · ') || undefined,
      };
    })
    .sort((a, b) => Number(b.team) - Number(a.team));
}
