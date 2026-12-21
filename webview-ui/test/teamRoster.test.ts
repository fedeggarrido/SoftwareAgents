import { expect, it } from 'vitest';

import type { BoardState } from '../../core/src/messages.js';
import { TEAM_ROLES } from '../src/constants.js';
import { OfficeState } from '../src/office/engine/officeState.js';
import { teamSpots } from '../src/office/engine/teamRoster.js';
import type { OfficeAgent } from '../src/office/officeAgents.js';
import { freeTeamRoles, lastWorkOf } from '../src/office/team.js';

const board = (workStore: boolean): BoardState => ({
  type: 'boardState',
  project: 'Pedidos',
  mode: 'project',
  items: [],
  recent: [],
  sources: { board: true, claims: false, progress: false, workStore },
  quota: {
    claude: {
      provider: 'claude',
      status: 'unknown',
      usedPercent: null,
      resetsAt: null,
      observedAt: null,
    },
    codex: {
      provider: 'codex',
      status: 'unknown',
      usedPercent: null,
      resetsAt: null,
      observedAt: null,
    },
  },
  summary: { total: 0, byPhase: {}, byEpic: {} },
  gate: [],
  waiting: [],
  decisions: [],
  generatedAt: 0,
});
const agent = (role: string): OfficeAgent => ({
  id: 1,
  name: 'Ada',
  activity: 'Trabajando',
  state: 'working',
  look: { palette: 0, hueShift: 0 },
  team: true,
  role,
});

it('frees every role but the ones a Session plays, and only in a Project with tasks', () => {
  expect(freeTeamRoles(board(false), [])).toEqual([]);
  expect(freeTeamRoles(board(true), [])).toEqual(TEAM_ROLES);
  expect(freeTeamRoles(board(true), [agent('Mercado')])).not.toContain('market-analyst');
});

it('names the last work of each role, feature documents included', () => {
  const work = {
    ...board(true),
    lastWork: [
      { role: 'architect', task: 'FEAT-001-DESIGN', phase: 'REVIEW', at: 5 },
      { role: 'qa', task: 'T1', phase: 'QA', at: 7 },
    ],
  };
  expect(lastWorkOf('architect', work)).toEqual({ title: 'Diseño de FEAT-001', at: 5 });
  expect(lastWorkOf('qa', work)).toEqual({ title: 'T1', at: 7 });
  expect(lastWorkOf('developer', work)).toBeUndefined();
});

it('draws free roles apart from the agents: no selection, no seat, nothing persisted', () => {
  const office = new OfficeState();
  office.team.sync(new Set(TEAM_ROLES), 6);
  expect(office.team.characters()).toHaveLength(TEAM_ROLES.length);
  const tiles = office.team.characters().map((ch) => `${ch.tileCol},${ch.tileRow}`);
  expect(new Set(tiles).size).toBe(TEAM_ROLES.length);
  const corner = office.walkableTiles[0];
  expect(tiles).not.toContain(`${corner.col},${corner.row}`);
  const [first] = office.team.characters();
  expect(office.getCharacterAt(first.x, first.y)).toBeNull();
  expect(office.teamMemberAt(first.x, first.y)).toBe(first.id);
  expect(office.getPersistableSeats()).toEqual({});
  expect([...office.seats.values()].some((seat) => seat.assigned)).toBe(false);
  office.team.sync(new Set(['qa']), 6);
  expect(office.team.entries().map(([role]) => role)).toEqual(['qa']);
});

it('keeps standing places apart and copes with a tiny office', () => {
  const row = [0, 1, 2, 3, 4, 5, 6].map((col) => ({ col, row: 0 }));
  expect(teamSpots(row, 3).map((tile) => tile.col)).toEqual([0, 6, 3]);
  expect(teamSpots(row.slice(0, 2), 8)).toHaveLength(2);
  expect(teamSpots([], 8)).toEqual([]);
});
