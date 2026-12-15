import { useEffect } from 'react';

import { AGENT_LIST_REFRESH_MS } from '../constants.js';
import { getBoardState } from '../office/boardStore.js';
import type { OfficeState } from '../office/engine/officeState.js';
import { officeAgents } from '../office/officeAgents.js';
import { getLoadedCharacterCount } from '../office/sprites/spriteData.js';
import { freeTeamRoles } from '../office/team.js';

/** Keeps the roles without a Session standing in the office. Roles arrive after the agents do. */
export function useTeamRoster(officeState: OfficeState): void {
  useEffect(() => {
    const sync = () =>
      officeState.team.sync(
        new Set(freeTeamRoles(getBoardState(), officeAgents(officeState, {}))),
        getLoadedCharacterCount(),
      );
    sync();
    const timer = setInterval(sync, AGENT_LIST_REFRESH_MS);
    return () => clearInterval(timer);
  }, [officeState]);
}
