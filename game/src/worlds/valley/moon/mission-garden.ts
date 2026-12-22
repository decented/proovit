import * as T from 'three';
import { aisleDoor, aisleEnds, aisleState, blockedGap, landings, lintelTop, scoutHeight, scoutScale, walkway, wheelRoll } from './aisle';
import type { Brief, Bench, Plan } from '../bay/glasshouse/types';
import type { Action, PlaceFrame } from '../contract';
import { ball, box, cyl, group, line, planet, scoutBot, seedling } from './art';
import type { Crop } from './model';
import { nurseryDelivery } from './harvest';
import {
  action,
  choose,
  colours as c,
  crate,
  ease,
  int,
  knob,
  labDeck,
  mark,
  plate,
  rail,
  trolley,
} from './mission-art';

// All three greenhouse jobs use actual plants and the same grid convention: A onward, row 1 at the top.
const columns = 'ABCDEFG';
function pos(i: number, n: number, step = 0.76) {
  return (i - (n - 1) / 2) * step;
}
function coords(row: number, col: number) {
  return `${columns[col]}${row + 1}`;
}
function benchRoom(rows: number, cols: number, step = 0.76, nursery = false, unlabelledColumn = -1) {
  const scene = labDeck();
  // Cut-away greenhouse: pressure ribs, a sealed rear window, a fill tank and
  // a working aisle. Leave the front and roof open to see every planting space.
  planet(scene, -4.7, 3.1, -7.1, 0.66, true);
  box(scene, 0, 0.24, -3.25, 6.5, 0.29, 0.21, c.tealDark);
  for (const x of [-3.15, -1.05, 1.05, 3.15]) {
    box(scene, x, 0.95, -3.25, 0.115, 1.62, 0.14, c.silver);
    line(scene, new T.Vector3(x, 1.75, -3.25), new T.Vector3(x, 2.0, -2.85), 0.055, c.cream);
  }
  for (const x of [-2.1, 0, 2.1]) {
    box(scene, x, 1.05, -3.25, 1.98, 1.34, 0.075, 0x99c8d3, 0, 0.27);
    if (nursery) box(scene, x, 1.77, -2.87, 1.66, 0.08, 0.21, c.gold, 0xd7a33d);
  }
  box(scene, 0, 1.77, -3.25, 6.4, 0.13, 0.14, c.tealDark);
  for (const x of [-3.25, 3.25]) rail(scene, x, -3.22, x, -1.95, 0.78, c.metal);
  const tank = group(scene, -3.26, 0.15, -2.29);
  cyl(tank, 0, 0.47, 0, 0.31, 0.35, 0.85, c.silver, 20);
  const cap = ball(tank, 0, 0.89, 0, 0.31, c.tealDark, 16);
  cap.scale.y = 0.45;
  box(tank, 0, 0.5, 0.31, 0.08, 0.51, 0.035, 0x75cbd7);
  for (const y of [0.34, 0.49, 0.64]) box(tank, 0.085, y, 0.33, 0.09, 0.025, 0.025, c.navy);
  line(scene, new T.Vector3(-3.26, 0.28, -2.29), new T.Vector3(-3.26, 0.28, -0.92), 0.035, c.teal);
  line(scene, new T.Vector3(-3.26, 0.28, -0.92), new T.Vector3(-cols * step / 2 - 0.2, 0.28, -0.92), 0.035, c.teal);
  const grid = group(scene, 0, 0.12, -0.55);
  const width = cols * step + 0.22, depth = rows * step + 0.22;
  box(grid, 0, 0.03, 0, width, 0.14, depth, nursery ? 0x567f8b : c.metal);
  for (const x of [-width / 2, width / 2])
    box(grid, x, 0.14, 0, 0.065, 0.19, depth, c.cream);
  for (const x of [-width / 2 + 0.13, width / 2 - 0.13])
    for (const z of [-depth / 2 + 0.15, depth / 2 - 0.15])
      cyl(grid, x, 0.235, z, 0.055, 0.055, 0.034, c.navy, 8);
  for (let col = 0; col < cols; col++)
    if (col !== unlabelledColumn)
      plate(grid, columns[col]!, pos(col, cols, step), 0.12, (-rows * step) / 2 - 0.14, 0.22, c.tealDark);
  for (let row = 0; row < rows; row++)
    plate(grid, row + 1, (-cols * step) / 2 - 0.15, 0.12, pos(row, rows, step), 0.22, c.tealDark);
  return { scene, grid };
}
function bareCell(g: T.Group, x: number, z: number, step: number, colour: number) {
  const cell = group(g, x, 0.09, z);
  box(cell, 0, 0.055, 0, step - 0.027, 0.1, step - 0.027, colour);
  // Recessed fasteners leave the open floor a low-contrast tiled surface.
  for (const s of [-1, 1]) cyl(cell, s * step * 0.37, 0.113, -step * 0.37, 0.025, 0.025, 0.02, c.dark, 8);
  return cell;
}
function plantPot(p: T.Group, x: number, z: number, crop: Crop, scale = 0.72) {
  const g = group(p, x, 0.14, z);
  g.scale.setScalar(scale);
  const colour = crop === 'radish' ? 0xd6a446 : c.tealDark;
  cyl(g, 0, 0.11, 0, 0.25, 0.17, 0.23, colour, 16);
  cyl(g, 0, 0.22, 0, 0.26, 0.25, 0.065, colour, 16);
  cyl(g, 0, 0.26, 0, 0.21, 0.21, 0.035, c.soil, 16);
  const s = seedling(g, crop, 0.92);
  s.position.y = 0.23;
  return { pot: g, plant: s };
}

