import { describe, expect, it } from 'vitest';

import {
  backlogGroupOf,
  backlogPulse,
  groupBacklog,
  isStalled,
} from '../src/office/backlogGroups.js';

describe('backlog groups (SA-152)', () => {
  it('puts work waiting for the human first and unknown phases in Pendientes', () => {
    expect(backlogGroupOf('WAITING_HUMAN')).toBe('needsYou');
    expect(backlogGroupOf('RUNNING')).toBe('inProgress');
    expect(backlogGroupOf('DONE')).toBe('done');
    expect(backlogGroupOf('CANCELLED')).toBe('discarded');
    expect(backlogGroupOf('SOMETHING_NEW')).toBe('pending');
  });

  it('counts the three pulse numbers', () => {
    expect(backlogPulse(['RUNNING', 'REVIEW', 'WAITING_HUMAN', 'BLOCKED', 'DONE'])).toEqual({
      inProgress: 2,
      needsYou: 1,
      blocked: 1,
    });
  });

  it('calls stalled only work that started and has not moved for a week', () => {
    const day = 24 * 60 * 60 * 1000;
    expect(isStalled('REVIEW', 0, 8 * day)).toBe(true);
    expect(isStalled('REVIEW', 0, 6 * day)).toBe(false);
    expect(isStalled('AWAITING_REVIEW', 0, 8 * day)).toBe(false);
    expect(isStalled('DONE', 0, 8 * day)).toBe(false);
  });

  it('keeps the fixed group order', () => {
    const groups = groupBacklog([
      { phase: 'DONE' },
      { phase: 'QUEUED' },
      { phase: 'AWAITING_REVIEW' },
    ]);
    expect(groups.map((g) => [g.id, g.items.length])).toEqual([
      ['needsYou', 1],
      ['inProgress', 0],
      ['pending', 1],
      ['done', 1],
      ['discarded', 0],
    ]);
  });
});
