/** Horizontal shift that keeps [left, right] inside [min, max]; 0 when it already fits. */
export function edgeShift(left: number, right: number, min: number, max: number): number {
  if (right - left > max - min) return min - left;
  if (left < min) return min - left;
  if (right > max) return max - right;
  return 0;
}

export interface LabelBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const overlaps = (a: LabelBox, b: LabelBox, gap: number): boolean =>
  a.left < b.right && a.right > b.left && a.top < b.bottom + gap && a.bottom > b.top - gap;

// Named fields, not a spread: a DOMRect keeps its values in prototype getters, which a spread drops.
const moved = (box: LabelBox, offset: number): LabelBox => ({
  left: box.left,
  right: box.right,
  top: box.top + offset,
  bottom: box.bottom + offset,
});

/**
 * Vertical offsets that keep labels of neighbouring agents from covering each other.
 * Labels are placed left to right; one that overlaps an already placed label climbs
 * one row at a time until it is free. A label that would end up under the obstacle
 * (the company HUD) starts below it and descends instead. Returns one offset per box, in order.
 */
export function stackOffsets(
  boxes: readonly LabelBox[],
  gap: number,
  obstacle?: LabelBox,
): number[] {
  const order = boxes.map((_, i) => i).sort((a, b) => boxes[a].left - boxes[b].left);
  const placed: LabelBox[] = [];
  const offsets = boxes.map(() => 0);
  for (const i of order) {
    const box = boxes[i];
    const step = box.bottom - box.top + gap;
    const free = (start: number, stride: number): number => {
      let offset = start;
      while (placed.some((p) => overlaps(moved(box, offset), p, gap))) offset += stride;
      return offset;
    };
    let offset = free(0, -step);
    if (obstacle && overlaps(moved(box, offset), obstacle, 0))
      offset = free(obstacle.bottom + gap - box.top, step);
    offsets[i] = offset;
    placed.push(moved(box, offset));
  }
  return offsets;
}