interface Bed {
  rows: number;
  cols: number;
  aisle: number;
  area: number;
}
const bedProblems: readonly (readonly Bed[])[] = [
  [
    { rows: 4, cols: 5, aisle: 2, area: 6 },
    { rows: 4, cols: 5, aisle: 1, area: 6 },
    { rows: 3, cols: 5, aisle: 2, area: 4 },
  ],
  [
    { rows: 4, cols: 6, aisle: 3, area: 8 },
    { rows: 5, cols: 5, aisle: 2, area: 8 },
    { rows: 4, cols: 5, aisle: 2, area: 8 },
  ],
  [
    { rows: 5, cols: 6, aisle: 3, area: 12 },
    { rows: 5, cols: 6, aisle: 2, area: 10 },
    { rows: 4, cols: 6, aisle: 3, area: 12 },
  ],
];
const bedProblem = (r: number, l: number) => choose(r, l, bedProblems);
function rectangle(p: Plan) {
  return { r: int(p.r, -1), c: int(p.c, -1), rows: int(p.rows), cols: int(p.cols) };
}
function inBed(a: ReturnType<typeof rectangle>, r: number, col: number) {
  return r >= a.r && r < a.r + a.rows && col >= a.c && col < a.c + a.cols;
}
function bedCheck(p: Plan, r: number, l: number) {
  const h = bedProblem(r, l),
    a = rectangle(p),
    bounds =
      a.r >= 0 && a.c >= 0 && a.rows > 0 && a.cols > 0 && a.r + a.rows <= h.rows && a.c + a.cols <= h.cols;
  const requestedArea = a.rows > 0 && a.cols > 0 && a.rows * a.cols === h.area;
  const clear = bounds && (h.aisle < a.c || h.aisle >= a.c + a.cols);
  const area = bounds && requestedArea,
    direction = clear,
    ok = area && direction;
  return {
    ok,
    decisions: {area:[a.rows,a.cols].sort((x,y)=>x-y), direction:[h.aisle,a.c,a.cols]},
    skills: { area, direction },
    feedback: ok
      ? `Your ${a.rows} by ${a.cols} bed covers ${h.area} m². Column ${columns[h.aisle]} is open!`
      : !bounds
        ? 'Keep the whole bed inside the frame.'
        : !clear
          ? `The trolley stops at ${coords(a.r, h.aisle)}. ${requestedArea ? 'The area is right; move or rotate the bed.' : `The bed covers ${a.rows * a.cols} m².`}`
          : `The aisle is open. Your bed covers ${a.rows * a.cols} m²; aim for ${h.area} m².`,
  };
}
function bedFrame(b: Bench): PlaceFrame {
  const h = bedProblem(b.round, b.level),
    a = rectangle(b.plan),
    step = 0.76,
    { scene, grid } = benchRoom(h.rows, h.cols, step, false, h.aisle),
    actions: Action[] = [];
  scene.name = 'Greenhouse rectangular soil frames';
  // Leaves room between the longest aisle and the rear window.
  grid.position.z = -0.35;
  const state = aisleState(b.complete ? b.use : 0, b.plays, b.supplies, b.complete ? a.rows : 0);
  const blockedRows: number[] = [];
  for (let r = 0; r < h.rows; r++)
    for (let col = 0; col < h.cols; col++) {
      const x = pos(col, h.cols, step),
        z = pos(r, h.rows, step),
        aisle = col === h.aisle,
        built = inBed(a, r, col),
        g = bareCell(grid, x, z, step, aisle ? 0x4d626d : 0xb8c4cd);
      if (aisle) walkway(g, step);
      if (built) {
        const module = group(g, 0, 0.12, 0);
        module.name = 'bed module';
        box(module, 0, 0.105, 0, step - 0.024, 0.21, step - 0.024, c.tealDark);
        box(module, 0, 0.212, 0, step - 0.05, 0.048, step - 0.05, c.soil);
        // The perimeter reads as one raised rectangular bed; grooves in its
        // soil still identify the individual one-square-metre modules.
        for (const side of [-1, 1]) {
          if (!inBed(a, r, col + side))
            box(module, side * (step / 2 - 0.043), 0.24, 0, 0.073, 0.09, step - 0.02, c.teal);
          if (!inBed(a, r + side, col))
            box(module, 0, 0.24, side * (step / 2 - 0.043), step - 0.02, 0.09, 0.073, c.teal);
        }
        for (let furrow = -1; furrow <= 1; furrow++)
          box(module, furrow * 0.17, 0.239, 0, 0.037, 0.013, step * 0.64, 0x897384);
        if (aisle) {
          blockedRows.push(r);
          if (b.tested)
            for (const s of [-1, 1]) {
              box(module, s * 0.17, 0.31, step * 0.38, 0.29, 0.2, 0.06, c.red);
              box(module, s * 0.17, 0.43, step * 0.38, 0.15, 0.06, 0.07, c.cream);
            }
        }
        if (b.complete && !(state.picked & (1 << (r - a.r)))) {
          const plant = seedling(module, 'lettuce', 0.88);
          plant.position.y = 0.245;
          plant.name = `bed plant ${r}-${col}`;
        }
      }
      if (!b.complete)
        actions.push(
          action(
            `mo04-cell-${r}-${col}`,
            `${coords(r, col)}${aisle ? ' walkway' : ''}${built ? ' bed' : ''}`,
            () => {
              if (b.direct) {
                b.edit(
                  { r, c: col, corner: 0, rows: Math.max(1, a.rows), cols: Math.max(1, a.cols) },
                  'direct origin',
                );
                return;
              }
              if (b.plan.corner === 1) {
                const startR = Math.min(a.r, r),
                  startC = Math.min(a.c, col);
                b.edit(
                  {
                    r: startR,
                    c: startC,
                    rows: Math.abs(a.r - r) + 1,
                    cols: Math.abs(a.c - col) + 1,
                    corner: 0,
                  },
                  'rectangle corner',
                );
              } else b.edit({ r, c: col, rows: 1, cols: 1, corner: 1 }, 'rectangle corner');
            },
            g,
            false,
            false,
            built,
          ),
        );
    }
  const aisleX = pos(h.aisle, h.cols, step),
    ends = aisleEnds(h.rows, step),
    status = blockedRows.length && b.tested ? c.red : c.gold;
  landings(grid, aisleX, h.rows, step);
  const scout = scoutBot(grid, aisleX, ends.start, status);
  scout.dock.scale.setScalar(scoutScale);
  // Scout always faces the window, so the return trip is driven in reverse.
  scout.dock.rotation.y = Math.PI;
  aisleDoor(grid, aisleX, ends.end - 0.36, status);
  plate(grid, columns[h.aisle]!, aisleX, lintelTop + 0.012, ends.end - 0.36, 0.22, c.tealDark);
  const rotate = group(scene, -2.61, 0.14, 2.32);
  box(rotate, 0, 0.1, 0, 0.8, 0.2, 0.79, c.tealDark);
  box(rotate, 0, 0.25, 0, 0.52, 0.1, 0.33, c.cream).rotation.y = Math.PI / 4;
  for (const sign of [-1, 1])
    box(rotate, sign * 0.21, 0.3, sign * 0.21, 0.11, 0.065, 0.23, c.gold).rotation.y = Math.PI / 4;
  const moving: { plant: T.Group; from: T.Vector3; to: T.Vector3; delay: number }[] = [];
  if (!b.complete) {
    actions.push(
      action(
        'mo04-rotate',
        'Rotate frame',
        () => b.edit({ rows: a.cols, cols: a.rows, corner: 0 }, 'rotate frame'),
        rotate,
        true,
        a.rows <= 0 || a.cols <= 0,
      ),
    );
    if (b.direct)
      for (const [key, axis] of [
        ['rows', -1],
        ['cols', 1],
      ] as const)
        for (const delta of [-1, 1]) {
          const object = knob(scene, axis * 2.64, delta > 0 ? 1.26 : 0.3, delta > 0);
          actions.push(
            action(
              `mo04-${key}-${delta > 0 ? 'more' : 'less'}`,
              `${delta > 0 ? '+' : '−'}1 ${key === 'rows' ? 'row' : 'column'} (${a[key]})`,
              () => b.edit({ [key]: a[key] + delta, corner: 0 }, 'direct dimensions'),
              object,
              true,
              a.r < 0 || a.c < 0 || a[key] + delta < 1 || a[key] + delta > (key === 'rows' ? h.rows : h.cols),
            ),
          );
        }
  } else {
    const drive = group(scene, -2.61, 0.1325, 2.32);
    box(drive, 0, 0.1, 0, 0.8, 0.2, 0.79, c.tealDark);
    for (const sign of [-1, 1]) box(drive, 0, 0.23, sign * 0.17, 0.3, 0.06, 0.12, c.gold);
    box(drive, 0, 0.22, 0, 0.1, 0.04, 0.3, c.cream);
    actions.push(
      action(
        'mo04-trolley',
        'Run trolley through aisle',
        () => b.play(1, { far: 1 - state.far, drove: 1, picked: state.picked, last: 0 }),
        drive,
        true,
      ),
    );
    // The button crate stands apart from the tray so its pin hides no plants.
    const harvest = crate(scene, 3.35, 2.5, c.green);
    harvest.scale.setScalar(0.7);
    let next = 0;
    while (next < a.rows && state.picked & (1 << next)) next++;
    const done = next >= a.rows;
    actions.push(
      action(
        'mo04-harvest',
        done ? 'Replant the bed' : `Harvest a row: row ${a.r + next + 1}`,
        () =>
          b.play(2, {
            far: state.far,
            drove: 0,
            picked: done ? 0 : state.picked | (1 << next),
            last: done ? 0 : next + 1,
          }),
        harvest,
        true,
      ),
    );
    const slot = 0.29,
      width = a.cols * slot + 0.1,
      depth = a.rows * slot + 0.1,
      tray = group(scene, 2.2, 0.1325, 2.5);
    tray.name = 'harvest tray';
    box(tray, 0, 0.03, 0, width, 0.06, depth, c.dark);
    for (const side of [-1, 1]) {
      box(tray, (side * width) / 2, 0.07, 0, 0.035, 0.14, depth, c.cream);
      box(tray, 0, 0.07, (side * depth) / 2, width, 0.14, 0.035, c.cream);
    }
    // The newest row is added last and is the only one which travels.
    const order = Array.from({ length: a.rows }, (_, row) => row)
      .filter((row) => state.picked & (1 << row))
      .sort((x, y) => Number(x === state.last - 1) - Number(y === state.last - 1));
    for (const row of order)
      for (let col = 0; col < a.cols; col++) {
        const plant = seedling(scene, 'lettuce', 0.34);
        plant.name = `tray plant ${a.r + row}-${a.c + col}`;
        plant.position.set(
          tray.position.x + pos(col, a.cols, slot),
          tray.position.y + 0.03,
          tray.position.z + pos(row, a.rows, slot),
        );
        if (b.use === 2 && row === state.last - 1)
          moving.push({
            plant,
            from: new T.Vector3(
              pos(a.c + col, h.cols, step),
              grid.position.y + 0.455,
              grid.position.z + pos(a.r + row, h.rows, step),
            ),
            to: plant.position.clone(),
            delay: col * 0.12,
          });
      }
  }
  let goal = ends.start;
  if (b.complete) goal = state.far ? ends.end : ends.start;
  else if (b.tested)
    goal = blockedRows.length ? pos(Math.max(...blockedRows), h.rows, step) + blockedGap : ends.end;
  let begin = ends.start;
  if (b.complete) begin = !state.drove ? goal : state.far ? ends.start : ends.end;
  const drive = (z: number) => {
    // Signed world distance in Scout's forward direction, measured from the start.
    const travelled = ends.start - z;
    scout.dock.position.z = z;
    scout.roll(travelled);
    scout.dock.position.y = scoutHeight(travelled / wheelRoll);
  };
  drive(goal);
  const picked = a.rows > 0 ? Array.from({ length: a.rows }, (_, row) => (state.picked >> row) & 1).reduce((x, y) => x + y, 0) : 0;
  const tally = `${picked} ${picked === 1 ? 'row' : 'rows'} × ${a.cols} = ${picked * a.cols} of ${a.rows * a.cols} plants`;
  return {
    scene,
    actions,
    job: 'Leave a way to the window',
    focus: [0, 0, 7.5, 6.5],
    spaceSuit: true,
    message: b.complete
      ? b.use === 1
        ? state.far
          ? 'Scout runs through the open aisle.'
          : 'Scout reverses through the open aisle.'
        : b.use === 2
          ? state.picked
            ? `Harvested ${tally}.`
            : `Replanted: ${a.rows} ${a.rows === 1 ? 'row' : 'rows'} × ${a.cols} = ${a.rows * a.cols} plants.`
          : 'The bed fits and the aisle is open. Harvest or run the trolley.'
      : `Make a ${h.area} m² rectangular bed. Keep all of column ${columns[h.aisle]} clear. ${b.direct ? 'Choose corner, rows and columns.' : b.plan.corner === 1 ? 'Tap the other corner.' : 'Tap opposite corners.'}`,
    animate(t) {
      drive(T.MathUtils.lerp(begin, goal, ease(t / 1.65)));
      scout.head.rotation.y = blockedRows.length && b.tested ? Math.sin(Math.max(0, t - 1.65) * 2.3) * 0.28 : Math.sin(t * 1.1) * 0.11;
      for (const item of moving) {
        const lift = ease((t - item.delay) / 1.2);
        item.plant.position.lerpVectors(item.from, item.to, lift);
        item.plant.position.y += Math.sin(lift * Math.PI) * 0.55;
        item.plant.scale.setScalar(T.MathUtils.lerp(0.88, 0.34, lift));
      }
    },
  };
}

