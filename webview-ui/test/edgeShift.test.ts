import { describe, expect, it } from 'vitest';

import { edgeShift, stackOffsets } from '../src/office/edgeShift.js';

describe('edgeShift', () => {
  it('leaves a label that fits where it is', () => {
    expect(edgeShift(20, 80, 8, 382)).toBe(0);
  });
  it('pushes a label cut at the left edge back inside', () => {
    expect(edgeShift(-40, 120, 8, 382)).toBe(48);
  });
  it('pulls a label cut at the right edge back inside', () => {
    expect(edgeShift(300, 420, 8, 382)).toBe(-38);
  });
  it('aligns a label wider than the office to the left edge', () => {
    expect(edgeShift(-100, 500, 8, 382)).toBe(108);
  });
});

describe('stackOffsets', () => {
  const box = (left: number, right: number) => ({ left, right, top: 100, bottom: 120 });
  it('leaves labels that do not touch where they are', () => {
    expect(stackOffsets([box(0, 50), box(60, 110)], 4)).toEqual([0, 0]);
  });
  it('lifts the right label of two neighbours one row', () => {
    expect(stackOffsets([box(40, 140), box(0, 100)], 4)).toEqual([-24, 0]);
  });
  it('climbs as many rows as needed', () => {
    expect(stackOffsets([box(0, 100), box(10, 110), box(20, 120)], 4)).toEqual([0, -24, -48]);
  });
});
