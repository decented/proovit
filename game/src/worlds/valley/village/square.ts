import * as T from 'three';
import type { Action, PlaceFrame } from '../contract';
import type { Bench, Brief, Plan } from '../bay/glasshouse/types';
import {
  marketSquare,
  neighbour,
  worktable,
  chair,
  gold,
  sage,
  linen,
  coral,
  brick,
  blue,
  action,
  ease,
  plate,
  apple,
  box,
  cylinder,
  group,
  cream,
  teal,
  navy,
  red,
  wood,
  darkWood,
  brass,
  metres,
  plaque,
  rod,
  deckLine,
  wagon,
  seedPot,
  clock,
  squareTile,
  benchModel,
  flag,
  motifColours,
  motifNames,
  fountain,
  bandstand,
  type Point,
} from './square-art';

function pick<T>(round: number, level: number, examples: readonly T[]): T {
  return examples[(round + (level - 1) * 2) % examples.length]!;
}
function n(value: number | undefined, max: number, def = 0) {
  return Number.isSafeInteger(value) && value! >= 0 && value! <= max ? value! : def;
}
const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
function time(value: number) {
  return String(Math.floor(value / 60) % 24).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0');
}

function laneProblem(round: number, level: number) {
  return pick(round, level, [
    { horizontal: true, lane: 1, col: 2, row: 1, rotation: 0 },
    { horizontal: false, lane: 1, col: 1, row: 2, rotation: 0 },
    { horizontal: true, lane: 0, col: 3, row: 0, rotation: 0 },
  ]);
}
function laneResult(plan: Plan, round: number, level: number) {
  const p = laneProblem(round, level);
  const col = n(plan.col, 4, p.col),
    row = n(plan.row, 3, p.row),
    rotation = n(plan.rotation, 1);
  const cells: [[number, number], [number, number]] = [
    [col, row],
    [col + (rotation ? 0 : 1), row + (rotation ? 1 : 0)],
  ];
  const inside = cells.every(([x, y]) => x >= 0 && x < 5 && y >= 0 && y < 4);
  const blocked = cells.filter(([x, y]) =>
    p.horizontal ? y === p.lane || y === p.lane + 1 : x === p.lane || x === p.lane + 1,
  );
  return { ...p, col, row, rotation, cells, inside, blocked, ok: inside && !blocked.length };
}
function laneCheck(plan: Plan, round: number, level: number) {
  const r = laneResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { direction: r.ok },
    feedback: r.ok
      ? 'The full two-square-wide gate and route are clear for the handcart.'
      : !r.inside
        ? 'The bench hangs outside the square. Slide it to a place where both feet fit.'
        : `The cart catches the bench at ${letters[r.blocked[0]![0]]}${r.blocked[0]![1] + 1}. Clear both rows or columns of the lane.`,
  };
}
function workSquare(name: string) {
  const scene = marketSquare(name);
  // The side market stalls can hide the entrances to the working square.
  // Bring them back against the houses for these two ground-level jobs.
  for (const object of scene.children) {
    if (object instanceof T.Group && Math.abs(object.position.x) > 4 && object.position.z > -1) {
      object.position.set(Math.sign(object.position.x) * 4.98, 0, -3.15);
    }
  }
  return scene;
}
function laneFrame(bench: Bench): PlaceFrame {
  const r = laneResult(bench.plan, bench.round, bench.level);
  const scene = workSquare('Village cart lane and movable bench');
  const actions: Action[] = [];
  const unit = 1.24;
  const at = (x: number, y: number): Point => [(x - 2) * unit, (y - 1.5) * unit - 0.65];
  // Dark mortar outlines the entire paving grid, including underneath the bench.
  box(scene, '#354844', 0, 0.091, -0.65, 5 * unit + 0.08, 0.064, 4 * unit + 0.08).name = 'Tile backing';
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 5; x++) {
      const [px, pz] = at(x, y);
      const inLane = r.horizontal ? y === r.lane || y === r.lane + 1 : x === r.lane || x === r.lane + 1;
      const blocked = bench.tested && r.blocked.some(([cx, cy]) => cx === x && cy === y);
      const cell = squareTile(
        scene,
        px,
        pz,
        unit - 0.065,
        blocked ? '#cd674d' : inLane ? '#f0c96d' : (x + y) % 2 ? '#81a48b' : '#98b49c',
      );
      if (inLane) {
        // Broken pale stripes run through both of the reserved rows/columns.
        box(cell, '#fff3cf', 0, 0.051, 0, r.horizontal ? 0.61 : 0.12, 0.014, r.horizontal ? 0.12 : 0.61);
      }
      if (!bench.complete)
        actions.push(
          action(
            `VI07-anchor-${letters[x]}${y + 1}`,
            `Place bench anchor at ${letters[x]}${y + 1}`,
            cell,
            () => bench.edit({ col: x, row: y }, bench.direct ? 'named anchor' : 'bench slide'),
            false,
            false,
            r.col === x && r.row === y,
          ),
        );
      if (x === 0) {
        box(scene, cream, px - unit * 0.73, 0.13, pz, 0.42, 0.1, 0.66);
        metres(scene, y + 1, px - unit * 0.73, 0.189, pz, 0.51);
      }
      if (y === 0) plaque(scene, letters[x]!, px, 0.19, pz - unit * 0.74, 0.67, 128, 0.57);
    }
  const a = at(...r.cells[0]),
    b = at(...r.cells[1]);
  const seat = benchModel(
    scene,
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
    unit * 1.88,
    r.rotation ? Math.PI / 2 : 0,
  );
  if (!bench.complete) {
    // Turn the actual bench rather than taking the player to a remote switch.
    actions.push(action('VI07-rotate', 'Turn bench', seat,
      () => bench.edit({ rotation: r.rotation ? 0 : 1 }, bench.direct ? 'orientation' : 'bench rotation'),
      true, false, undefined, 0.85));
  }
  for (const [px, pz] of [a, b]) {
    box(scene, darkWood, px, 0.162, pz, 0.21, 0.022, 0.21);
  }
  const laneCenter = r.horizontal ? at(0, r.lane + 0.5)[1] : at(r.lane + 0.5, 0)[0];
  const entrance: Point = r.horizontal ? [-3.65, laneCenter] : [laneCenter, -3.56];
  const exit: Point = r.horizontal ? [3.65, laneCenter] : [laneCenter, 2.27];
  for (const [gx, gz] of [entrance, exit]) {
    const opening = group(scene, gx, 0.1, gz);
    opening.rotation.y = r.horizontal ? Math.PI / 2 : 0;
    box(opening, '#e6bb64', 0, 0.02, 0, unit * 2, 0.04, 0.49);
    for (const side of [-1, 1]) {
      const x = side * (unit + 0.13);
      box(opening, brick, x, 0.39, 0, 0.28, 0.78, 0.31);
      box(opening, cream, x, 0.81, 0, 0.37, 0.1, 0.39);
      box(opening, teal, x, 0.89, 0, 0.3, 0.08, 0.3);
    }
  }
  const cart = wagon(scene, red, false);
  cart.scale.set(1.15, 1.15, 2.1);
  cart.rotation.y = r.horizontal ? 0 : -Math.PI / 2;
  const spokes: T.Group[] = [];
  for (const side of [-1, 1]) {
    for (const x of [-0.27, 0.27]) {
      const wheel = group(cart, x, 0.14, side * 0.43);
      box(wheel, cream, 0, 0, 0, 0.22, 0.026, 0.012);
      box(wheel, cream, 0, 0, 0, 0.026, 0.22, 0.012);
      spokes.push(wheel);
    }
  }
  const end = bench.tested && !r.ok && r.blocked.length ? at(...r.blocked[0]!) : exit;
  const blocked = r.blocked.length > 0;
  const stop: Point = [
    Math.max(entrance[0], end[0] - (r.horizontal && blocked ? 1.15 : 0)),
    Math.max(entrance[1], end[1] - (!r.horizontal && blocked ? 1.15 : 0)),
  ];
  const tested = bench.tested || bench.complete;
  const parade = bench.complete && bench.use === 2;
  const position = parade ? [3.12, 3.03] : tested ? stop : entrance;
  cart.position.set(position[0], 0.14, position[1]);
  for (const side of [-1, 1]) {
    const shift = (p: Point): Point =>
      r.horizontal ? [p[0], p[1] + side * 0.735] : [p[0] + side * 0.735, p[1]];
    if (tested && !parade) deckLine(scene, '#735e4e', shift(entrance), shift(stop), 0.19, 0.055, 0.028);
  }
  if (!bench.complete) {
    if (bench.direct) {
      const compass = group(scene, 2.68, 0.12, 3.26);
      cylinder(compass, darkWood, 0, 0.07, 0, 1.43, 0.14, 1.43, 32);
      cylinder(compass, cream, 0, 0.16, 0, 1.35, 0.06, 1.35, 32);
      plaque(compass, `${letters[r.col]}${r.row + 1}`, 0, 0.2, 0, 0.77, 144, 0.66);
      for (const [dx, dz, name, mark] of [[0, -1, 'north', 'N'], [-1, 0, 'west', 'W'], [1, 0, 'east', 'E'], [0, 1, 'south', 'S']] as const) {
        const col = r.col + dx, row = r.row + dz;
        const disabled = col < 0 || col > 4 || row < 0 || row > 3;
        const button = group(compass, dx * 0.86, 0.27, dz * 0.86);
        box(button, disabled ? '#77837c' : navy, 0, 0, 0, 0.88, 0.13, 0.88);
        const arrow = group(button, 0, 0.083, -0.14);
        arrow.rotation.y = Math.atan2(-dx, -dz);
        box(arrow, cream, 0, 0, 0.09, 0.1, 0.025, 0.35);
        for (const s of [-1, 1]) {
          const tip = box(arrow, cream, s * 0.09, 0, -0.07, 0.11, 0.025, 0.25);
          tip.rotation.y = s * -Math.PI / 4;
        }
        plaque(button, mark, 0, 0.085, 0.24, 0.64, 128, 0.31);
        actions.push({
          ...action(`VI07-step-${name}`, `Move one square ${name} from ${letters[r.col]}${r.row + 1}`, button,
            () => bench.edit({ col, row }, 'cardinal displacement')),
          disabled,
        });
      }
    }
  } else {
    const gathering = group(
      scene,
      entrance[0] + (r.horizontal ? 0 : -1.75),
      0.12,
      entrance[1] + (r.horizontal ? 1.5 : 0.55),
    );
    const pole = flag(gathering, 1, coral, 0, 1.24, 0);
    cylinder(gathering, wood, 0, 0.68, 0, 0.04, 1.35);
    actions.push(
      action('VI07-pull-cart', 'Pull cart', cart, () => bench.play(1), true),
    );
    actions.push(
      action('VI07-parade', 'Lead parade', gathering, () => bench.play(2), true),
    );
    pole.rotation.x = 0.34;
  }
  const people = [
    neighbour(scene, 41, -2.88, 3.02, 0.94),
    neighbour(scene, 53, -2.0, 3.16, 0.94),
    neighbour(scene, 65, -1.10, 3.08, 0.94),
  ];
  people.forEach(person => {
    person.root.rotation.y = Math.atan2(seat.position.x - person.root.position.x,
      seat.position.z - person.root.position.z);
  });
  function paradePosition(person: (typeof people)[number], i: number, progress: number) {
    const offset = (i - 1) * 0.73;
    person.root.position.set(
      T.MathUtils.lerp(entrance[0], exit[0], progress) + (r.horizontal ? 0 : offset),
      0,
      T.MathUtils.lerp(entrance[1], exit[1], progress) + (r.horizontal ? offset : 0),
    );
    person.root.rotation.y = r.horizontal ? Math.PI / 2 : 0;
  }
  if (parade) people.forEach((person, i) => paradePosition(person, i, 1));
  let began: number | undefined;
  return {
    scene,
    actions,
    focus: [0, bench.direct ? 0.5 : 0.1, 9.1, bench.direct ? 8.5 : 7.65],
    message: bench.complete
      ? 'Both squares of the lane are clear. Pull the cart or lead the parade.'
      : `Clear both yellow ${r.horizontal ? 'rows' : 'columns'} between the gates. ${bench.direct ? 'Move the bench with the compass arrows.' : 'Tap a tile to slide the bench or tap the bench to turn it.'}`,
    animate(t) {
      began ??= t;
      const elapsed = t - began;
      const f = Math.min(1, elapsed / 2.9);
      if (tested && !parade) {
        cart.position.x = T.MathUtils.lerp(entrance[0], stop[0], f);
        cart.position.z = T.MathUtils.lerp(entrance[1], stop[1], f);
        const travelled = Math.hypot(stop[0] - entrance[0], stop[1] - entrance[1]) * f;
        for (const wheel of spokes) wheel.rotation.z = -travelled / (0.14 * 1.15);
      }
      people.forEach((person, i) => {
        if (parade) {
          const progress = T.MathUtils.clamp((elapsed - i * 0.23) / 2.9, 0, 1);
          paradePosition(person, i, progress);
          const speed = Math.hypot(exit[0] - entrance[0], exit[1] - entrance[1]) / 2.9;
          person.gesture(t, progress > 0 && progress < 1 ? 'walk' : 'idle', speed / 0.94);
        } else if (bench.tested && !r.ok && i === 0) {
          person.gesture(t, elapsed < 2.2 ? 'point' : 'idle');
        } else if (bench.complete && i === 0) {
          person.gesture(t, elapsed >= 2.9 && elapsed < 4.9 ? 'cheer' : 'idle');
        } else person.gesture(t, 'idle');
      });
    },
  };
}

