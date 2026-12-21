import * as T from 'three';
import {
  type Boat,
  type BoatDraft,
  type Bridge,
  type BridgeDraft,
  type Crane,
  type CraneDraft,
  type LoadSite,
  type SailSite,
  bridgeLength,
  craneWeight,
  paints,
} from './save';
import {
  beamUnit,
  brass,
  bridgeX,
  boatX,
  craneX,
  box,
  cream,
  cylinder,
  darkWood,
  group,
  navy,
  paintTin,
  paints as pigment,
  quayCrate,
  red,
  sea,
  stone,
  teal,
  wood,
} from './scenery';

const timberColours = ['#c68e59', '#d0a674', '#ba7e4d', '#debc86'];
function timber(parent: T.Object3D, x: number, z: number, length: number, colour?: string, y = 0.23) {
  const beam = group(parent, x, y, z);
  const width = length * beamUnit;
  box(beam, darkWood, 0, -0.04, 0, width - 0.02, 0.18, 0.92);
  for (let i = 0; i < length; i++) {
    const at = (i - (length - 1) / 2) * beamUnit;
    box(beam, colour ?? timberColours[i % timberColours.length]!, at, 0.07, 0, beamUnit - 0.024, 0.12, 1.02);
    // The metal nail is one unit: it remains visible even when the short planks join.
    cylinder(beam, cream, at, 0.147, 0, 0.07, 0.035, 0.07, 12);
  }
  for (const side of [-1, 1]) {
    box(
      beam,
      colour ?? timberColours[(length - 1) % timberColours.length]!,
      0,
      0.14,
      side * 0.48,
      width - 0.015,
      0.1,
      0.11,
    );
    box(beam, '#784e34', 0, -0.07, side * 0.4, width, 0.08, 0.095);
  }
  return beam;
}
function cart(parent: T.Object3D) {
  const vehicle = group(parent);
  vehicle.name = 'Bridge delivery cart';
  box(vehicle, navy, 0, 0.22, 0, 0.73, 0.18, 0.68);
  box(vehicle, red, 0, 0.36, 0, 0.83, 0.17, 0.76);
  box(vehicle, darkWood, 0, 0.47, 0, 0.62, 0.1, 0.51);
  quayCrate(vehicle, 0, 0.52, 0, 0.42, '#d6ae74');
  for (const x of [-0.23, 0.23])
    for (const side of [-1, 1]) {
      const wheel = cylinder(vehicle, navy, x, 0.15, side * 0.37, 0.14, 0.12);
      wheel.rotation.x = Math.PI / 2;
      cylinder(vehicle, brass, x, 0.15, side * 0.44, 0.055, 0.055).rotation.x = Math.PI / 2;
    }
  box(vehicle, brass, 0.46, 0.27, 0, 0.19, 0.07, 0.09);
  return vehicle;
}

