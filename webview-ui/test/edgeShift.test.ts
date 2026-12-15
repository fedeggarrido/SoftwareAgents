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
  it('reads boxes whose values are prototype getters, like a DOMRect', () => {
    class Rect {
      private readonly x: number;
      constructor(x: number) {
        this.x = x;
      }
      get left() {
        return this.x;
      }
      get right() {
        return this.x + 100;
      }
      get top() {
        return 100;
      }
      get bottom() {
        return 120;
      }
    }
    expect(stackOffsets([new Rect(0), new Rect(40)], 4)).toEqual([0, -24]);
  });
  it('climbs as many rows as needed', () => {
    expect(stackOffsets([box(0, 100), box(10, 110), box(20, 120)], 4)).toEqual([0, -24, -48]);
  });
  it('drops a label covered by the HUD below it, and its neighbour one row further', () => {
    const hud = { left: 0, right: 200, top: 0, bottom: 110 };
    expect(stackOffsets([box(0, 100), box(50, 150)], 4, hud)).toEqual([14, 38]);
  });
  it('does not climb under the HUD to clear a neighbour', () => {
    const hud = { left: 60, right: 200, top: 0, bottom: 98 };
    expect(stackOffsets([box(0, 100), box(50, 150)], 4, hud)).toEqual([0, 26]);
  });
  it('ignores a HUD the label does not touch', () => {
    const hud = { left: 300, right: 400, top: 0, bottom: 200 };
    expect(stackOffsets([box(0, 100)], 4, hud)).toEqual([0]);
  });
});
