import { TEAM_MEMBER_ID_BASE, TEAM_ROLES } from '../../constants.js';
import type { Character } from '../types.js';
import { CharacterState, Direction, TILE_SIZE } from '../types.js';
import { createCharacter } from './characters.js';

interface Tile {
  col: number;
  row: number;
}

const distance = (a: Tile, b: Tile): number => Math.abs(a.col - b.col) + Math.abs(a.row - b.row);

/** Tiles free on every side: beside a wall a label is cut off, and beside a desk it blocks it. */
function awayFromEdges(walkable: readonly Tile[]): Tile[] {
  const free = new Set(walkable.map((tile) => `${tile.col},${tile.row}`));
  return walkable.filter(({ col, row }) =>
    [
      [col + 1, row],
      [col - 1, row],
      [col, row + 1],
      [col, row - 1],
    ].every(([c, r]) => free.has(`${c},${r}`)),
  );
}

/** Spread-out standing places, the same ones on every load: each is the farthest from the rest. */
export function teamSpots(walkable: readonly Tile[], count: number): Tile[] {
  const open = awayFromEdges(walkable);
  const tiles = open.length >= count ? open : walkable;
  const spots = tiles.slice(0, 1);
  while (spots.length < Math.min(count, tiles.length)) {
    const gap = (tile: Tile) => Math.min(...spots.map((spot) => distance(spot, tile)));
    spots.push(tiles.reduce((best, tile) => (gap(tile) > gap(best) ? tile : best)));
  }
  return spots;
}

/**
 * The company roles nobody is playing right now. They are scenery, not agents: they hold no
 * seat, are never persisted and leave when a Session with their role arrives.
 */
export class TeamRoster {
  private readonly members = new Map<string, Character>();
  private spots: Tile[] = [];

  relocate(walkable: readonly Tile[]): void {
    const spots = teamSpots(walkable, TEAM_ROLES.length + 1);
    // The first place is the top left corner, which the company HUD covers.
    this.spots = spots.length > TEAM_ROLES.length ? spots.slice(1) : spots;
    for (const [role, ch] of this.members) this.place(ch, TEAM_ROLES.indexOf(role));
  }

  sync(freeRoles: ReadonlySet<string>, paletteCount: number): void {
    TEAM_ROLES.forEach((role, index) => {
      if (!freeRoles.has(role) || !this.spots[index]) {
        this.members.delete(role);
        return;
      }
      if (this.members.has(role)) return;
      const ch = createCharacter(TEAM_MEMBER_ID_BASE - index, index % paletteCount, null, null);
      ch.state = CharacterState.IDLE;
      ch.isActive = false;
      ch.dir = Direction.DOWN;
      this.place(ch, index);
      this.members.set(role, ch);
    });
  }

  characters(): Character[] {
    return [...this.members.values()];
  }

  entries(): [role: string, character: Character][] {
    return [...this.members];
  }

  private place(ch: Character, index: number): void {
    const spot = this.spots[index];
    if (!spot) return;
    ch.tileCol = spot.col;
    ch.tileRow = spot.row;
    ch.x = spot.col * TILE_SIZE + TILE_SIZE / 2;
    ch.y = spot.row * TILE_SIZE + TILE_SIZE / 2;
  }
}