export function bridgeSite(
  scene: T.Group,
  draft: BridgeDraft | undefined,
  built: Bridge | undefined,
  playing: boolean,
  sizes: number[],
  moving: boolean,
  reduced: boolean,
) {
  const root = group(scene, bridgeX, 0, -2.2);
  const target = draft?.target ?? (built ? bridgeLength(built) : 4);
  const lengths = draft?.pieces ?? built?.pieces ?? [];
  const gap = target * beamUnit;
  // Floating survey marks divide the missing span into actual units.
  for (let i = 0; i < target; i++) {
    const x = -gap / 2 + (i + 0.5) * beamUnit;
    for (const z of [-0.56, 0.56]) {
      cylinder(root, cream, x, 0.083, z, 0.09, 0.055);
      cylinder(root, red, x, 0.12, z, 0.055, 0.03);
    }
  }
  for (const side of [-1, 1]) {
    box(root, '#a5a28e', side * (gap / 2 + 0.16), 0.16, 0, 0.34, 0.28, 1.12);
    box(root, cream, side * (gap / 2 + 0.07), 0.322, 0, 0.1, 0.037, 1.14);
    for (const z of [-0.66, 0.66]) {
      cylinder(root, darkWood, side * (gap / 2 + 0.23), 0.4, z, 0.075, 0.65);
      cylinder(root, red, side * (gap / 2 + 0.23), 0.73, z, 0.1, 0.075);
    }
  }
  let cursor = -gap / 2;
  const spans = lengths.map((length) => {
    const piece = timber(
      root,
      cursor + (length * beamUnit) / 2,
      0,
      length,
      built && !draft ? pigment[built.colour] : undefined,
    );
    cursor += length * beamUnit;
    return piece;
  });
  const wagon = cart(root);
  const bank = gap / 2 + 0.58;
  // A completed span is high enough for the little delivery cart to roll over.
  wagon.position.set(built && !draft && built.trips % 2 ? bank : -bank, 0.31, 0);
  const finished = !!built && !draft;
  let stocks: T.Group[] = [];
  const palette: T.Group[] = [];
  let newStock: T.Group | undefined;
  if (playing && draft) {
    stocks = sizes.map((length, i) => {
      const column = sizes.length === 3 ? i - 1 : i % 2 === 0 ? -1 : 1;
      const z = sizes.length === 3 ? 3.15 : 2.72 + Math.floor(i / 2) * 1.04;
      const x = column * (sizes.length === 3 ? 1.62 : 1.34);
      const stack = group(root, x, 0.024, z);
      box(stack, darkWood, 0, 0.05, 0, length * beamUnit + 0.14, 0.1, 1.1);
      timber(stack, 0, 0, length, undefined, 0.17);
      return stack;
    });
  } else {
    newStock = group(root, -1.1, 0, 2.93);
    for (const layer of [0, 1, 2]) timber(newStock, 0, 0, 3, undefined, 0.21 + layer * 0.24);
    if (finished && playing) {
      paints.forEach((colour, i) => palette.push(paintTin(root, 0.26 + i * 0.6, 3.12, pigment[colour])));
    } else {
      timber(root, 1.1, 2.93, 2);
    }
  }
  if (!playing) {
    // Carry a pennant above the project when its first bridge is in service.
    if (finished) {
      box(root, darkWood, -bank, 1.1, -0.81, 0.075, 1.5, 0.075);
      box(root, pigment[built!.colour], -bank + 0.25, 1.68, -0.81, 0.5, 0.32, 0.055);
    }
  }
  let start: number | undefined;
  return {
    root,
    spans,
    stocks,
    wagon,
    palette,
    newStock,
    animate(seconds: number) {
      if (moving && finished && !reduced) {
        start ??= seconds;
        const t = Math.min(1, (seconds - start) / 1.8);
        const target = built!.trips % 2 ? bank : -bank;
        wagon.position.x = T.MathUtils.lerp(-target, target, t);
      }
    },
  };
}