function shadeProblem(round: number, level: number) {
  return pick(round, level, [
    { w: 3, h: 3, wide: 2, deep: 3 },
    { w: 4, h: 3, wide: 3, deep: 3 },
    { w: 4, h: 4, wide: 3, deep: 4 },
  ]);
}
function shadeResult(plan: Plan, round: number, level: number) {
  const p = shadeProblem(round, level);
  const canvases = [
    { x: n(plan.ax, p.w - 1), y: n(plan.ay, p.h - 1), rot: n(plan.ar, 1) },
    { x: n(plan.bx, p.w - 1), y: n(plan.by, p.h - 1), rot: n(plan.br, 1) },
  ].map((c) => ({ ...c, w: c.rot ? p.deep : p.wide, h: c.rot ? p.wide : p.deep }));
  const covered = new Set<number>();
  let inside = true;
  for (const c of canvases) {
    for (let x = c.x; x < c.x + c.w; x++)
      for (let y = c.y; y < c.y + c.h; y++) {
        if (x < 0 || x >= p.w || y < 0 || y >= p.h) inside = false;
        else covered.add(y * p.w + x);
      }
  }
  return { ...p, canvases, covered, inside, ok: inside && covered.size === p.w * p.h };
}
function shadeCheck(plan: Plan, round: number, level: number) {
  const r = shadeResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { area: r.ok },
    feedback: r.ok
      ? `All ${r.w * r.h} square metres are shaded. Overlapping cloth covers the same squares only once.`
      : !r.inside
        ? 'A canopy runs off the marked picnic mat. Slide or rotate it within the grid.'
        : `${r.covered.size} squares are shaded and ${r.w * r.h - r.covered.size} remain bright. Move the overlapping canopy.`,
  };
}
function shadeFrame(bench: Bench): PlaceFrame {
  const r = shadeResult(bench.plan, bench.round, bench.level);
  const scene = workSquare('Picnic mat and overlapping canopies');
  const actions: Action[] = [];
  const unit = 1.33;
  const selected = n(bench.plan.selected, 1);
  const prefix = selected ? 'b' : 'a';
  const centerZ = -1.04;
  const at = (x: number, y: number): Point => [(x - (r.w - 1) / 2) * unit, (y - (r.h - 1) / 2) * unit + centerZ];
  box(scene, '#354844', 0, 0.091, centerZ, r.w * unit + 0.08, 0.064, r.h * unit + 0.08).name = 'Tile backing';
  for (let y = 0; y < r.h; y++)
    for (let x = 0; x < r.w; x++) {
      const [px, pz] = at(x, y);
      const covers = r.canvases.map(c => x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h);
      const cell = squareTile(scene, px, pz, unit - 0.07,
        covers.every(Boolean) ? '#578380' : covers.some(Boolean) ? '#9cb68e' : '#f1ca70');
      // Each cloth leaves a coloured hem on the squares below. In an overlap both hems
      // are visible, yet the square is still only one grid cell.
      covers.forEach((covered, i) => {
        if (covered) box(cell, i ? '#315e95' : '#b55236', 0, 0.053, i ? 0.46 : -0.46, 0.74, 0.012, 0.14);
      });
      if (!bench.complete)
        actions.push(
          action(
            `VI08-anchor-${x + 1}-${y + 1}`,
            `Move canopy ${selected ? 'B' : 'A'} top corner to column ${x + 1}, row ${y + 1}`,
            cell,
            () =>
              bench.edit(
                { [prefix + 'x']: x, [prefix + 'y']: y },
                bench.direct ? 'named corner' : 'canopy slide',
              ),
          ),
        );
      if (y === 0) {
        box(scene, cream, px, 0.12, pz - unit * 0.74, 0.6, 0.08, 0.55);
        metres(scene, x + 1, px, 0.17, pz - unit * 0.74, 0.47);
      }
      if (x === 0) {
        box(scene, cream, px - unit * 0.74, 0.12, pz, 0.43, 0.08, 0.64);
        metres(scene, y + 1, px - unit * 0.74, 0.17, pz, 0.47);
      }
    }
  const roofs: T.Group[] = [];
  for (const [i, c] of r.canvases.entries()) {
    const [x, z] = at(c.x + (c.w - 1) / 2, c.y + (c.h - 1) / 2);
    const canopy = group(scene, x, 0.15, z);
    const cloth = i === 0 ? '#b55236' : '#315e95';
    const roofHeight = 1.66 + i * 0.15;
    const top = box(canopy, cloth, 0, roofHeight, 0, c.w * unit, 0.09, c.h * unit);
    top.material.transparent = true;
    top.material.opacity = 0.12;
    top.material.depthWrite = false;
    top.castShadow = false;
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        cylinder(
          canopy,
          darkWood,
          sx * ((c.w * unit) / 2 - 0.08),
          roofHeight / 2,
          sz * ((c.h * unit) / 2 - 0.08),
          0.055,
          roofHeight,
        );
        box(
          canopy,
          cream,
          sx * ((c.w * unit) / 2 - 0.08),
          0.11,
          sz * ((c.h * unit) / 2 - 0.08),
          0.13,
          0.12,
          0.13,
        );
      }
    for (const s of [-1, 1]) {
      box(canopy, cloth, 0, roofHeight - 0.07, (s * c.h * unit) / 2, c.w * unit, 0.16, 0.10);
      box(canopy, cloth, (s * c.w * unit) / 2, roofHeight - 0.07, 0, 0.10, 0.16, c.h * unit);
    }
    plaque(canopy, i === 0 ? 'A' : 'B', (i ? 0.25 : -0.25) * c.w * unit,
      roofHeight + 0.05, c.h * unit / 2 - 0.06, 0.77, 144, 0.55);
    roofs.push(canopy);
  }
  if (!bench.complete) {
    for (let i = 0; i < 2; i++) {
      const handle = group(scene, (i - 0.5) * 2.1 - 0.9, 0.12, bench.direct ? 2.15 : 2.83);
      box(handle, selected === i ? '#4e816e' : wood, 0, 0.11, 0, 1.95, 0.22, 1.07);
      const fabricColour = i === 0 ? '#b55236' : '#315e95';
      for (let fold = 0; fold < 3; fold++) {
        box(handle, fabricColour, fold * 0.04 - 0.05, 0.26 + fold * 0.055, -0.18, 1.3 - fold * 0.11, 0.075, 0.53);
      }
      plaque(handle, i === 0 ? 'Cloth A' : 'Cloth B', 0, 0.27, 0.34, 1.65, 320, 0.42);
      actions.push(
        action(
          `VI08-select-${i}`,
          `Select canopy ${i === 0 ? 'A' : 'B'}`,
          handle,
          () => bench.edit({ selected: i }, 'canopy handle'),
          false,
          false,
          selected === i,
        ),
      );
    }
    const turn = group(scene, 2.46, 0.12, bench.direct ? 2.15 : 2.83);
    box(turn, navy, 0, 0.12, 0, 1.64, 0.24, 1.07);
    const swivel = box(turn, selected ? '#315e95' : '#b55236', 0, 0.33, -0.11, 0.89, 0.12, 0.46);
    swivel.rotation.y = r.canvases[selected]!.rot ? Math.PI / 2 : 0;
    plaque(turn, 'Turn', 0, 0.29, 0.34, 1.35, 240, 0.42);
    actions.push(
      action(
        'VI08-rotate',
        'Turn cloth',
        turn,
        () =>
          bench.edit(
            { [prefix + 'r']: bench.plan[prefix + 'r'] ? 0 : 1 },
            bench.direct ? 'rotation' : 'canopy swivel',
          ),
        false,
      ),
    );
    if (bench.direct) {
      // Two full-size measuring strips sit immediately in front of the cloths.
      const ledger = group(scene, 0, 0.12, 3.68);
      box(ledger, wood, 0, 0.10, 0, 6.38, 0.2, 1.89);
      const moving = r.canvases[selected]!, fixed = r.canvases[1 - selected]!;
      for (const [row, axis, dimension, limit, term] of [
        [0, 'x', 'w', r.w, 'columns'], [1, 'y', 'h', r.h, 'rows'],
      ] as const) {
        const z = (row - 0.5) * 0.92;
        const shared = Math.max(0, Math.min(moving[axis] + moving[dimension], fixed[axis] + fixed[dimension])
          - Math.max(moving[axis], fixed[axis]));
        const count = Math.min(moving[dimension], fixed[dimension]);
        plaque(ledger, term === 'columns' ? 'Columns' : 'Rows', -2.16, 0.23, z, 1.78, 320, 0.67);
        for (let overlap = 0; overlap <= count; overlap++) {
          // Align the moving canopy to the far edge of the other one.
          // A prediction may leave a bright gap or hang over the mat.
          const next = fixed[axis] + fixed[dimension] - overlap;
          const disabled = next < 0 || next >= limit;
          const pad = group(ledger, -0.9 + overlap * 0.88, 0.25, z);
          const active = overlap === shared;
          box(pad, active ? navy : disabled ? '#b6b5a6' : cream, 0, 0, 0, 0.8, 0.10, 0.8);
          metres(pad, overlap, 0, 0.061, 0, 0.57, active ? cream : navy);
          actions.push({
            ...action(`VI08-overlap-${term}-${overlap}`,
              `Set ${overlap} shared ${term} between canopies`, pad,
              () => bench.edit({ [prefix + axis]: next }, 'overlap dimensions')),
            disabled,
          });
        }
      }
    }
  } else {
    const basket = group(scene, -2.82, 0.12, 2.55);
    box(basket, wood, 0, 0.18, 0, 0.83, 0.36, 0.75);
    for (let i = -1; i <= 1; i++) apple(basket, i * 0.21, 0.38, 0);
    const fabric = group(scene, 2.82, 0.12, 2.55);
    box(fabric, teal, 0, 0.12, 0, 1.24, 0.23, 0.91);
    for (let i = -1; i <= 1; i++) box(fabric, i % 2 ? gold : coral, i * 0.33, 0.27, 0, 0.3, 0.09, 0.65);
    actions.push(action('VI08-picnic', 'Have a picnic', basket, () => bench.play(1), true));
    actions.push(
      action('VI08-fabric', 'Change cloth', fabric, () => bench.play(2), true),
    );
    if (bench.use === 1) {
      worktable(scene, 0, -0.25, 1.35, 1.05, 0.52);
      for (let i = -1; i <= 1; i++) apple(scene, i * 0.29, 0.78, -0.22);
    }
    if (bench.use === 2) {
      roofs.forEach((roof, i) => {
        const top = roof.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
        const c = r.canvases[i]!;
        const colour = i === 0 ? (bench.plays % 2 ? gold : teal) : bench.plays % 2 ? teal : coral;
        top.material.color.set(colour);
        top.material.opacity = 0.36;
        for (let stripe = 0; stripe < c.w; stripe++) {
          const ribbon = box(roof, colour === teal ? cream : teal, (stripe - (c.w - 1) / 2) * unit,
            top.position.y + 0.061, 0, 0.16, 0.025, c.h * unit);
          ribbon.material.transparent = true;
          ribbon.material.opacity = 0.72;
          ribbon.material.depthWrite = false;
          ribbon.castShadow = false;
        }
      });
    }
  }
  const people = [neighbour(scene, 12, -3.62, -0.71, 0.95), neighbour(scene, 29, 3.62, -0.71, 0.95)];
  if (bench.complete && bench.use === 1) people.forEach((person, i) => {
    person.root.position.x = i ? 0.97 : -0.97;
    person.root.rotation.y = i ? -Math.PI / 2 : Math.PI / 2;
  });
  return {
    scene,
    actions,
    focus: [0, bench.direct ? 0.25 : -0.2, 8.7, bench.direct ? 8.75 : 7.65],
    message: bench.complete
      ? 'Every square of the mat is shady. Move the picnic or try different cloth patterns.'
      : `Shade the ${r.w} × ${r.h} metre mat with two ${r.wide} × ${r.deep} canopies. ${bench.direct ? 'Choose shared columns and rows. Count overlap once.' : 'Choose a cloth, then tap a square to move it.'}`,
    animate(t) {
      people.forEach((person, i) => {
        if (bench.complete && bench.use === 1) {
          const f = Math.min(1, t * 0.45);
          person.root.position.x = T.MathUtils.lerp(i ? 3.62 : -3.62, i ? 0.97 : -0.97, f);
          person.root.rotation.y = i ? -Math.PI / 2 : Math.PI / 2;
          person.gesture(t, f < 1 ? 'walk' : 'idle', 2.65 * 0.45 / 0.95);
        } else person.gesture(t, 'idle');
      });
    },
  };
}

