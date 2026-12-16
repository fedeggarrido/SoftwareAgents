import { afterEach, expect, it } from 'vitest';

import type { BoardState } from '../../core/src/messages.js';
import {
  featureTitle,
  getBoardState,
  setBoardState,
  setTaskTitles,
} from '../src/office/boardStore.js';
import { lastWorkOf } from '../src/office/team.js';

const quota = { usedPercent: null, resetsAt: null, observedAt: null, status: 'unknown' } as const;
const board: BoardState = {
  type: 'boardState',
  project: 'Pedidos',
  projectId: 'pedidos',
  mode: 'project',
  items: [
    { id: 'T1', title: 'T1', phase: 'READY', agentIds: [] },
    { id: 'T2', title: 'T2', phase: 'READY', agentIds: [] },
  ],
  recent: [],
  sources: { board: true, claims: false, progress: false, workStore: true },
  quota: { claude: { provider: 'claude', ...quota }, codex: { provider: 'codex', ...quota } },
  summary: { total: 2, byPhase: {}, byEpic: {} },
  gate: [],
  waiting: [],
  decisions: [],
  generatedAt: 0,
};
const titles = () => getBoardState()?.items.map((item) => item.title);

afterEach(() => {
  setTaskTitles(null);
  setBoardState(null);
});

it('names the Tasks of its own Project and survives the next board', () => {
  setBoardState(board);
  expect(titles()).toEqual(['T1', 'T2']);
  setTaskTitles({ projectId: 'pedidos', titles: [{ key: 'T1', title: 'Exportar pedidos' }] });
  expect(titles()).toEqual(['Exportar pedidos', 'T2']);
  setBoardState({ ...board, generatedAt: 1 });
  expect(titles()).toEqual(['Exportar pedidos', 'T2']);
  setTaskTitles({ projectId: 'pedidos', titles: [{ key: 'FEAT-001', title: 'Recibos' }] });
  expect(featureTitle('FEAT-001')).toBe('Recibos');
  expect(
    lastWorkOf('architect', {
      ...board,
      lastWork: [{ role: 'architect', task: 'FEAT-001-DESIGN', phase: 'REVIEW', at: 1 }],
    })?.title,
  ).toBe('Diseño de Recibos');
  setBoardState({ ...board, projectId: 'otro' });
  expect(featureTitle('FEAT-001')).toBe('FEAT-001');
  expect(titles()).toEqual(['T1', 'T2']);
});

it('forgets the titles when the connection stops being the operator', () => {
  setBoardState(board);
  setTaskTitles({ projectId: 'pedidos', titles: [{ key: 'T1', title: 'Exportar pedidos' }] });
  setTaskTitles(null);
  expect(titles()).toEqual(['T1', 'T2']);
});
