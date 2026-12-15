import { expect, it } from 'vitest';

import { amountText, figureText } from '../src/office/opportunityPresentation.js';

it('labels an assumed figure and never invents a missing one', () => {
  const price = { value: 49, currency: 'EUR', unit: 'pago único', class: 'assumed' } as const;
  expect(figureText(price)).toBe('49 EUR · pago único · suposición sin comprobar');
  expect(amountText(price)).toBe('49 EUR');
  expect(figureText({ ...price, value: null, class: 'unknown' })).toBe('Sin cifra');
});
