import { expect, it } from 'vitest';

import {
  amountText,
  figureText,
  newerProposal,
  opportunityAnswerText,
} from '../src/office/opportunityPresentation.js';

it('labels an assumed figure and never invents a missing one', () => {
  const price = { value: 49, currency: 'EUR', unit: 'pago único', class: 'assumed' } as const;
  expect(figureText(price)).toBe('49 EUR · pago único · suposición sin comprobar');
  expect(amountText(price)).toBe('49 EUR');
  expect(figureText({ ...price, value: null, class: 'unknown' })).toBe('Sin cifra');
});

it('sends marked reasons and free text as one message', () => {
  expect(opportunityAnswerText([], '  ')).toBe('');
  expect(opportunityAnswerText(['No la entiendo'], ' Otra ')).toBe('No la entiendo.\nOtra');
});

it('points an old proposal to the latest one that still waits', () => {
  const item = (id: string, phase: string) => ({ id, title: id, phase, agentIds: [] });
  const board = [
    item('OPP-003', 'AWAITING_REVIEW'),
    item('OPP-004', 'AWAITING_REVIEW'),
    item('OPP-005', 'CANCELLED'),
    item('SA-999', 'AWAITING_REVIEW'),
  ];
  expect(newerProposal('OPP-003', board)?.id).toBe('OPP-004');
  expect(newerProposal('OPP-004', board)).toBeUndefined();
  expect(newerProposal('SA-001', board)).toBeUndefined();
});