function flagProblem(round: number, level: number) {
  return pick(round, level, [{ first: 5 }, { first: 3 }, { first: 7 }]);
}
function flagResult(plan: Plan, round: number, level: number) {
  const p = flagProblem(round, level);
  const values = Array.from({ length: 12 }, (_, i) => n(plan['h' + i], 3));
  const wrong = values.findIndex((v, i) => v !== (i % 3) + 1);
  return { ...p, values, wrong, ok: wrong < 0 };
}
function flagCheck(plan: Plan, round: number, level: number) {
  const r = flagResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { pattern: r.ok },
    feedback: r.ok
      ? 'Both stalls share one continuous flag rhythm.'
      : r.values[r.wrong] === 0
        ? `Hook ${r.wrong + 1} is still empty. Carry the motif over from the first stall.`
        : `Hook ${r.wrong + 1} disagrees with the continuing rhythm. Follow the motif across the break.`,
  };
}
function flagFrame(bench: Bench): PlaceFrame {
  const r = flagResult(bench.plan, bench.round, bench.level);
  const scene = marketSquare('Two market stalls and the drum line');
  const actions: Action[] = [];
  const start = -3.78,
    step = 0.69;
  for (const x of [-4.13, 0.0, 4.13]) cylinder(scene, darkWood, x, 1.04, -0.75, 0.065, 2.08);
  rod(scene, cream, new T.Vector3(-4.13, 1.97, -0.75), new T.Vector3(4.13, 1.97, -0.75), 0.022);
  const flags: T.Group[] = [];
  for (let i = 0; i < 12; i++) {
    const x = start + i * step;
    const hook = group(scene, x, 1.97, -0.74);
    cylinder(hook, brass, 0, 0.07, 0, 0.044, 0.12);
    const v = r.values[i]!;
    if (v) {
      const colour =
        bench.complete && bench.use === 2 ? motifColours[(v + bench.plays) % 3]! : motifColours[v - 1]!;
      flags.push(flag(hook, v, colour));
    }
    plaque(scene, String(i + 1), x, 0.19, -0.07, 0.56);
    if (bench.tested && r.wrong === i) box(scene, red, x, 0.16, 0.25, 0.56, 0.1, 0.1);
    if (!bench.complete && i >= r.first)
      actions.push(
        action(
          `VI09-hook-${i + 1}`,
          `Clip ${motifNames[n(bench.plan.selected, 3, 1) - 1]} on hook ${i + 1}`,
          hook,
          () =>
            bench.edit(
              { ['h' + i]: Math.max(1, n(bench.plan.selected, 3, 1)) },
              bench.direct ? 'flag list' : 'flag clip',
            ),
        ),
      );
  }
  const stallA = worktable(scene, -2.75, -2.35, 2.18, 0.94, 0.72);
  const stallB = worktable(scene, 2.75, -2.35, 2.18, 0.94, 0.72);
  plaque(stallA, 'First stall', 0, 0.91, 0, 1.41);
  plaque(stallB, 'Second stall', 0, 0.91, 0, 1.7);
  if (!bench.complete) {
    for (let i = 0; i < 3; i++) {
      const stock = group(scene, (i - 1) * 1.7, 0.12, 1.1);
      box(stock, bench.plan.selected === i + 1 ? '#bbd2b5' : wood, 0, 0.13, 0, 1.56, 0.26, 1.12);
      flag(stock, i + 1, motifColours[i]!, 0, 0.94, -0.2);
      plaque(stock, motifNames[i]!, 0, 0.3, 0.38, 1.2);
      actions.push(
        action(
          `VI09-flag-${i + 1}`,
          `Select a ${motifNames[i]} flag`,
          stock,
          () => bench.edit({ selected: i + 1 }, 'flag stock'),
          false,
          false,
          bench.plan.selected === i + 1,
        ),
      );
      const stamp = group(scene, (i - 1) * 2.12, 0.12, 2.77);
      box(stamp, navy, 0, 0.13, 0, 1.97, 0.26, 1.26);
      if (bench.direct) {
        plaque(stamp, String(i), 0, 0.3, -0.12, 1.46);
        plaque(stamp, 'Left over', 0, 0.3, 0.46, 1.61);
      } else {
        for (let j = 0; j < 3; j++)
          flag(stamp, ((i + j) % 3) + 1, motifColours[(i + j) % 3]!, (j - 1) * 0.53, 0.78, -0.09);
        plaque(stamp, 'Stamp motif', 0, 0.3, 0.46, 1.61);
      }
      actions.push(
        action(bench.direct ? `VI09-remainder-${i}` : `VI09-phase-${i}`,
          bench.direct ? `${i} flags left after grouping the first ${r.first} in threes`
            : `Stamp the second stall starting with ${motifNames[i]}`, stamp, () => {
          const patch: Plan = {};
          for (let j = r.first; j < 12; j++) patch['h' + j] = ((i + j - r.first) % 3) + 1;
          bench.edit(patch, bench.direct ? 'remainder after complete motifs' : 'three-flag stamp');
        }),
      );
    }
  } else {
    const band = bandstand(scene, -2.15, 1.75);
    const free = group(scene, 2.36, 0.12, 1.76);
    box(free, wood, 0, 0.14, 0, 1.46, 0.28, 0.91);
    for (let i = 0; i < 3; i++) flag(free, i + 1, motifColours[i]!, (i - 1) * 0.4, 0.9, 0);
    actions.push(
      action('VI09-play-line', 'Play the exact flag line on the bandstand', band, () => bench.play(1), true),
    );
    actions.push(
      action('VI09-compose', 'Compose a new line of coloured flags', free, () => bench.play(2), true),
    );
  }
  const players = [neighbour(scene, 42, -2.4, 2.0), neighbour(scene, 62, 2.62, 2.02)];
  return {
    scene,
    actions,
    focus: [0, -0.1, 10.5, 8],
    message: bench.complete
      ? 'Both stalls are in rhythm. Play your flag line or compose another.'
      : `Continue triangle, square, fishtail across the break. The second stall starts at hook ${r.first + 1}.${bench.direct ? ` How many of the first ${r.first} flags are left over after complete groups of 3? Predict the remainder to continue the pattern.` : ''}`,
    animate(t) {
      flags.forEach((f, i) => (f.rotation.x = 0.22 * Math.sin(t * 3 + i * 0.34)));
      players.forEach((person, i) => {
        person.gesture(t, bench.complete && bench.plays ? 'cheer' : 'idle');
        if (bench.complete && bench.use === 1) person.root.rotation.y = 0.25 * Math.sin(t * 2 + i);
      });
    },
  };
}

