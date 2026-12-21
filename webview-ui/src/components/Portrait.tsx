import { useEffect, useRef } from 'react';

import { PORTRAIT_HEAD_ROWS, PORTRAIT_ZOOM } from '../constants.js';
import type { CharacterLook } from '../office/characterLook.js';
import { getCachedSprite, getCharacterSprites } from '../office/sprites/index.js';
import { Direction } from '../office/types.js';

/** Head and shoulders of an office character. Decorative: the name is always next to it. */
export function Portrait({ look, large = false }: { look: CharacterLook; large?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const zoom = large ? PORTRAIT_ZOOM.large : PORTRAIT_ZOOM.normal;
  const { palette, hueShift } = look;
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    const [, standing] = getCharacterSprites(palette, hueShift).walk[Direction.DOWN];
    const top = Math.max(
      0,
      standing.findIndex((row) => row.some((pixel) => pixel !== '')),
    );
    canvas.width = standing[0].length * zoom;
    canvas.height = PORTRAIT_HEAD_ROWS * zoom;
    context.drawImage(getCachedSprite(standing, zoom), 0, (1 - top) * zoom);
  }, [palette, hueShift, zoom]);
  return (
    <span className={`portrait ${large ? 'portrait-large' : ''}`} aria-hidden="true">
      <canvas ref={ref} />
    </span>
  );
}
