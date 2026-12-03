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

/**
 * Upward offsets that keep labels of neighbouring agents from covering each other.
 * Labels are placed left to right; one that overlaps an already placed label climbs
 * one row at a time until it is free. Returns one offset (≤ 0) per box, in order.
 */
export function stackOffsets(boxes: readonly LabelBox[], gap: number): number[] {
  const order = boxes.map((_, i) => i).sort((a, b) => boxes[a].left - boxes[b].left);
  const placed: LabelBox[] = [];
  const offsets = boxes.map(() => 0);
  for (const i of order) {
    const box = boxes[i];
    const step = box.bottom - box.top + gap;
    let offset = 0;
    const hits = (o: number) =>
      placed.some(
        (p) =>
          box.left < p.right &&
          box.right > p.left &&
          box.top + o < p.bottom + gap &&
          box.bottom + o > p.top - gap,
      );
    while (hits(offset)) offset -= step;
    offsets[i] = offset;
    placed.push({ ...box, top: box.top + offset, bottom: box.bottom + offset });
  }
  return offsets;
}
