import type * as T from 'three';
import { box, group, scoutClearance } from './art';
import { colours as c } from './mission-art';

// Heights are local to the planting grid, which sits at world y 0.12.
const deckTop = 0.0125;
const floorTop = 0.225;
export const scoutScale = 0.57;
export const wheelRoll = 0.232 * scoutScale;

export function aisleEnds(rows: number, step: number) {
  const edge = (rows * step) / 2;
  return { start: edge + 0.42, end: -edge - 0.34 };
}
// Centre-to-centre distance which leaves Scout's front wheels clear of a module.
export const blockedGap = 0.75;

// Height of the dock which puts the lowest tread corner exactly on the floor.
export function scoutHeight(angle: number) {
  return floorTop - scoutClearance(angle) * scoutScale;
}

// One tile of walkway inside its grid cell, so tapping it still selects the cell.
export function walkway(cell: T.Group, step: number) {
  box(cell, 0, 0.12, 0, step - 0.027, 0.03, step, 0x4d626d).name = 'aisle floor';
  for (const side of [-1, 1]) {
    // Edge stripes lie outside the wheel tracks; chevrons lie between them.
    box(cell, side * 0.355, 0.137, 0, 0.018, 0.004, step, c.gold);
    box(cell, side * 0.055, 0.136, 0, 0.14, 0.002, 0.044, c.gold).rotation.y = side * 0.6;
  }
}

// Solid landings from the deck up to walkway height at both ends.
export function landings(grid: T.Group, x: number, rows: number, step: number) {
  const edge = (rows * step) / 2,
    ends = aisleEnds(rows, step);
  for (const [from, to] of [
    [edge, ends.start + 0.36],
    [ends.end - 0.36, -edge],
  ] as const) {
    box(grid, x, (floorTop + deckTop) / 2, (from + to) / 2, step - 0.027, floorTop - deckTop, to - from, 0x4d626d).name =
      'aisle floor';
    for (const side of [-1, 1]) box(grid, x + side * 0.355, floorTop + 0.002, (from + to) / 2, 0.018, 0.004, to - from, c.gold);
  }
}

export const lintelTop = 1.525;
export function aisleDoor(grid: T.Group, x: number, z: number, lamp: number) {
  const door = group(grid, x, 0, z);
  door.name = 'aisle door';
  for (const side of [-1, 1]) box(door, side * 0.45, (1.415 + deckTop) / 2, 0, 0.09, 1.415 - deckTop, 0.12, c.silver);
  box(door, 0, 1.47, 0, 0.99, 0.11, 0.12, c.tealDark);
  box(door, 0, 1.47, 0.072, 0.25, 0.05, 0.03, lamp);
}

// picked is a bit per bed row; last is the newest picked row plus one.
export function aisleState(use: number, plays: number, saved: Record<string, number> | undefined, rows: number) {
  const preview = { far: 1, drove: 1, picked: 0, last: 0 };
  if (use === 0 || rows <= 0) return preview;
  const legacy =
    use === 2 ? { far: 1, drove: 0, picked: 1, last: 1 } : { ...preview, far: plays % 2 === 1 ? 1 : 0 };
  const read = (key: keyof typeof preview, max: number) => {
    const value = saved?.[key];
    return value !== undefined && Number.isSafeInteger(value) && value >= 0 && value <= max ? value : legacy[key];
  };
  const picked = read('picked', (1 << rows) - 1),
    last = read('last', rows);
  return { far: read('far', 1), drove: read('drove', 1), picked, last: last && picked & (1 << (last - 1)) ? last : 0 };
}