// A shade strip covers consecutive pots; shaded positions are deduplicated before checking half.
interface Shade {
  rows: number;
  cols: number;
  sun: 'row' | 'col';
  sunIndices: readonly number[];
}
const shadeProblems: readonly (readonly Shade[])[] = [
  [
    { rows: 3, cols: 4, sun: 'col', sunIndices: [0, 3] },
    { rows: 4, cols: 3, sun: 'row', sunIndices: [0, 3] },
    { rows: 3, cols: 4, sun: 'col', sunIndices: [1, 2] },
  ],
  [
    { rows: 5, cols: 4, sun: 'col', sunIndices: [0, 3] },
    { rows: 4, cols: 5, sun: 'row', sunIndices: [1, 2] },
    { rows: 4, cols: 4, sun: 'col', sunIndices: [0, 3] },
  ],
  [
    { rows: 6, cols: 4, sun: 'col', sunIndices: [1, 2] },
    { rows: 4, cols: 6, sun: 'row', sunIndices: [0, 3] },
    { rows: 5, cols: 4, sun: 'col', sunIndices: [1, 2] },
  ],
];
const shadeProblem = (r: number, l: number) => choose(r, l, shadeProblems);
function strip(p: Plan, i: number) {
  return {
    r: int(p[`r${i}`], -1),
    col: int(p[`c${i}`], -1),
    direction: int(p[`d${i}`]),
    length: int(p[`l${i}`], 1),
  };
}
function sunPot(h: Shade, r: number, col: number) {
  return h.sunIndices.includes(h.sun === 'row' ? r : col);
}
function stripCells(h: Shade, s: ReturnType<typeof strip>) {
  const cells: string[] = [];
  let valid =
    s.r >= 0 &&
    s.col >= 0 &&
    s.length > 0 &&
    s.length <= Math.max(h.rows, h.cols) &&
    (s.direction === 0 || s.direction === 1);
  for (let i = 0; i < Math.min(Math.max(s.length, 0), 7); i++) {
    const r = s.r + (s.direction === 1 ? i : 0),
      col = s.col + (s.direction === 0 ? i : 0);
    if (r < 0 || r >= h.rows || col < 0 || col >= h.cols) valid = false;
    else cells.push(`${r},${col}`);
  }
  return { cells, valid };
}
function shadeCheck(p: Plan, r: number, l: number) {
  const h = shadeProblem(r, l),
    a = strip(p, 0),
    b = strip(p, 1),
    first = stripCells(h, a),
    second = stripCells(h, b),
    covered = new Set([...first.cells, ...second.cells]);
  const half = (h.rows * h.cols) / 2,
    overlap = covered.size !== first.cells.length + second.cells.length;
  let radishes = 0;
  for (const cell of covered) {
    const [r, c] = cell.split(',').map(Number);
    if (sunPot(h, r!, c!)) radishes++;
  }
  const valid = first.valid && second.valid,
    matching = a.length === b.length,
    fraction = valid && matching && !overlap && covered.size === half,
    ok = fraction && radishes === 0;
  return {
    ok,
    skills: { fraction },
    feedback: ok
      ? `${covered.size} of ${h.rows * h.cols} pots shaded: exactly half. All radishes are in the sun.`
      : !valid
        ? 'Fit both strips fully over the pots.'
        : !matching
          ? 'Make both strips the same length.'
          : overlap
            ? `Overlap: only ${covered.size} different pots shaded.`
            : `${covered.size}/${h.rows * h.cols} shaded${covered.size === half ? '' : `; need ${half}`}.${radishes ? ` ${radishes} radish${radishes === 1 ? '' : 'es'} covered.` : ''}`,
  };
}
function cloth(
  parent: T.Group,
  s: ReturnType<typeof strip>,
  h: Shade,
  i: number,
  step: number,
  pattern: number,
  // The first strip, when this one has to be layered over it.
  under?: ReturnType<typeof strip>,
) {
  // Heights are in tray-grid space. 0.195 is the top of a tray cell.
  const height = under ? 1.1 : 0.8,
    x0 = pos(s.col, h.cols, step),
    z0 = pos(s.r, h.rows, step);
  const g = group(parent, x0, height, z0);
  g.name = 'mo05-strip';
  if (s.direction === 1) g.rotation.y = -Math.PI / 2;
  // Never hang cloth past the tray; a red end rail shows that it was cut short.
  const room = (v: ReturnType<typeof strip>) =>
    Math.max(1, Math.min(v.length, v.direction === 1 ? h.rows - v.r : h.cols - v.col));
  const cells = room(s),
    length = cells * step,
    centre = ((cells - 1) * step) / 2;
  // A layered post rests on the lower cloth's rails, otherwise on its tray.
  const footing = (u: number, v: number) => {
    if (!under) return 0.195;
    const x = s.direction === 1 ? x0 - v : x0 + u,
      z = s.direction === 1 ? z0 + u : z0 + v;
    const dx = x - pos(under.col, h.cols, step),
      dz = z - pos(under.r, h.rows, step);
    const along = under.direction === 1 ? dz : dx,
      across = under.direction === 1 ? dx : dz,
      far = room(under) * step - step / 2;
    if (along < -step / 2 || along > far || Math.abs(across) > step / 2) return 0.195;
    const onEndRail = Math.min(Math.abs(along + step / 2 - 0.03), Math.abs(along - far + 0.03)) < 0.07;
    return 0.8 + (onEndRail ? 0.075 : 0.025);
  };
  const main = pattern ? (i % 2 ? 0xe8a96b : 0x6dc1cf) : i % 2 ? 0xc9aa75 : 0x7fbbc4;
  box(g, centre, 0, 0, length - 0.04, 0.027, step - 0.13, main, 0, 0.56);
  for (const side of [-1, 1])
    line(g, new T.Vector3(-step / 2 + .03, 0, side * (step / 2 - .06)),
      new T.Vector3(length - step / 2 - .03, 0, side * (step / 2 - .06)), .025, c.silver);
  if (pattern)
    for (const z of [-step * 0.2, 0, step * 0.2])
      box(g, centre, 0.033, z, length - 0.08, 0.016, 0.045, c.cream);
  for (let j = 0; j < cells * 3; j++)
    box(
      g,
      ((j + 0.5) * length) / (cells * 3) - step / 2,
      0.031,
      0,
      0.038,
      0.018,
      step - 0.14,
      j % 3 ? main : c.cream,
      0,
      0.9,
    );
  for (const end of [-step / 2 + 0.03, length - step / 2 - 0.03]) {
    for (const z of [-step * 0.39, step * 0.39]) {
      const post = height - footing(end, z);
      cyl(g, end, -post / 2, z, 0.033, 0.033, post, c.metal, 10);
    }
    line(g, new T.Vector3(end, 0.04, -step * 0.45), new T.Vector3(end, 0.04, step * 0.45), 0.035,
      end > 0 && cells < s.length ? c.red : c.silver);
  }
  return g;
}
const potCount = (n: number) => `${n} pot${n === 1 ? '' : 's'}`;
function shadeFrame(b: Bench): PlaceFrame {
  const h = shadeProblem(b.round, b.level),
    step = 0.75,
    { scene, grid } = benchRoom(h.rows, h.cols, step, true),
    actions: Action[] = [];
  scene.name = 'Greenhouse sun and shade practice trays';
  // Stand this room's fill tank on the deck.
  const tank = scene.children.find((o) => o.position.x === -3.26 && o.type === 'Group');
  if (tank) tank.position.y = 0.0875;
  const afternoon = b.complete && b.use === 2;
  const active = b.plan.active === 1 ? 1 : 0,
    s = [strip(b.plan, 0), strip(b.plan, 1)];
  const covered = new Set(s.flatMap((v) => stripCells(h, v).cells));
  const shadows: T.Mesh[] = [],
    leaves: T.Group[] = [];
  for (let r = 0; r < h.rows; r++)
    for (let col = 0; col < h.cols; col++) {
      const x = pos(col, h.cols, step),
        z = pos(r, h.rows, step),
        sun = sunPot(h, r, col),
        shaded = covered.has(`${r},${col}`);
      const cell = bareCell(grid, x, z, step, sun ? 0xc3a970 : 0xb7c6bc);
      if (shaded) {
        // Inset so that the afternoon shift stays on this pot's own tray.
        const shadow = box(
          cell,
          0,
          0.111,
          0,
          step - 0.2,
          0.012,
          step - 0.2,
          sun && b.tested ? c.red : 0x4c5e78,
          0,
          0.67,
        );
        if (afternoon) shadow.position.set(-0.07, 0.111, 0.05);
        shadows.push(shadow);
      }
      const { pot, plant } = plantPot(cell, 0, 0, sun ? 'radish' : 'lettuce', 1.0);
      pot.position.y = 0.11;
      const unhappy = b.tested && sun && shaded;
      if (unhappy) {
        plant.rotation.z = .31;
        plant.scale.y *= .7;
        box(pot, 0, .09, .21, .19, .12, .035, c.red);
      } else if (b.complete && shaded) leaves.push(plant);
      if (!b.complete)
        actions.push(
          action(
            `mo05-pot-${r}-${col}`,
            `${coords(r, col)} ${sun ? 'radish' : 'lettuce'}${shaded ? ', shaded' : ''}`,
            () =>
              b.edit(
                { [`r${active}`]: r, [`c${active}`]: col },
                b.direct ? 'direct start cell' : 'cloth position',
              ),
            cell,
            false,
            false,
            shaded,
          ),
        );
    }
  s.forEach((v, i) => {
    if (v.r >= 0 && v.col >= 0 && v.length > 0) {
      const first = stripCells(h, s[0]!).cells;
      const layered = i === 1 && stripCells(h, v).cells.some((cell) => first.includes(cell));
      const shade = cloth(
        grid,
        { ...v, length: Math.min(v.length, Math.max(h.rows, h.cols)) },
        h,
        i,
        step,
        b.complete && b.use === 1 ? 1 : 0,
        layered ? s[0] : undefined,
      );
      if (!b.complete)
        actions.push(
          action(
            `mo05-select-on-${i}`,
            `Select strip ${i + 1}`,
            () => b.edit({ active: i }, 'cloth selection'),
            shade,
            false,
            false,
            active === i,
          ),
        );
    }
  });
  const stand = group(scene, 0, 0.1325, 2.59);
  for (const x of [-1.4, 1.4])
    box(stand, x, 0.19, 0, 0.16, 0.38, 0.72, c.metal);
  box(stand, 0, 0.34, 0, 3.5, 0.14, 0.78, c.tealDark);
  for (let i = 0; i < 2; i++) {
    const roll = group(stand, (i - 0.5) * 1.25, 0.41, 0);
    cyl(roll, 0, 0.19, 0, 0.18, 0.18, 0.87, i ? 0xd2b078 : 0x79afc0, 16).rotation.z = Math.PI / 2;
    for (const x of [-0.28, 0.28])
      cyl(roll, x, 0.19, 0, 0.19, 0.19, 0.07, c.cream, 16).rotation.z = Math.PI / 2;
    if (active === i && !b.complete) box(roll, 0, 0.02, 0.24, 0.82, 0.04, 0.1, c.gold);
    if (!b.complete)
      actions.push(
        action(
          `mo05-select-${i}`,
          `#${i + 1}: ${potCount(s[i]!.length)}`,
          () => b.edit({ active: i }, b.direct ? 'direct strip' : 'cloth selection'),
          roll,
          true,
          false,
          active === i,
          // Keep the roll chips low, away from the tray's front edge.
          0,
        ),
      );
  }
  // A pivoting grow lamp illuminates the practice nursery. Its lens and its
  // projected patch move together when the afternoon-light action is used.
  const lampStand = group(scene, 3.36, .13, -2.28);
  cyl(lampStand, 0, .1, 0, .35, .43, .2, c.navy);
  cyl(lampStand, 0, .83, 0, .07, .085, 1.48, c.silver);
  const lampPivot = group(lampStand, 0, 1.53, 0);
  line(lampPivot, new T.Vector3(0, 0, 0), new T.Vector3(-.56, .46, 0), .06, c.metal);
  const lamp = group(lampPivot, -.56, .46, 0);
  cyl(lamp, 0, 0, 0, .25, .39, .27, c.cream, 20);
  const lens = ball(lamp, 0, -.12, 0, .29, c.gold, 16);
  lens.scale.y = .34;
  lens.material.emissive.setHex(c.gold);
  // The lamp's pool of light swings with it across the open deck.
  cyl(lampPivot, -.95, -1.52, 0, .34, .34, .012, 0xffe7a0, 28).name = 'mo05-light-patch';
  const scout = scoutBot(scene, 3.36, -.63, b.tested && !b.complete ? c.red : c.gold);
  scout.dock.position.y = .14;
  scout.dock.scale.setScalar(.67);
  scout.dock.rotation.y = -Math.PI / 2;
  if (afternoon) lampPivot.rotation.y = -.85;
  if (!b.complete) {
    const picked = s[active]!,
      turn = group(scene, -2.64, 0.13, 2.37);
    box(turn, 0, 0.12, 0, 0.76, 0.24, 0.72, c.tealDark);
    // A spine shows which way the strip runs; one raised marker per pot shows its length.
    const down = picked.direction === 1;
    const spine = box(turn, 0, 0.26, 0, down ? 0.045 : 0.68, 0.03, down ? 0.66 : 0.045, c.cream);
    spine.name = 'mo05-direction';
    for (let i = 0; i < Math.min(picked.length, 6); i++) {
      const at = pos(i, Math.min(picked.length, 6), 0.11);
      box(turn, down ? 0 : at, 0.3, down ? at : 0, 0.08, 0.07, 0.08, c.gold).name = 'mo05-length-pip';
    }
    actions.push(
      action(
        'mo05-rotate',
        `${b.direct ? 'Both' : 'Turn'} ${down ? 'across' : 'down'}`,
        () =>
          b.edit(b.direct ? { d0: 1 - picked.direction, d1: 1 - picked.direction } : { [`d${active}`]: 1 - picked.direction }, b.direct ? 'parallel strip plan' : 'rotate cloth'),
        turn,
        true,
      ),
    );
    plate(scene, picked.length, 3.5, 0.165, 2.0, 0.28, c.navy);
    const longest = Math.max(h.rows, h.cols);
    for (const delta of [-1, 1]) {
      const next = picked.length + delta,
        blocked = next < 1 || next > longest;
      const obj = knob(scene, 2.62, delta > 0 ? 2.52 : 1.5, delta > 0);
      obj.position.y = 0.1325;
      actions.push({
        ...action(
          b.direct ? (delta > 0 ? 'mo05-pair-more' : 'mo05-pair-less') : delta > 0 ? 'mo05-longer' : 'mo05-shorter',
          blocked
            ? `${potCount(picked.length)} ${delta > 0 ? 'maximum' : 'minimum'}`
            : `${b.direct ? 'Both' : delta > 0 ? 'Grow' : 'Cut'} to ${potCount(next)}`,
          () =>
            b.edit(b.direct ? { l0: picked.length + delta, l1: picked.length + delta } : { [`l${active}`]: picked.length + delta }, b.direct ? 'equal strip lengths' : 'stretch cloth'),
          obj,
          // A blocked step needs no floating caption; the knob and action list keep it.
          !blocked,
          blocked,
          undefined,
          // Lift only the captions clear of the tray, stacked: shorter over longer.
          delta > 0 ? 5.2 : 7,
        ),
        // Leaders end on the top of the knob, not at the raised caption height.
        pinLeaderHeight: 0.318,
      });
    }
  } else {
    const sun = group(scene, 2.87, 0.13, 2.35);
    cyl(sun, 0, 0.11, 0, 0.3, 0.38, 0.22, c.dark);
    cyl(sun, 0, 0.48, 0, 0.07, 0.07, 0.55, c.gold);
    ball(sun, 0, 0.87, 0, 0.31, c.gold);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      line(sun, new T.Vector3(Math.cos(a) * 0.36, 0.87 + Math.sin(a) * 0.36, 0),
        new T.Vector3(Math.cos(a) * 0.48, 0.87 + Math.sin(a) * 0.48, 0), 0.03, c.gold);
    }
    // A little hand loom: its sample shows the weave now on the cloth.
    const loom = group(scene, -2.7, 0.1325, 2.37),
      woven = b.use === 1;
    box(loom, 0, 0.06, 0, 0.94, 0.12, 0.78, c.tealDark);
    for (const z of [-0.34, 0.34]) box(loom, 0, 0.16, z, 0.9, 0.08, 0.07, c.cream);
    for (let i = 0; i < 6; i++)
      box(loom, (i - 2.5) * 0.13, 0.135, 0, 0.055, 0.03, 0.66, woven ? 0x6dc1cf : 0x7fbbc4);
    for (let i = 0; i < (woven ? 5 : 3); i++)
      box(loom, 0, 0.16, (i - (woven ? 2 : 1)) * (woven ? 0.11 : 0.18), 0.8, 0.025, 0.05,
        woven ? 0xe8a96b : 0xc9aa75);
    actions.push(action('mo05-weave', 'Change the cloth pattern', () => b.play(1), loom, true));
    actions.push(action('mo05-sun', 'Move afternoon light', () => b.play(2), sun, true));
    if (afternoon) sun.position.x = 2.7;
  }
  return {
    scene,
    actions,
    focus: [0, 0, 7.2, 6.2],
    spaceSuit: true,
    job: 'Shade half the pots',
    message: b.complete
      ? b.use === 1
        ? 'Your shade cloth has a new weave.'
        : b.use === 2
          ? 'The afternoon light moves and the shadows shift. The cloth stays put.'
          : 'Half the pots have shade, radishes have sun. Change the weave or the light.'
      : `Shade half of ${h.rows * h.cols} pots with 2 equal strips. Keep gold radish pots sunny. ${b.direct ? `Set one length, then place each. Now: ${s[0]!.length} and ${s[1]!.length}.` : 'Pick a strip, length and first pot.'}`,
    animate(t) {
      scout.head.rotation.y = Math.sin(t * 1.15) * .22;
      if (afternoon) {
        lampPivot.rotation.y = -.85 * ease(t / 1.2);
        const k = ease(t / 1.2);
        shadows.forEach((g) => g.position.set(-0.07 * k, 0.111, 0.05 * k));
      }
      if (b.complete)
        leaves.forEach((g, i) => (g.rotation.x = Math.sin(t * .9 + i * 1.6) * .035));
    },
  };
}