function handoverProblem(round: number, level: number) {
  return pick(round, level, [
    { open: 10 * 60 + 45, duration: 25 },
    { open: 9 * 60 + 50, duration: 35 },
    { open: 12 * 60 + 40, duration: 35 },
  ]);
}
function handoverCheck(plan: Plan, round: number, level: number) {
  const p = handoverProblem(round, level);
  const end = p.open + p.duration;
  const chosen = plan.when ?? p.open;
  const ok = chosen === end;
  return {
    ok,
    skills: { time: ok },
    feedback: ok
      ? `The postie takes over at ${time(end)}, just as the gardener finishes.`
      : chosen < end
        ? `The two aprons overlap for ${end - chosen} minutes. The gardener is still working.`
        : `The stall is left unattended for ${chosen - end} minutes. Move the handover back to the finish.`,
  };
}
function clockButtons(
  scene: T.Group,
  actions: Action[],
  bench: Bench,
  id: string,
  key: string,
  current: number,
  x = 2.72,
  z = 1.55,
) {
  for (const amount of [-5, 5]) {
    const pad = group(scene, x + Math.sign(amount) * 0.77, 0.12, z);
    box(pad, teal, 0, 0.13, 0, 1.43, 0.26, 1.14);
    plaque(pad, amount > 0 ? '+5 min' : '−5 min', 0, 0.29, 0, 1.26);
    actions.push(
      action(
        `${id}-${amount > 0 ? 'later' : 'earlier'}`,
        `${amount > 0 ? 'Wind forward' : 'Wind back'} five minutes`,
        pad,
        () =>
          bench.edit(
            { [key]: Math.max(0, Math.min(1435, current + amount)) },
            bench.direct ? 'clock digits' : 'minute hand',
          ),
      ),
    );
  }
  if (bench.direct) {
    for (const amount of [-60, 60]) {
      const pad = group(scene, x + Math.sign(amount) * 0.77, 0.12, z + 1.33);
      box(pad, navy, 0, 0.13, 0, 1.43, 0.26, 1.12);
      plaque(pad, amount > 0 ? '+1 hour' : '−1 hour', 0, 0.29, 0, 1.26);
      actions.push(
        action(
          `${id}-${amount > 0 ? 'hour-up' : 'hour-down'}`,
          `${amount > 0 ? 'Advance' : 'Return'} one hour`,
          pad,
          () => bench.edit({ [key]: Math.max(0, Math.min(1435, current + amount)) }, 'clock digits'),
        ),
      );
    }
  }
}
function taskStrip(parent: T.Group, x: number, z: number, width: number, colour: string, name: string) {
  const root = group(parent, x, 0.12, z);
  box(root, colour, 0, 0.13, 0, width, 0.24, 0.63);
  plaque(root, name, 0, 0.28, 0, width - 0.05);
  return root;
}
function handoverFrame(bench: Bench): PlaceFrame {
  const p = handoverProblem(bench.round, bench.level);
  const chosen = n(bench.plan.when, 1435, p.open);
  const finish = p.open + p.duration;
  const scene = marketSquare('Gardener and postie morning clock');
  const actions: Action[] = [];
  const dial = clock(scene, -1.71, 1.31, chosen, 1.47);
  plaque(dial.root, time(chosen), 0, 0.31, 1.73, 1.65);
  const stall = worktable(scene, 0.08, -2.26, 2.83, 1.14, 0.72);
  for (let i = -1; i <= 1; i++) seedPot(stall, i * 0.51, 0.12, 0.82).scale.setScalar(0.72);
  const gardener = neighbour(scene, 21, -1.54, -2.1, 0.91);
  const postie = neighbour(scene, 55, 1.51, -2.08, 0.91);
  const plateBoard = group(scene, 2.85, 0.12, -0.53);
  box(plateBoard, navy, 0, 0.12, 0, 2.81, 0.24, 1.76);
  plaque(plateBoard, 'Opens ' + time(p.open), 0, 0.29, -0.55, 2.61);
  plaque(plateBoard, p.duration + ' minutes gardening', 0, 0.29, 0, 2.61);
  plaque(
    plateBoard,
    bench.tested || bench.complete ? 'Finish ' + time(finish) : 'Finish covered',
    0,
    0.29,
    0.55,
    2.61,
  );
  if (!bench.complete) clockButtons(scene, actions, bench, 'VI10', 'when', chosen, 2.85, 1.2);
  const bell = group(scene, 3.33, 0.13, 2.85);
  for (const s of [-1, 1]) box(bell, darkWood, s * 0.36, 0.62, 0, 0.09, 1.24, 0.11);
  box(bell, wood, 0, 1.22, 0, 0.86, 0.14, 0.13);
  const clapper = group(bell, 0, 1.08, 0);
  cylinder(clapper, brass, 0, -0.18, 0, 0.28, 0.35, 0.12, 16);
  cylinder(clapper, navy, 0, -0.4, 0, 0.055, 0.17);
  if (bench.complete) {
    actions.push(action('VI10-ring', 'Ring the handover bell', bell, () => bench.play(1), true));
    actions.push(
      action('VI10-swap', 'Swap the neighbours for another shift', stall, () => bench.play(2), true),
    );
    if (bench.use === 2) {
      gardener.root.position.x = 1.51;
      postie.root.position.x = -1.54;
    }
  }
  if (bench.tested || bench.complete) {
    const scale = 0.07,
      base = -2.9;
    const ends = [p.open, Math.min(finish, chosen), Math.max(finish, chosen)];
    const g = taskStrip(scene, base + (p.duration * scale) / 2, -0.52, p.duration * scale, teal, 'Gardener');
    const offset = Math.max(-0.55, (chosen - p.open) * scale);
    const q = taskStrip(scene, base + offset + 0.56, 0.19, 1.2, coral, 'Postie');
    if (chosen < finish)
      deckLine(
        scene,
        red,
        [base + offset, -0.13],
        [base + (finish - p.open) * scale, -0.13],
        0.17,
        0.12,
        0.04,
      );
    void g;
    void q;
    void ends;
  }
  return {
    scene,
    actions,
    focus: [0, -0.15, 10.5, 8.05],
    message: bench.complete
      ? 'The exact handover is ready. Ring the bell or rehearse a swapped shift.'
      : `The stall opens at ${time(p.open)}. The gardener stays ${p.duration} minutes. Set the postie’s takeover.`,
    animate(t) {
      if (bench.complete && bench.use === 1) clapper.rotation.z = 0.56 * Math.sin(t * 8);
      if (bench.complete && bench.use === 2) {
        gardener.root.position.x = T.MathUtils.lerp(-1.54, 1.51, Math.min(1, t * 0.5));
        postie.root.position.x = -gardener.root.position.x;
      }
      gardener.gesture(t, bench.tested && chosen !== finish ? 'point' : 'idle');
      postie.gesture(t, bench.complete ? 'wave' : bench.tested ? 'point' : 'idle');
    },
  };
}

