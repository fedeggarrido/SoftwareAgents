import type { BoardItem } from '../../../core/src/messages.js';
import { TEAM_ROLES } from '../constants.js';
import { getLoadedCharacterCount } from './sprites/spriteData.js';

export interface CharacterLook {
  palette: number;
  hueShift: number;
}

/** The face of whoever is on the task now; with nobody on it, the face of its role. */
export function taskLook(
  item: Pick<BoardItem, 'agentIds' | 'owner'>,
  characters: ReadonlyMap<number, CharacterLook>,
): CharacterLook | undefined {
  const working = item.agentIds.map((id) => characters.get(id)).find((ch) => ch !== undefined);
  return working ?? roleLook(item.owner?.worker);
}

/** The same face the role has in the office, so a name in a window is someone you can find. */
export function roleLook(role: string | undefined): CharacterLook | undefined {
  const index = role === undefined ? -1 : TEAM_ROLES.indexOf(role);
  return index < 0
    ? undefined
    : { palette: index % Math.max(1, getLoadedCharacterCount()), hueShift: 0 };
}