const panColour = '#546b6e';
function weight(parent: T.Object3D, x: number, y: number, z: number, units: number) {
  const w = group(parent, x, y, z);
  const width = 0.31 + units * 0.065;
  const height = 0.16 + units * 0.045;
  box(w, navy, 0, height / 2, 0, width, height, 0.34);
  box(w, '#748b90', 0, height, 0, width - 0.04, 0.05, 0.29);
  for (let i = 0; i < units; i++) {
    const px = ((i % 2) - 0.5) * 0.115;
    const pz = (Math.floor(i / 2) - 0.5) * 0.115;
    cylinder(w, brass, px, height + 0.04, pz, 0.046, 0.028, 0.046, 8);
  }
  return w;
}
function hoistPan(parent: T.Object3D, x: number, y: number, z: number) {
  const pan = group(parent, x, y, z);
  box(pan, panColour, 0, 0, 0, 1.58, 0.11, 1.12);
  box(pan, brass, 0, 0.09, 0.53, 1.58, 0.12, 0.065);
  box(pan, brass, 0, 0.09, -0.53, 1.58, 0.12, 0.065);
  for (const side of [-1, 1]) {
    box(pan, brass, side * 0.76, 0.09, 0, 0.08, 0.12, 1.08);
    for (const z of [-0.5, 0.5]) {
      cylinder(pan, '#56676e', side * 0.7, 0.36, z, 0.023, 0.73, 0.023, 8);
    }
  }
  return pan;
}
function loadStones(parent: T.Object3D, count: number, scale = 1) {
  const tray = group(parent);
  box(tray, darkWood, 0, 0.07, 0, 1.3, 0.12, 1.0);
  box(tray, wood, 0, 0.18, 0.51, 1.32, 0.2, 0.085);
  box(tray, wood, 0, 0.18, -0.51, 1.32, 0.2, 0.085);
  for (const side of [-1, 1]) box(tray, wood, side * 0.62, 0.18, 0, 0.085, 0.2, 1.02);
  for (let i = 0; i < count; i++) {
    const x = ((i % 4) - 1.5) * 0.28;
    const z = (Math.floor(i / 4) - 1) * 0.28;
    stone(tray, x, 0.28, z, 0.127, i % 3 === 0 ? '#a9b2ab' : '#788e8c');
  }
  tray.scale.setScalar(scale);
  return tray;
}
function craneFoundation(parent: T.Object3D) {
  box(parent, '#929a8e', 0, 0.09, 0, 1.45, 0.18, 1.3);
  box(parent, cream, 0, 0.22, 0, 1.25, 0.11, 1.08);
  cylinder(parent, navy, 0, 0.4, 0, 0.42, 0.32);
  const tower = group(parent);
  for (const x of [-0.24, 0.24])
    for (const z of [-0.21, 0.21]) {
      box(tower, red, x, 1.58, z, 0.12, 2.32, 0.12);
    }
  for (let i = 0; i < 4; i++) {
    const y = 0.5 + i * 0.6;
    box(tower, brass, 0, y, 0.22, 0.6, 0.1, 0.1);
    box(tower, brass, 0, y, -0.22, 0.6, 0.1, 0.1);
    box(tower, red, 0, y + 0.26, 0.22, 0.1, 0.64, 0.1).rotation.z = -0.69;
    box(tower, red, 0, y + 0.26, -0.22, 0.1, 0.64, 0.1).rotation.z = 0.69;
  }
  box(parent, cream, 0, 2.75, 0, 0.84, 0.21, 0.85);
  box(parent, navy, 0, 2.91, 0, 0.72, 0.16, 0.72);
}
export function craneSite(
  scene: T.Group,
  draft: CraneDraft | undefined,
  built: Crane | undefined,
  playing: boolean,
  sizes: number[],
  moving: boolean,
  reduced: boolean,
) {
  const root = group(scene, craneX, 0, -2.6);
  craneFoundation(root);
  const lift = 2.91;
  const arm = group(root, 0, lift, 0);
  const reach = 1.92;
  box(arm, brass, 0, 0, 0, 4.56, 0.18, 0.24);
  for (let i = -3; i <= 3; i++) {
    box(arm, red, i * 0.58, 0.26, 0, 0.58, 0.1, 0.13).rotation.z = i % 2 ? -0.58 : 0.58;
  }
  box(arm, red, 0, 0.45, 0, 4.15, 0.11, 0.15);
  const weights: T.Group[] = [];
  const stocks: T.Group[] = [];
  const record = draft ?? built ?? { load: 3, weights: [] };
  const loading = built && !draft;
  const angle = loading ? 0 : T.MathUtils.clamp((record.load - craneWeight(record)) * 0.056, -0.31, 0.31);
  arm.rotation.z = angle;
  const leftY = lift - reach * Math.sin(angle);
  const rightY = lift + reach * Math.sin(angle);
  const leftX = -reach * Math.cos(angle),
    rightX = reach * Math.cos(angle);
  const controls = group(root, 0, 0.05, 0.72);
  box(controls, navy, 0, 0.38, 0, 0.4, 0.74, 0.35);
  box(controls, cream, 0, 0.79, 0, 0.44, 0.13, 0.39);
  const switchWheel = cylinder(controls, red, 0, 0.66, 0.26, 0.22, 0.12, 0.22, 16);
  switchWheel.rotation.x = Math.PI / 2;
  for (const side of [-1, 1]) box(controls, brass, side * 0.16, 0.66, 0.33, 0.12, 0.065, 0.075);
  let loader: T.Group | undefined;
  let cable: T.Mesh | undefined;
  let counter: T.Group | undefined;
  let site: LoadSite = loading ? built!.site : 'village';

  let targets: Record<LoadSite, T.Group> | undefined;
  let newStock: T.Group | undefined;
  if (loading) {
    // The tested crane can now lift and swing the stone tray between real destinations.
    loader = group(root);
    loader.name = 'Stone tray';
    loadStones(loader, record.load);
    cable = cylinder(root, navy, 0, 1.1, 0, 0.025, 1, 0.025, 8);
    counter = group(arm, reach, -0.3, 0);
    box(counter, '#4a656b', 0, -0.1, 0, 0.88, 0.48, 0.75);
    for (let i = 0; i < Math.min(4, record.weights.length); i++) {
      weight(counter, ((i % 2) - 0.5) * 0.37, 0.12, (Math.floor(i / 2) - 0.5) * 0.35, record.weights[i]!);
    }
    targets = {
      village: group(root, -reach, 0.02, 0),
      yard: group(root, reach, 0.02, 0),
    };
    for (const [name, target] of Object.entries(targets)) {
      box(target, name === 'yard' ? teal : brass, 0, 0.03, 0, 1.57, 0.06, 1.3);
      box(target, '#9d8d73', 0, 0.08, 0, 1.39, 0.07, 1.12);
      for (const sign of [-1, 1]) {
        box(target, cream, sign * 0.67, 0.15, 0, 0.075, 0.1, 1.05);
      }
    }
    // Village pallet has a little delivery wagon. Yard pallet is beside the timber stack.
    quayCrate(targets.village, -0.95, 0, 0.55, 0.33);
    quayCrate(targets.yard, 0.95, 0, 0.55, 0.33);
    newStock = group(root, 0, 0, 3.22);
    loadStones(newStock, 3, 0.78);
    function positionLift(progress: number) {
      const targetAngle = site === 'yard' ? Math.PI : 0;
      const oldAngle = site === 'yard' ? 0 : Math.PI;
      const theta = T.MathUtils.lerp(oldAngle, targetAngle, progress);
      const x = -reach * Math.cos(theta),
        z = reach * Math.sin(theta);
      const elevation = 0.12 + Math.sin(progress * Math.PI) * 1.02;
      arm.rotation.y = theta;
      loader!.position.set(x, elevation, z);
      const ropeLength = lift - elevation - 0.35;
      cable!.position.set(x, elevation + 0.35 + ropeLength / 2, z);
      cable!.scale.y = ropeLength;
    }
    positionLift(moving && !reduced ? 0 : 1);
    let start: number | undefined;
    return {
      root,
      weights,
      stocks,
      targets,
      newStock,
      loader,
      controls,
      animate(seconds: number) {
        if (!moving || reduced) return;
        start ??= seconds;
        positionLift(Math.min(1, (seconds - start) / 2.25));
      },
    };
  }

  const left = hoistPan(root, leftX, leftY - 1.14, 0);
  const right = hoistPan(root, rightX, rightY - 1.14, 0);
  for (const [x, y] of [
    [leftX, leftY],
    [rightX, rightY],
  ] as const) {
    cylinder(root, navy, x, y - 0.38, 0, 0.036, 0.76, 0.036);
  }
  const stones = loadStones(left, record.load);
  stones.position.y = 0.09;
  for (const [i, units] of record.weights.entries()) {
    const slot = i % 6;
    const layer = Math.floor(i / 6);
    weights.push(
      weight(right, ((slot % 3) - 1) * 0.42, 0.07 + layer * 0.35, (Math.floor(slot / 3) - 0.5) * 0.48, units),
    );
  }
  const stockX = (i: number) => (i - (sizes.length - 1) / 2) * 1.02;
  for (const [i, units] of sizes.entries()) {
    const stack = group(root, stockX(i), 0, 3.02);
    box(stack, darkWood, 0, 0.09, 0, 0.86, 0.18, 0.84);
    weight(stack, 0, 0.19, 0, units);
    stocks.push(stack);
  }
  return { root, weights, stocks, targets, newStock, loader, controls, animate(_seconds: number) {} };
}