function callProblem(round: number, level: number) {
  return pick(round, level, [
    {
      bandStart: 14 * 60 + 10,
      bandEnd: 14 * 60 + 25,
      first: 14 * 60,
      last: 14 * 60 + 35,
      duration: 10,
      travel: 0,
    },
    {
      bandStart: 14 * 60 + 15,
      bandEnd: 14 * 60 + 30,
      first: 14 * 60,
      last: 14 * 60 + 45,
      duration: 10,
      travel: 5,
    },
    {
      bandStart: 13 * 60 + 50,
      bandEnd: 14 * 60 + 5,
      first: 13 * 60 + 30,
      last: 14 * 60 + 20,
      duration: 15,
      travel: 5,
    },
  ]);
}
function callResult(plan: Plan, round: number, level: number) {
  const p = callProblem(round, level);
  const start = plan.start ?? p.bandStart,
    end = start + p.duration;
  const inside = Number.isSafeInteger(start) && start >= p.first && end <= p.last;
  const before = end + p.travel <= p.bandStart;
  const after = start >= p.bandEnd + p.travel;
  return { ...p, start, end, inside, before, after, ok: inside && (before || after) };
}
function callCheck(plan: Plan, round: number, level: number) {
  const r = callResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { time: r.ok },
    feedback: r.ok
      ? 'The mechanic has an uninterrupted fountain slot and can reach both calls.'
      : !r.inside
        ? 'The fountain slot runs outside its available window.'
        : r.travel
          ? 'Leave an uninterrupted gap for the fountain and enough time to walk between the calls.'
          : 'Both the band and fountain call for the mechanic at the same time. Move the whole fountain strip.',
  };
}
function callFrame(bench: Bench): PlaceFrame {
  const r = callResult(bench.plan, bench.round, bench.level);
  const scene = marketSquare('Mechanic’s calls at bandstand and fountain');
  const actions: Action[] = [];
  const stage = bandstand(scene, -2.6, -2.16);
  const pool = fountain(scene, 2.67, -1.78);
  const mechanic = neighbour(scene, 11, 0, -1.9, 0.92);
  const conductor = neighbour(scene, 44, -3.0, -0.85, 0.82);
  const helper = neighbour(scene, 73, 3.15, -0.52, 0.82);
  const slots = Math.round((r.last - r.first) / 5);
  const step = Math.min(1.26, 7.05 / slots);
  const xAt = (value: number) => ((value - r.first) / 5) * step - (slots * step) / 2;
  taskStrip(
    scene,
    (xAt(r.bandStart) + xAt(r.bandEnd)) / 2,
    0.25,
    ((r.bandEnd - r.bandStart) / 5) * step,
    teal,
    'Band call',
  );
  taskStrip(scene, (xAt(r.start) + xAt(r.end)) / 2, 1.22, (r.duration / 5) * step, coral, 'Fountain');
  if (bench.tested && !r.ok) {
    const begin = Math.max(r.start, r.bandStart),
      end = Math.min(r.end, r.bandEnd);
    if (begin < end) deckLine(scene, red, [xAt(begin), 0.71], [xAt(end), 0.71], 0.21, 0.12, 0.06);
  }
  for (let i = 0; i <= slots; i++) {
    const when = r.first + i * 5;
    const marker = group(scene, xAt(when), 0.12, 2.12);
    box(marker, when === r.start ? teal : cream, 0, 0.11, 0, step - 0.045, 0.24, 0.98);
    plaque(marker, time(when), 0, 0.26, 0, step - 0.08);
    if (!bench.complete)
      actions.push(
        action(
          `VI11-start-${when}`,
          `Move fountain strip to ${time(when)}`,
          marker,
          () => bench.edit({ start: when }, bench.direct ? 'start time' : 'shift strip'),
          false,
          false,
          r.start === when,
        ),
      );
  }
  if (!bench.complete) {
    if (bench.direct) {
      // Work back from an entered finish, leaving the required uninterrupted
      // duration on the schedule. Incorrect predictions still run the test.
      for (let finish = r.first + r.duration; finish <= r.last; finish += 5) {
        const pad = group(scene, xAt(finish), 0.12, 3.25);
        box(pad, finish === r.end ? teal : navy, 0, 0.13, 0, step - 0.045, 0.26, 0.95);
        plaque(pad, time(finish), 0, 0.29, 0, step - 0.08);
        actions.push(action(`VI11-finish-${finish}`,
          `Finish at ${time(finish)} after a ${r.duration}-minute fountain call`,
          pad, () => bench.edit({ start: finish - r.duration }, 'backward finish calculation'),
          false, false, finish === r.end));
      }
    } else {
      const control = group(scene, 0, 0.12, 3.35);
      box(control, wood, 0, 0.14, 0, 2.7, 0.26, 0.94);
      plaque(control, 'Fountain slot', 0, 0.3, 0, 2.36);
      for (const s of [-1, 1]) {
        const button = group(scene, s * 2.06, 0.12, 3.35);
        box(button, navy, 0, 0.13, 0, 1.25, 0.26, 1.0);
        plaque(button, s > 0 ? '+5 min' : '−5 min', 0, 0.29, 0, 1.2);
        actions.push(
          action(
            `VI11-${s > 0 ? 'later' : 'earlier'}`,
            `Slide fountain strip ${s > 0 ? 'later' : 'earlier'} five minutes`,
            button,
            () => bench.edit({ start: Math.max(r.first, Math.min(r.last, r.start + s * 5)) }, 'shift strip'),
          ),
        );
      }
    }
  } else {
    actions.push(
      action('VI11-fountain', 'Start the restored fountain', pool.root, () => bench.play(1), true),
    );
    actions.push(
      action('VI11-dance', 'Turn the jets into a bandstand dance', stage, () => bench.play(2), true),
    );
  }
  // Walk between the edges of the structures in the player's chosen
  // order. The cursor runs along both work strips, including travel time.
  const bandEdge = -1.12,
    poolEdge = 1.48;
  const from = r.before ? poolEdge : bandEdge;
  const to = r.before ? bandEdge : poolEdge;
  const firstEnd = r.before ? r.end : r.bandEnd;
  const lastStart = r.before ? r.bandStart : r.start;
  const minuteHand = group(scene, xAt(r.last), 0.42, 0.73);
  box(minuteHand, gold, 0, 0, 0, 0.065, 0.06, 1.9);
  minuteHand.visible = bench.complete;
  if (bench.complete) {
    mechanic.root.position.x = to;
    mechanic.root.rotation.y = (Math.sign(to) * Math.PI) / 2;
  }
  pool.flow(0, bench.complete, bench.use === 2 ? 2 : 0);
  return {
    scene,
    actions,
    focus: [0, -0.2, 10.5, 8.25],
    message: bench.complete
      ? 'Both calls are covered. Run the fountain or dance to its jets with the band.'
      : `Band: ${time(r.bandStart)}–${time(r.bandEnd)}. Fountain needs ${r.duration} minutes between ${time(r.first)} and ${time(r.last)}${r.travel ? ', plus ' + r.travel + ' minutes between calls' : ''}.${bench.direct ? ' On the lower row choose a finish time and work backwards by the fountain duration.' : ''}`,
    animate(t) {
      if (bench.complete) {
        const changeAt = (firstEnd - r.first) * 0.16;
        const crossing = Math.max(1.55, (lastStart - firstEnd) * 0.16);
        const fraction = T.MathUtils.clamp((t - changeAt) / crossing, 0, 1);
        const now =
          t < changeAt
            ? r.first + t / 0.16
            : fraction < 1
              ? T.MathUtils.lerp(firstEnd, lastStart, fraction)
              : Math.min(r.last, lastStart + (t - changeAt - crossing) / 0.16);
        minuteHand.position.x = xAt(now);
        const walking = fraction > 0 && fraction < 1;
        mechanic.root.position.x = T.MathUtils.lerp(from, to, fraction);
        mechanic.root.rotation.y = (Math.sign(fraction > 0 ? to : from) * Math.PI) / 2;
        mechanic.gesture(t, walking ? 'walk' : now < r.last ? 'point' : 'idle');
        const dancing = bench.use === 2;
        pool.flow(t, !!bench.use || now >= r.end, dancing ? 2 : 0);
        conductor.gesture(t, dancing ? 'cheer' : now >= r.bandEnd ? 'wave' : 'idle');
        helper.gesture(t, dancing ? 'cheer' : now >= r.end ? 'wave' : 'idle');
      } else {
        const clash = bench.tested && !r.ok;
        conductor.gesture(t, clash ? 'wave' : 'idle');
        helper.gesture(t, clash ? 'wave' : 'idle');
        mechanic.gesture(t, clash ? 'point' : 'idle');
      }
    },
  };
}