interface Harvest {
  days: number;
  limit: number;
  sizes: readonly number[];
  lengths: readonly number[];
}
const harvestProblems: readonly (readonly Harvest[])[] = [
  [
    { days: 5, limit: 6, sizes: [4, 3, 2], lengths: [3, 2, 5] },
    { days: 5, limit: 6, sizes: [3, 4, 2], lengths: [2, 3, 5] },
    { days: 5, limit: 6, sizes: [4, 3, 2], lengths: [2, 3, 5] },
  ],
  [
    { days: 6, limit: 6, sizes: [4, 3, 2], lengths: [4, 2, 6] },
    { days: 6, limit: 7, sizes: [5, 4, 2], lengths: [3, 3, 6] },
    { days: 6, limit: 7, sizes: [4, 4, 2], lengths: [2, 4, 6] },
  ],
  [
    { days: 7, limit: 7, sizes: [5, 4, 2], lengths: [4, 3, 7] },
    { days: 7, limit: 8, sizes: [5, 5, 3], lengths: [2, 5, 7] },
    { days: 7, limit: 8, sizes: [6, 4, 2], lengths: [3, 4, 7] },
  ],
];
const harvestProblem = (r: number, l: number) => choose(r, l, harvestProblems);
const crops: Crop[] = ['lettuce', 'radish', 'strawberry'];
const tones = [c.green, 0xb95e8d, 0xdf684f];
function harvestState(p: Plan, h: Harvest) {
  const days = Array.from({ length: h.days }, () => 0);
  let all = true,
    within = true;
  for (let i = 0; i < 3; i++) {
    const start = int(p[`s${i}`]);
    if (start < 1 || start > h.days) {
      all = false;
      within = false;
      continue;
    }
    if (start + h.lengths[i]! - 1 > h.days) within = false;
    for (let day = start; day < start + h.lengths[i]! && day <= h.days; day++)
      days[day - 1] = days[day - 1]! + h.sizes[i]!;
  }
  const time = all && within,
    capacity = all && days.every((n) => n <= h.limit);
  return { days, time, capacity };
}
function harvestCheck(p: Plan, r: number, l: number) {
  const h = harvestProblem(r, l),
    s = harvestState(p, h),
    ok = s.time && s.capacity,
    over = s.days.findIndex((n) => n > h.limit);
  return {
    ok,
    skills: { time: s.time, capacity: s.capacity },
    feedback: ok
      ? `All crops fit! Spaces used on each day: ${s.days.join(', ')}.`
      : over >= 0
        ? `Day ${over + 1} needs ${s.days[over]} spaces but the bed has ${h.limit}. Move a crop to another day.`
        : 'Every crop must start and finish inside the week. Check the last occupied day.',
  };
}
function cropCard(p: T.Group, i: number, x: number, z: number, h: Harvest) {
  const g = group(p, x, 0.13, z);
  box(g, 0, 0.09, 0, 1.3, 0.18, 1.06, c.metal);
  box(g, 0, 0.18, -.1, 1.18, 0.085, 0.68, tones[i]!);
  for (const x of [-.56, .56]) box(g, x, .25, -.1, .08, .15, .72, c.cream);
  for (const x of [-.29, .29]) {
    const { pot } = plantPot(g, x, -.14, crops[i]!, .88);
    pot.position.y = .18;
  }
  plate(g, h.sizes[i]!, -0.36, 0.25, 0.34, 0.24, c.dark);
  plate(g, h.lengths[i]!, 0.36, 0.25, 0.34, 0.24, c.dark);
  return g;
}
function harvestFrame(b: Bench): PlaceFrame {
  const h = harvestProblem(b.round, b.level),
    s = harvestState(b.plan, h),
    scene = labDeck(),
    actions: Action[] = [],
    active = T.MathUtils.clamp(int(b.plan.active), 0, 2),
    dx = 0.85,
    dz = 2.4 / h.sizes.reduce((total, size) => total + size, 0);
  scene.name = 'Greenhouse nursery flats and harvest planner';
  planet(scene, -4.7, 3.1, -7.1, .66, true);
  // A rack of actual planting spaces, one removable flat for each planned
  // day. The numbered days are needed for the schedule; the individual plugs,
  // empty wells and crop varieties show the competition for space.
  const planner = group(scene, 0, 0.14, -0.65);
  box(planner, 0, 0.07, 0, h.days * dx + 0.42, 0.16, 3.58, c.tealDark);
  for (let d = 1; d <= h.days; d++) {
    const x = pos(d - 1, h.days, dx),
      page = group(planner, x, 0.15, 0);
    box(page, 0, 0.025, 0, dx - 0.06, 0.09, 3.3, c.metal);
    for (const side of [-1, 1]) {
      box(page, side * (dx / 2 - 0.065), 0.14, 0, .075, .2, 3.3, c.cream);
      box(page, 0, 0.14, side * 1.61, dx - .08, .2, .075, c.teal);
    }
    plate(page, d, 0, 0.1, -1.49, 0.23, c.tealDark);
    if (b.direct && !b.complete && int(b.plan[`s${active}`]) >= 1 &&
        int(b.plan[`s${active}`]) + h.lengths[active]! - 1 === d) {
      box(page, 0, .24, -1.34, dx - .12, .07, .12, c.gold);
    }

    let cursor = 0;
    const occupied: string[] = [];
    for (let i = 0; i < 3; i++) {
      const start = int(b.plan[`s${i}`]);
      if (start < 1 || d < start || d >= start + h.lengths[i]!) continue;
      occupied.push(`${crops[i]} ${h.sizes[i]}`);
      // Each plug is one occupied growing space. Different seedlings, input
      // trays and their matching bands identify the same crop over time.
      for (let j = 0; j < h.sizes[i]!; j++) {
        const slot = cursor++,
          z = -1.06 + slot * dz;
        const plug = group(page, 0, .11, z);
        box(plug, 0, .055, 0, dx - .16, .11, dz - .035, slot >= h.limit ? c.red : tones[i]!);
        const soil = cyl(plug, 0, .126, 0, .13, .14, .04, c.soil, 12);
        soil.scale.set(1.7, 1, Math.min(.85, dz * 2.7));
        const plant = seedling(plug, crops[i]!, .48);
        plant.position.y = .14;
        plant.scale.z *= Math.min(.7, dz * 2.8);
        if (slot >= h.limit && b.tested) plant.rotation.z = -.35;
        plant.name = `mo06-plant-${i}-${d}`;
      }
    }
    for (let j = cursor; j < h.limit; j++) {
      const z = -1.06 + j * dz;
      box(page, 0, .1, z, dx - .15, .045, dz - .035, c.silver);
      const well = cyl(page, 0, .132, z, .12, .15, .024, c.soil, 12);
      well.scale.set(1.7, 1, Math.min(.85, dz * 2.7));
    }
    box(page, 0, 0.22, -1.06 + (h.limit - 0.5) * dz, dx - 0.12, 0.05, 0.065, c.gold);
    if (b.tested || b.complete)
      plate(page, s.days[d - 1]!, 0, 0.12, 1.47, 0.26, s.days[d - 1]! > h.limit ? c.red : c.navy);
    if (!b.complete)
      actions.push(
        action(
          b.direct ? `mo06-finish-${d}` : `mo06-day-${d}`,
          b.direct ? `Harvest ${crops[active]} on day ${d}` : `Day ${d}: ${occupied.join(', ') || 'empty'}`,
          () => b.edit({ [`s${active}`]: b.direct ? d - h.lengths[active]! + 1 : d }, b.direct ? 'work backwards from harvest' : 'crop schedule'),
          page,
          false,
          b.direct && d < h.lengths[active]!,
          int(b.plan[`s${active}`]) === (b.direct ? d - h.lengths[active]! + 1 : d),
        ),
      );
  }
  if (!b.complete) {
    const cards = crops.map((_, i) => cropCard(scene, i, (i - 1) * 1.76, 2.16, h));
    const picked = cards[active]!;
    picked.position.y += 0.16;
    box(picked, 0, -0.02, 0, 1.45, 0.08, 1.2, c.gold);
    for (const [i, card] of cards.entries()) {
      const start = int(b.plan[`s${i}`]);
      actions.push(
        action(
          `mo06-crop-${i}`,
          `${crops[i]}: ${h.sizes[i]} spaces, ${h.lengths[i]} days${start ? `, starts day ${start}` : ''}`,
          () => b.edit({ active: i }, b.direct ? 'direct crop' : 'crop card'),
          card,
          false,
          false,
          active === i,
        ),
      );
    }
    const clear = knob(scene, 3.1, 2.21, false);
    actions.push(
      action(
        'mo06-clear',
        'Return selected crop card',
        () => b.edit({ [`s${active}`]: 0 }, 'return card'),
        clear,
        false,
        int(b.plan[`s${active}`]) === 0,
      ),
    );
  }
  const supply = nurseryDelivery(scene, b, h, (d) => pos(d - 1, h.days, dx), dx);
  actions.push(...supply.actions);
  return {
    scene,
    actions,
    tools: b.complete
      ? []
      : actions.filter((a) => a.id.startsWith('mo06-crop-')).map((a, i) => ({ ...a, label: crops[i]! })),
    focus: [0, 0, 8.0, 6.6],
    spaceSuit: true,
    job: 'Fit the week’s harvests',
    message: b.complete
      ? supply.message
      : `${h.limit} spaces each day, ${h.days} days in total. Choose a plant, then ${b.direct ? 'its harvest/finish day and work backwards' : 'a start day'}. ${crops[active]} needs ${h.sizes[active]} spaces for ${h.lengths[active]} days.`,
    animate: supply.animate,
  };
}

export const gardenMissions: Record<string, Brief> = {
  MO04: {
    title: 'Leave a way to the window',
    skill: 'area',
    initial: () => ({ r: -1, c: -1, rows: 0, cols: 0, corner: 0 }),
    check: bedCheck,
    hint: (b) =>
      `Each module is 1 m². Find two side lengths which multiply to ${bedProblem(b.round, b.level).area}, and keep the aisle empty.`,
    frame: bedFrame,
  },
  MO05: {
    title: 'Shade half the pots',
    skill: 'fraction',
    initial: () => ({ r0: -1, c0: -1, d0: 1, l0: 1, r1: -1, c1: -1, d1: 1, l1: 1, active: 0 }),
    check: shadeCheck,
    hint: () =>
      'Half: one sunny pot per shaded pot. Count overlaps once.',
    frame: shadeFrame,
  },
  MO06: {
    title: 'Fit the week’s harvests',
    skill: 'time',
    initial: () => ({ s0: 0, s1: 0, s2: 0, active: 0 }),
    check: harvestCheck,
    hint: (b) =>
      `Count the start day. Keep each column within ${harvestProblem(b.round, b.level).limit} spaces.`,
    frame: harvestFrame,
  },
};
