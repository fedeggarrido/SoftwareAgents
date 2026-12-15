import { expect, it } from 'vitest';

import { recentWork } from '../src/office/recentWork.js';

const event = (task: string, at: number) => ({
  task,
  at,
  session: task,
  phase: 'REVIEW',
  state: '',
  detail: '',
});
const item = (id: string) => ({ id, title: id, phase: 'REVIEW', agentIds: [] });

it('shows each task once, at its newest change, and ignores tasks off the board', () => {
  const rows = recentWork(
    [event('A', 5), event('B', 9), event('A', 7), event('GONE', 20)],
    [item('A'), item('B'), item('C')],
    6,
  );
  expect(rows.map((row) => [row.item.id, row.at])).toEqual([
    ['B', 9],
    ['A', 7],
  ]);
  expect(recentWork([event('A', 1), event('B', 2)], [item('A'), item('B')], 1)).toHaveLength(1);
});