function voteProblem(round: number, level: number) {
  return pick(round, level, [
    { times: [16 * 60, 16 * 60 + 30, 17 * 60], votes: [2, 5, 3] },
    { times: [15 * 60 + 30, 16 * 60, 16 * 60 + 30], votes: [4, 2, 6] },
    { times: [17 * 60, 17 * 60 + 30, 18 * 60], votes: [4, 4, 3] },
  ]);
}
function voteResult(plan: Plan, round: number, level: number) {
  const p = voteProblem(round, level);
  const slot = n(plan.slot, 3);
  const attending = slot ? p.votes[slot - 1]! : 0;
  const best = Math.max(...p.votes);
  const prediction = plan.walkers === 0 || plan.walkers === attending;
  return { ...p, slot, attending, best, prediction, ok: slot > 0 && attending === best && prediction };
}
function voteCheck(plan: Plan, round: number, level: number) {
  const r = voteResult(plan, round, level);
  return {
    ok: r.ok,
    skills: { data: r.ok },
    feedback: r.ok
      ? `${r.attending} neighbours can join this walk, the largest turnout on the tally.`
      : !r.slot
        ? 'Choose one of the three walk times.'
        : !r.prediction
          ? `There are ${r.attending} votes beside that time. The same person may have voted for more than one time.`
          : `${r.best - r.attending} more neighbours could come at another time. Compare the three separate counts.`,
  };
}
function voteFrame(bench: Bench): PlaceFrame {
  const r = voteResult(bench.plan, bench.round, bench.level);
  const scene = marketSquare('Lantern walk tally and neighbours');
  const actions: Action[] = [];
  const seeds = [12, 21, 32, 43, 54, 65];
  const guests = seeds.map((seed, i) => neighbour(scene, seed, (i - 2.5) * 0.92, -2.42, 0.82));
  for (const [i, votes] of r.votes.entries()) {
    const x = (i - 1) * 2.59;
    const card = group(scene, x, 0.12, 0.62);
    box(card, r.slot === i + 1 ? '#b2cdb3' : navy, 0, 0.12, 0, 2.38, 0.24, 1.91);
    plaque(card, time(r.times[i]!), 0, 0.29, -0.66, 2.0);
    for (let j = 0; j < votes; j++) {
      const tx = ((j % 3) - 1) * 0.54,
        tz = -0.04 + Math.floor(j / 3) * 0.42;
      const token = group(card, tx, 0.29, tz);
      cylinder(token, gold, 0, 0.07, 0, 0.18, 0.14);
      cylinder(token, cream, 0, 0.19, 0, 0.085, 0.19, undefined, 12);
      box(token, coral, 0, 0.31, 0, 0.18, 0.13, 0.15);
    }
    if (!bench.complete)
      actions.push(
        action(
          `VI12-time-${i + 1}`,
          `Choose walk time ${time(r.times[i]!)}`,
          card,
          () => bench.edit({ slot: i + 1 }, bench.direct ? 'time choice' : 'vote tokens'),
          false,
          false,
          r.slot === i + 1,
        ),
      );
  }
  if (bench.direct && !bench.complete) {
    for (let i = 1; i <= 6; i++) {
      const pad = group(scene, (i - 3.5) * 1.29, 0.12, 2.84);
      box(pad, bench.plan.walkers === i ? teal : wood, 0, 0.13, 0, 1.21, 0.26, 1.16);
      metres(pad, i, 0, 0.28, 0.14, 0.36);
      actions.push(
        action(
          `VI12-walkers-${i}`,
          `Predict ${i} walkers`,
          pad,
          () => bench.edit({ walkers: i }, 'tally count'),
          false,
          false,
          bench.plan.walkers === i,
        ),
      );
    }
  }
  const lantern = group(scene, -3.66, 0.12, 2.11);
  cylinder(lantern, wood, 0, 0.72, 0, 0.065, 1.44);
  box(lantern, gold, 0, 1.37, 0, 0.39, 0.49, 0.39);
  for (const s of [-1, 1]) box(lantern, navy, s * 0.19, 1.37, 0, 0.054, 0.49, 0.42);
  const doorstep = group(scene, 3.71, 0.12, 2.12);
  box(doorstep, brick, 0, 0.19, 0, 1.13, 0.38, 0.77);
  box(doorstep, cream, 0, 0.42, 0, 1.08, 0.12, 0.81);
  plaque(doorstep, 'Show', 0, 0.5, 0, 0.88);
  const active = bench.complete || bench.tested;
  if (active) {
    guests.forEach((guest, i) => {
      guest.root.position.set(
        i < r.attending ? -2.65 + i * 0.79 : 2.75 + (i - r.attending) * 0.53,
        0,
        i < r.attending ? -2.5 : -1.64,
      );
    });
    plaque(scene, r.attending + ' walking', -1.45, 0.18, -1.44, 1.7);
    plaque(scene, 6 - r.attending + ' waiting', 3.14, 0.18, -1.05, 1.68);
  }
  if (bench.complete) {
    actions.push(
      action('VI12-walk', 'Lead the lantern walk at the chosen time', lantern, () => bench.play(1), true),
    );
    actions.push(
      action(
        'VI12-doorstep',
        'Put on a doorstep show for those waiting',
        doorstep,
        () => bench.play(2),
        true,
      ),
    );
  }
  return {
    scene,
    actions,
    focus: [0, -0.03, 10.6, 8.2],
    message: bench.complete
      ? 'The largest group can go. Lead the lights or greet the neighbours who are waiting.'
      : 'Six neighbours may mark more than one time. Compare each tally and choose the largest group for one walk.',
    animate(t) {
      guests.forEach((guest, i) => {
        if (bench.complete && bench.use === 1 && i < r.attending) {
          const f = Math.max(0, Math.min(1, (t - i * 0.17) / 3.4));
          guest.root.position.set(-2.65 + f * 5.5, 0, -2.6 + (i % 2) * 0.5);
          guest.gesture(t, f < 1 ? 'walk' : 'wave');
        } else if (bench.complete && bench.use === 2 && i >= r.attending) {
          guest.root.position.set(3.16 - (i - r.attending) * 0.56, 0, 1.15);
          guest.gesture(t, 'cheer');
        } else guest.gesture(t, active && i < r.attending ? 'wave' : 'idle');
      });
    },
  };
}