const cellSide = 0.92;
function floatTile(parent: T.Object3D, x: number, z: number, colour: string, cargo: boolean) {
  const tile = group(parent, x, 0.084, z);
  // Barrel pontoon under a wood deck square. The plank seams are deliberately visible.
  const float = cylinder(tile, colour, 0, 0.11, 0, 0.29, cellSide - 0.07);
  float.rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) {
    const band = cylinder(tile, navy, side * 0.28, 0.11, 0, 0.295, 0.075);
    band.rotation.z = Math.PI / 2;
  }
  box(tile, darkWood, 0, 0.31, 0, cellSide - 0.025, 0.13, cellSide - 0.025);
  for (let i = -1; i <= 1; i++)
    box(
      tile,
      i % 2 ? wood : '#d5b079',
      (i * cellSide) / 3,
      0.4,
      0,
      cellSide / 3 - 0.018,
      0.09,
      cellSide - 0.039,
    );
  if (cargo) quayCrate(tile, 0, 0.44, 0, 0.31, '#ddad70');
  return tile;
}
function emptyCell(parent: T.Object3D, x: number, z: number) {
  const tile = group(parent, x, 0.075, z);
  box(tile, '#8bc5cb', 0, 0, 0, cellSide - 0.03, 0.024, cellSide - 0.03);
  for (const side of [-1, 1]) {
    box(tile, cream, side * (cellSide / 2 - 0.03), 0.026, 0, 0.035, 0.04, cellSide - 0.11);
    box(tile, cream, 0, 0.026, side * (cellSide / 2 - 0.03), cellSide - 0.11, 0.04, 0.035);
  }
  return tile;
}
function buoy(parent: T.Object3D, x: number, z: number) {
  const g = group(parent, x, 0, z);
  cylinder(g, red, 0, 0.19, 0, 0.27, 0.31, 0.23);
  cylinder(g, cream, 0, 0.36, 0, 0.23, 0.12, 0.13);
  cylinder(g, navy, 0, 0.52, 0, 0.045, 0.32, 0.045);
  box(g, red, 0.11, 0.65, 0, 0.22, 0.13, 0.04);
  return g;
}
export function boatSite(
  scene: T.Group,
  draft: BoatDraft | undefined,
  built: Boat | undefined,
  playing: boolean,
  moving: boolean,
  reduced: boolean,
) {
  const root = group(scene, boatX, 0, -2.2);
  const cells: T.Group[] = [];
  const palette: T.Group[] = [];
  const working = !!draft;
  // The floating construction cradle is moored by four clearly marked dock posts.
  const cradle = group(root, -0.7, 0.01, -0.1);
  for (const side of [-1, 1]) {
    box(cradle, darkWood, side * 1.96, 0.14, 0, 0.1, 0.17, 2.95);
    for (const z of [-1.44, 1.44]) {
      cylinder(cradle, brass, side * 1.96, 0.31, z, 0.09, 0.52);
      cylinder(cradle, cream, side * 1.96, 0.59, z, 0.12, 0.07);
    }
  }
  let boat: T.Group | undefined;
  const count = draft ? draft.rows * draft.columns : 4;
  let newStock: T.Group | undefined;
  // A physical launch lever at the crane slip is also a direct action target.
  const launchLever = group(root, 2.1, 0.16, 3.15);
  box(launchLever, navy, 0, 0.21, 0, 0.37, 0.42, 0.41);
  const handle = box(launchLever, brass, 0.08, 0.48, 0, 0.095, 0.47, 0.095);
  handle.rotation.z = -0.36;
  cylinder(launchLever, red, 0.17, 0.72, 0, 0.12, 0.1);
  const buoyMark = buoy(root, 2.48, -1.5);
  const market = group(root, 2.45, 0.16, 2.53);
  box(market, cream, 0, 0.12, 0, 1.35, 0.24, 0.67);
  box(market, teal, 0, 0.31, 0, 1.4, 0.13, 0.71);
  box(market, wood, -0.45, 0.49, 0, 0.33, 0.26, 0.31);
  box(market, wood, 0.45, 0.49, 0, 0.33, 0.26, 0.31);
  newStock = group(root, -1.65, 0, 3.16);
  if (!working && built) {
    boat = group(root);
    boat.name = 'Cargo raft';
    const usedRows = built.tiles.map((i) => Math.floor(i / 4));
    const usedCols = built.tiles.map((i) => i % 4);
    const centralRow = (Math.min(...usedRows) + Math.max(...usedRows)) / 2;
    const centralCol = (Math.min(...usedCols) + Math.max(...usedCols)) / 2;
    for (const i of built.tiles) {
      floatTile(
        boat,
        ((i % 4) - centralCol) * cellSide,
        (Math.floor(i / 4) - centralRow) * cellSide,
        pigment[built.colour],
        true,
      );
    }
    const mastZ = (-(built.rows - 1) * cellSide) / 2 - 0.16;
    cylinder(boat, darkWood, 0, 0.89, mastZ, 0.045, 1.04);
    box(boat, pigment[built.colour], 0.25, 1.3, mastZ, 0.5, 0.32, 0.04);
    for (const z of [-0.25, 0.25]) {
      box(boat, cream, (-(built.columns - 1) * cellSide) / 2 - 0.33, 0.44, z, 0.065, 0.14, 0.34);
    }
    const locations: Record<SailSite, [number, number]> = { buoy: [0.82, -1.48], market: [1.85, 0.78] };
    function positionBoat(progress: number, seconds: number) {
      const to = locations[built!.site];
      const from = locations[built!.site === 'market' ? 'buoy' : 'market'];
      const x = T.MathUtils.lerp(from[0], to[0], progress) - Math.sin(progress * Math.PI) * 1.55;
      const z = T.MathUtils.lerp(from[1], to[1], progress);
      boat!.position.set(x, reduced ? 0 : 0.022 * Math.sin(seconds * 2.5), z);
      boat!.rotation.y = moving && progress < 1 ? Math.sin(progress * Math.PI) * 0.41 : 0;
    }
    positionBoat(moving && !reduced ? 0 : 1, 0);
    if (playing)
      paints.forEach((colour, i) => palette.push(paintTin(root, -0.35 + i * 0.63, 3.16, pigment[colour])));
    for (let i = 0; i < 3; i++) {
      const stacked = group(newStock, (i - 1) * 0.28, i * 0.1, 0);
      box(stacked, wood, 0, 0.12, 0, 0.42, 0.12, 0.46);
      box(stacked, navy, 0, 0.04, 0, 0.32, 0.12, 0.4);
    }
    let start: number | undefined;
    return {
      root,
      cells,
      boat,
      buoyMark,
      market,
      palette,
      newStock,
      launchLever,
      animate(seconds: number) {
        start ??= seconds;
        const progress = moving && !reduced ? Math.min(1, (seconds - start) / 2.6) : 1;
        positionBoat(progress, seconds);
      },
    };
  }

  const placed = draft?.tiles ?? [];
  for (let i = 0; i < 12; i++) {
    const x = ((i % 4) - 1.5) * cellSide;
    const z = (Math.floor(i / 4) - 1) * cellSide;
    const at = placed.indexOf(i);
    if (at < 0) cells.push(emptyCell(cradle, x, z));
    else cells.push(floatTile(cradle, x, z, teal, at < count));
  }
  const waiting = Math.max(0, count - placed.length);
  for (let i = 0; i < waiting; i++)
    quayCrate(root, -2.2 + (i % 6) * 0.46, 0.26, 2.35 + Math.floor(i / 6) * 0.48, 0.35, '#d4a06c');
  for (let i = 0; i < 3; i++) {
    box(newStock, wood, (i - 1) * 0.27, 0.14 + i * 0.08, 0, 0.5, 0.15, 0.48);
    box(newStock, sea, (i - 1) * 0.27, 0.04 + i * 0.08, 0, 0.42, 0.12, 0.41);
  }
  return {
    root,
    cells,
    boat,
    buoyMark,
    market,
    palette,
    newStock,
    launchLever,
    animate(_seconds: number) {},
  };
}

export function bellSite(scene: T.Group, ringing: boolean, reduced: boolean) {
  const root = group(scene, 0, 0, 3.65);
  for (const side of [-1, 1]) {
    box(root, darkWood, side * 0.34, 0.53, 0, 0.13, 1.06, 0.13);
    box(root, wood, side * 0.34, 1.05, 0, 0.19, 0.16, 0.19);
  }
  box(root, wood, 0, 1.1, 0, 0.88, 0.16, 0.16);
  const moving = group(root, 0, 1.0, 0);
  cylinder(moving, brass, 0, -0.2, 0, 0.3, 0.36, 0.145, 16);
  cylinder(moving, '#8b682f', 0, -0.41, 0, 0.31, 0.09, 0.31, 16);
  cylinder(moving, '#665039', 0, -0.45, 0, 0.065, 0.15);
  box(moving, darkWood, 0, -0.63, 0, 0.04, 0.25, 0.04);
  return {
    root,
    animate(seconds: number) {
      if (!ringing || reduced) return;
      moving.rotation.z = Math.sin(seconds * 10) * 0.48 * Math.max(0, 1 - seconds / 1.9);
    },
  };
}