export const square: Record<string, Brief> = {
  VI07: {
    title: 'A way through',
    skill: 'direction',
    initial(round, level) {
      const p = laneProblem(round, level);
      return { col: p.col, row: p.row, rotation: p.rotation };
    },
    check: laneCheck,
    hint: () =>
      'Follow both wheel tracks from the opening to the other gate. Put both bench feet somewhere that neither wheel will reach.',
    frame: laneFrame,
  },
  VI08: {
    title: 'Put lunch in the shade',
    skill: 'area',
    initial: () => ({ ax: 0, ay: 0, ar: 0, bx: 0, by: 0, br: 0, selected: 0 }),
    check: shadeCheck,
    hint: () =>
      'Look at which squares receive no shade. Squares under both fabrics still count as only one covered square. Slide or rotate one canopy.',
    frame: shadeFrame,
  },
  VI09: {
    title: 'A pattern across two stalls',
    skill: 'pattern',
    initial(round, level) {
      const p = flagProblem(round, level);
      const plan: Plan = { selected: 1 };
      for (let i = 0; i < 12; i++) plan['h' + i] = i < p.first ? (i % 3) + 1 : 0;
      return plan;
    },
    check: flagCheck,
    hint: () =>
      'Continue the shape after the last flag on the first stall. The repeat does not start again just because a new stall begins.',
    frame: flagFrame,
  },
  VI10: {
    title: 'Morning handover',
    skill: 'time',
    initial(round, level) {
      return { when: handoverProblem(round, level).open };
    },
    check: handoverCheck,
    hint: (bench) => {
      const p = handoverProblem(bench.round, bench.level);
      return `Start the minute hand at ${time(p.open)}. Move ${p.duration} minutes in five-minute ticks, letting the hour change when it crosses twelve.`;
    },
    frame: handoverFrame,
  },
  VI11: {
    title: 'One mechanic, two calls',
    skill: 'time',
    initial(round, level) {
      return { start: callProblem(round, level).bandStart };
    },
    check: callCheck,
    hint: () =>
      'Place the whole fountain strip before or after the band’s fixed strip. Keep any travel time clear between them.',
    frame: callFrame,
  },
  VI12: {
    title: 'Bring everyone to the lights',
    skill: 'data',
    initial: () => ({ slot: 0, walkers: 0 }),
    check: voteCheck,
    hint: () =>
      'Count the marks in each row separately. One person can mark more than one time, so adding all three rows would count some neighbours twice.',
    frame: voteFrame,
  },
};
