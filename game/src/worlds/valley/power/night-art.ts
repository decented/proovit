import * as T from 'three';
import { box, brass, cream, cylinder, darkWood, group, navy, red, strut, teal, wood } from '../bay/scenery';
import { metres } from '../bay/glasshouse/measure-art';

export { box, brass, cream, cylinder, darkWood, group, navy, red, teal, wood, metres };
export const amber = '#edb85c';
export const steel = '#587382';
export const chargeColour = '#8bd5ab';
export const nightGreen = '#173448';
export const brick = '#bd8162';

function ball(parent: T.Object3D, colour: string, x: number, y: number, z: number, r: number, lit = false) {
  const b = new T.Mesh(
    new T.SphereGeometry(r, 12, 8),
    new T.MeshStandardMaterial({
      color: colour,
      emissive: lit ? colour : '#000000',
      emissiveIntensity: lit ? 0.45 : 0,
    }),
  );
  b.position.set(x, y, z);
  parent.add(b);
  return b;
}

function shrub(parent: T.Object3D, x: number, z: number) {
  const g = group(parent, x, 0, z);
  box(g, brick, 0, 0.15, 0, 0.8, 0.3, 0.55);
  box(g, darkWood, 0, 0.32, 0, 0.69, 0.065, 0.45);
  for (let i = 0; i < 3; i++) {
    const px = (i - 1) * 0.21;
    ball(g, '#509076', px, 0.49, 0, 0.16);
    ball(g, i === 1 ? '#d79383' : cream, px, 0.62, 0, 0.069);
  }
}

export function plaza(day = false) {
  const scene = new T.Group();
  box(scene, day ? '#9cc582' : nightGreen, 0, -0.14, 0, 80, 0.25, 80);
  box(scene, day ? '#bda58b' : '#50637b', 0, 0.01, 0, 12.3, 0.05, 10.0);
  // The lane leads out of the square. Neighbouring windows light up for the fair.
  box(scene, day ? '#b69775' : '#344a62', 0, .012, 12, 2.45, .045, 14);
  for (const side of [-1, 1]) {
    for (const z of [6.55, 9.2, -7.5]) {
      const x = side * (z < 0 ? 4.85 : 3.55);
      cylinder(scene, day ? '#33775b' : '#123044', x, 1, z, .94, 2, 0, 8);
      cylinder(scene, day ? '#549269' : '#215161', x, 1.82, z, .69, 1.72, 0, 8);
      if (z > 0) {
        const post = group(scene, side * 1.42, 0, z);
        cylinder(post, navy, 0, .64, 0, .065, 1.28);
        ball(post, day ? cream : '#ffc351', 0, 1.45, 0, .21, !day);
        cylinder(post, teal, 0, 1.69, 0, .29, .18, .08);
      }
    }
    for (const distance of [1.13, 3.23]) {
      const home = group(scene, distance * side, 0, -8.25);
      box(home, day ? cream : '#664f58', 0, .62, 0, 1.78, 1.24, 1.46);
      for (const face of [-1, 1]) {
        box(home, day ? red : '#302e47', face * .49, 1.5, 0, 1.21, .15, 1.8).rotation.z = -face * .51;
        const pane = box(home, day ? steel : amber, face * .42, .62, .74, .39, .49, .05);
        if (!day) pane.material.emissive.setHex(0xe89032);
      }
    }
  }
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 20; i++) {
      const x = -5.7 + i * 0.6;
      const colour = ['#cfb89d', '#bfa88c', '#d8c0a1'][(i * 7 + row) % 3]!;
      box(scene, colour, x, 0.056, -4.6 + row * 0.28, 0.57, 0.09, 0.26);
    }
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) shrub(scene, side * 5.65, -3.35 + i * 2.12);
    for (let n = 0; n < 5; n++) {
      const z = -3.5 + n * 1.72;
      box(scene, cream, side * 6.05, 0.38, z, 0.11, 0.76, 0.11);
      if (n < 4) box(scene, darkWood, side * 6.05, 0.43, z + 0.86, 0.08, 0.11, 1.67);
    }
  }
  const pavilion = group(scene, 0, 0, -5.15);
  box(pavilion, brick, 0, 0.46, 0, 5.9, 0.91, 0.58);
  for (const x of [-2.54, -1.3, 0, 1.3, 2.54]) {
    box(pavilion, cream, x, 1.15, 0, 0.19, 1.7, 0.19);
    box(pavilion, cream, x, 2.03, 0, 0.27, 0.13, 0.27);
  }
  box(pavilion, teal, 0, 2.15, 0, 6.3, 0.28, 1.1);
  box(pavilion, brass, 0, 2.34, 0, 6.4, 0.09, 1.22);
  if (!day) for (let i = -3; i <= 3; i++)
    ball(pavilion, '#ffd178', i * .91, 1.57, .72, .105, true);
  for (let i = 0; i < 13; i++) {
    const flag = box(pavilion, [red, cream, teal][i % 3]!, (i - 6) * 0.43, 1.83, 0.67, 0.27, 0.27, 0.035);
    flag.rotation.z = (i % 2 ? 1 : -1) * 0.22;
  }
  return scene;
}

export function hall() {
  const scene = new T.Group();
  // A cutaway beside the mill race. Keep the bank and its lit roofs
  // behind the glass so the skyline never obscures the playable machines.
  box(scene, '#1b3449', 0, -.21, 0, 80, .4, 80);
  box(scene, '#142541', 0, .01, -8.1, 60, .04, 5.7);
  for (let i = 0; i < 25; i++) {
    const x = ((i * 137) % 160) / 10 - 8;
    const z = -5.54 - ((i * 71) % 43) / 10;
    box(scene, i % 4 ? '#344e6d' : '#906e50', x, .04, z, .24 + i % 5 * .13, .02, .052);
  }
  for (const [x, z, height] of [[-5, -9.9, 1.4], [-2.9, -10.1, 1.05], [2.4, -10, 1.45], [4.3, -10.6, 1.1]] as const) {
    box(scene, '#50445a', x, height / 2, z, 1.65, height, 1.53);
    for (const side of [-1, 1]) {
      box(scene, '#24344f', x + side * .49, height + .25, z, 1.18, .15, 1.82).rotation.z = -side * .52;
      const pane = box(scene, '#efaf66', x + side * .4, height * .5, z + .78, .32, .45, .045);
      pane.material.emissive.setHex(0xffb559);
      pane.material.emissiveIntensity = .6;
    }
  }
  for (const x of [-6.5, -1.5, -.6, 1, 5.7, 6.6]) {
    const h = 1.7 + Math.cos(x * 3) * .42;
    cylinder(scene, '#163545', x, h / 2, -9.6, .67, h, 0, 7);
    cylinder(scene, '#20505a', x, h * .87, -9.6, .48, h * .8, 0, 7);
  }
  // The apron continues beneath the travelling cart and the lower signs.
  box(scene, '#506277', 0, .064, 6.03, 12.1, .2, 2.37);
  for (const x of [-5.83, 5.83]) {
    box(scene, '#28394a', x, .14, 6.05, .29, .1, 2.3);
    for (const z of [5.25, 6.85]) ball(scene, '#ffc774', x, .26, z, .14, true);
  }
  for (const z of [7.43, 7.74]) box(scene, '#536578', 0, .04, z, 40, .09, .08);
  box(scene, '#a2b4b0', 0, 0.06, 0, 12.2, 0.12, 9.8);
  box(scene, '#b9c2b2', 0, 0.14, 0, 11.91, 0.05, 9.5);
  for (let i = 0; i < 17; i++) {
    for (const z of [-4.45, 4.45])
      box(scene, i % 2 ? amber : navy, (i - 8) * 0.65, 0.18, z, 0.53, 0.025, 0.14);
  }
  box(scene, steel, 0, 0.52, -4.8, 11.8, 1.03, 0.3);
  for (const x of [-5.55, -2.8, 0, 2.8, 5.55]) {
    box(scene, teal, x, 1.4, -4.67, 0.16, 2.75, 0.22);
    box(scene, cream, x, 2.83, -4.67, 0.27, 0.15, 0.3);
  }
  for (const x of [-4.16, -1.4, 1.4, 4.16]) {
    box(scene, '#283e65', x, 1.83, -4.79, 2.52, 1.33, 0.13);
    box(scene, cream, x, 1.84, -4.68, 0.09, 1.33, 0.1);
    box(scene, cream, x, 1.84, -4.68, 2.52, 0.08, 0.1);
  }
  box(scene, steel, 0, 2.9, -4.7, 12.0, 0.14, 0.27);
  for (const x of [-5.55, -2.8, 0, 2.8, 5.55]) {
    ball(scene, '#ffcf78', x, 2.67, -4.43, .16, true);
    cylinder(scene, navy, x, 2.83, -4.43, .26, .16, .12);
  }
  for (const x of [-5.76, 5.76]) {
    box(scene, navy, x, 0.4, 0, 0.18, 0.8, 8.4);
    for (let i = 0; i < 4; i++) box(scene, teal, x, 0.49, -3.4 + i * 2.25, 0.27, 1.0, 0.22);
  }
  return scene;
}

export function energyTile(parent: T.Object3D, x: number, y: number, z: number, colour: string, size = 0.29) {
  const tile = group(parent, x, y, z);
  box(tile, navy, 0, 0.038, 0, size, 0.076, size);
  box(tile, colour, 0, 0.089, 0, size - 0.035, 0.046, size - 0.035);
  box(tile, cream, -size * 0.14, 0.118, 0, size * 0.055, 0.012, size * 0.53).rotation.y = -0.36;
  return tile;
}

export function tokens(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  n: number,
  colour: string,
  step = 0.34,
) {
  const pile = group(parent, x, y, z);
  for (let i = 0; i < n; i++) energyTile(pile, (i - (n - 1) / 2) * step, 0, 0, colour, step - 0.035);
  return pile;
}

export function plaque(
  parent: T.Object3D,
  value: number,
  x: number,
  y: number,
  z: number,
  colour = navy,
  size = 0.3,
) {
  box(parent, colour, x, y, z, size * 1.62, 0.07, size * 1.4);
  metres(parent, value, x, y + 0.049, z, size, cream);
}

export function wire(parent: T.Object3D, a: [number, number], b: [number, number], colour = steel, y = 0.13) {
  const start = new T.Vector3(a[0], y, a[1]);
  const end = new T.Vector3(b[0], y, b[1]);
  return strut(parent, colour, start, end, 0.085);
}

// Six individual cubby cells with raised physical bars as well as contrasting
// colour. A reserve hatch covers a fixed number of spaces from the left.
export function bank(
  parent: T.Object3D,
  x: number,
  z: number,
  stored: number,
  reserve = 0,
  connected = true,
) {
  const store = group(parent, x, 0, z);
  store.name = 'Six-cell energy store';
  box(store, navy, 0, 0.21, 0, 3.85, 0.42, 1.11);
  box(store, brick, 0, 0.49, -0.47, 3.85, 0.56, 0.18);
  box(store, brass, 0, 1.0, -0.43, 3.96, 0.1, 0.2);
  const cells: T.Group[] = [];
  const bars: T.Group[] = [];
  for (let i = 0; i < 6; i++) {
    const cell = group(store, (i - 2.5) * 0.6, 0.44, 0);
    cell.name = `Battery cell ${i + 1}`;
    // Open top and front. A solid shell hid the actual charge at every angle.
    box(cell, navy, 0, .05, 0, .52, .09, .72);
    box(cell, navy, 0, .3, -.32, .52, .55, .07);
    for (const side of [-1, 1]) box(cell, cream, side * .238, .29, 0, .046, .58, .72);
    const bar = group(cell, 0, 0.09, 0.025);
    box(bar, chargeColour, 0, 0.18, 0, 0.35, 0.34, 0.53);
    box(bar, '#b7f59b', 0, 0.36, 0, 0.36, 0.06, 0.54);
    bar.name = 'Charge ' + (i + 1);
    bar.visible = i < stored;
    const pane = box(cell, '#b4dfd8', 0, 0.36, 0.34, 0.43, 0.49, 0.055);
    pane.material.transparent = true;
    pane.material.opacity = 0.28;
    pane.castShadow = false;
    metres(cell, i + 1, 0, -0.01, 0.52, 0.25, cream);
    if (i < reserve) {
      box(cell, brass, 0, 0.6, 0.02, 0.42, 0.1, 0.72);
      box(cell, navy, 0, 0.6, 0.24, 0.17, 0.11, 0.19);
    }
    cells.push(cell);
    bars.push(bar);
  }
  const latch = group(store, -2.12, 0.27, 0.05);
  cylinder(latch, navy, 0, 0.16, 0, 0.15, 0.3);
  box(latch, connected ? brass : red, 0.16, 0.32, 0, 0.42, 0.13, 0.13).rotation.z = connected ? 0.0 : 0.9;
  function show(n: number) {
    bars.forEach((bar, i) => {
      bar.visible = i < n;
    });
  }
  return { store, cells, latch, show };
}

export function fountain(parent: T.Object3D, x: number, z: number, running: boolean, style = 0) {
  const f = group(parent, x, 0, z);
  cylinder(f, '#c6bea9', 0, 0.17, 0, 0.94, 0.34, 0.94, 20);
  cylinder(f, '#69aaa9', 0, 0.35, 0, 0.77, 0.06, 0.77, 20);
  const rims = new T.Mesh(
    new T.TorusGeometry(0.87, 0.085, 8, 36),
    new T.MeshStandardMaterial({ color: cream }),
  );
  rims.rotation.x = Math.PI / 2;
  rims.position.y = 0.39;
  f.add(rims);
  cylinder(f, cream, 0, 0.53, 0, 0.19, 0.43, 0.12);
  cylinder(f, brass, 0, 0.76, 0, 0.21, 0.12);
  const jets: T.Group[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i * Math.PI * 2) / 7;
    const jet = group(f, Math.sin(a) * 0.44, 0.42, Math.cos(a) * 0.44);
    const jetHeight = style % 2 ? (i % 2 ? 0.63 : 0.32) : 0.44;
    cylinder(jet, '#b4e5e4', 0, jetHeight * 0.5, 0, 0.027, jetHeight, 0.02, 8);
    ball(jet, '#d1f0e9', 0, jetHeight, 0, 0.055);
    jet.visible = running;
    jets.push(jet);
  }
  const centre = cylinder(f, '#b6e9e1', 0, 1.03, 0, 0.038, style % 3 === 1 ? 0.32 : 0.51);
  centre.visible = running;
  return {
    object: f,
    run(seconds: number) {
      if (!running) return;
      for (const [i, jet] of jets.entries()) jet.scale.y = 0.87 + 0.13 * Math.sin(seconds * 3 + i * 0.7);
    },
  };
}

export function arch(parent: T.Object3D, x: number, z: number, lit: boolean, rotation = 0, index = 0) {
  const archway = group(parent, x, 0, z);
  archway.rotation.y = rotation;
  for (const side of [-1, 1]) {
    box(archway, navy, side * 0.45, 0.07, 0, 0.24, 0.14, 0.22);
    box(archway, teal, side * 0.45, 0.64, 0, 0.09, 1.17, 0.1);
    box(archway, brass, side * 0.45, 1.13, 0, 0.14, 0.16, 0.15);
  }
  const bend = new T.Mesh(
    new T.TorusGeometry(0.45, 0.052, 7, 18, Math.PI),
    new T.MeshStandardMaterial({ color: brass }),
  );
  bend.position.y = 1.08;
  archway.add(bend);
  const lamps = group(archway);
  lamps.name = 'Lanterns';
  for (let i = 0; i < 3; i++) {
    const a = ((i + 1) * Math.PI) / 4;
    ball(
      lamps,
      lit ? ['#fdd994', '#ffd77a', '#fff0b9'][index % 3]! : '#526777',
      Math.cos(a) * 0.4,
      1.08 + Math.sin(a) * 0.36,
      0,
      0.124,
      lit,
    );
  }
  if (lit) box(lamps, '#ecd19b', 0, 0.131, 0, 0.91, 0.035, 0.52);
  return archway;
}

export function walker(parent: T.Object3D, colour = red) {
  const person = group(parent);
  const limbs = [-1, 1].map((side) => {
    const hip = group(person, side * 0.074, 0.275, 0);
    box(hip, navy, 0, -0.122, 0, 0.106, 0.23, 0.115);
    box(hip, darkWood, 0, -0.236, 0.028, 0.113, 0.076, 0.172);
    const arm = group(person, side * 0.164, 0.482, 0);
    box(arm, colour, 0, -0.079, 0, 0.082, 0.196, 0.109);
    ball(arm, '#dab28b', 0, -0.19, 0, 0.048);
    return { hip, arm, side };
  });
  box(person, colour, 0, 0.38, 0, 0.27, 0.29, 0.19);
  box(person, cream, 0, 0.5, 0.008, 0.29, 0.055, 0.22);
  ball(person, '#dab28b', 0, 0.65, 0, 0.142);
  for (const side of [-1, 1]) ball(person, navy, side * 0.054, 0.652, 0.123, 0.015);
  ball(person, darkWood, 0, 0.714, -0.024, 0.15).scale.y = 0.65;
  ball(person, colour, 0, 0.77, -0.023, 0.15).scale.y = 0.52;
  ball(person, cream, 0, 0.866, -0.033, 0.042);
  return Object.assign(person, {
    sit() {
      // The origin of the parent is the top of the seat under the rider's hips.
      person.position.y = -0.235;
      for (const { hip, arm } of limbs) {
        hip.rotation.x = -1.04;
        arm.rotation.x = -0.58;
      }
    },
    stride(distance: number, walking: boolean) {
      const swing = walking ? 0.46 * Math.sin((distance * Math.PI) / 0.245) : 0;
      for (const { hip, arm, side } of limbs) {
        hip.rotation.x = swing * side;
        arm.rotation.x = -swing * side * 0.78;
      }
      person.position.y -= 0.24 * (1 - Math.cos(swing));
    },
  });
}

export function ringMachine(
  parent: T.Object3D,
  x: number,
  z: number,
  active: boolean,
  rest = false,
  scale = 1,
) {
  const machine = group(parent, x, 0, z);
  machine.scale.setScalar(scale);
  cylinder(machine, steel, 0, 0.14, 0, 0.69, 0.28, 0.69, 22);
  cylinder(machine, cream, 0, 0.31, 0, 0.63, 0.11, 0.63, 22);
  for (const side of [-1, 1]) {
    box(machine, navy, side * 0.52, 0.64, 0, 0.14, 0.65, 0.7);
    box(machine, brass, side * 0.52, 1.02, 0, 0.2, 0.11, 0.74);
  }
  const orbit = group(machine, 0, 1.01, 0);
  const shell = new T.Mesh(
    new T.TorusGeometry(0.59, 0.14, 12, 36),
    new T.MeshStandardMaterial({
      color: '#bf8960',
      metalness: 0.35,
      roughness: 0.35,
    }),
  );
  shell.rotation.x = Math.PI / 2;
  orbit.add(shell);
  const inner = new T.Mesh(
    new T.TorusGeometry(0.43, 0.063, 8, 30),
    new T.MeshStandardMaterial({
      color: active && !rest ? '#6de3c3' : steel,
      emissive: active && !rest ? '#4ccfa8' : '#000000',
      emissiveIntensity: 0.45,
    }),
  );
  inner.rotation.x = Math.PI / 2;
  orbit.add(inner);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    box(orbit, cream, Math.cos(a) * 0.58, 0.04, Math.sin(a) * 0.58, 0.13, 0.28, 0.16).rotation.y = -a;
  }
  const core = ball(orbit, active && !rest ? '#95e6d8' : '#879898', 0, 0, 0, 0.22, active && !rest);
  const shutter = box(machine, red, 0, 1.28, 0, 1.17, 0.09, 0.62);
  let spinning = active && !rest;
  function setState(enabled: boolean, resting: boolean) {
    spinning = enabled && !resting;
    shutter.visible = resting;
    inner.material.color.set(spinning ? '#6de3c3' : steel);
    inner.material.emissive.set(spinning ? '#4ccfa8' : '#000000');
    core.material.color.set(spinning ? '#95e6d8' : '#879898');
    core.material.emissive.set(spinning ? '#4ccfa8' : '#000000');
    core.material.emissiveIntensity = spinning ? 0.45 : 0;
  }
  setState(active, rest);
  return {
    machine,
    shutter,
    setState,
    animate(seconds: number) {
      if (!spinning) return;
      orbit.rotation.y = seconds * 0.9;
      core.scale.setScalar(1 + 0.045 * Math.sin(seconds * 2.3));
    },
  };
}

export function belt(parent: T.Object3D, x: number, z: number, width = 6.1) {
  const bed = group(parent, x, 0, z);
  box(bed, navy, 0, 0.17, 0, width, 0.22, 0.85);
  for (let i = 0; i < Math.ceil(width / 0.28); i++) {
    cylinder(bed, steel, -width / 2 + 0.13 + i * 0.28, 0.31, 0, 0.084, 0.72).rotation.x = Math.PI / 2;
  }
  for (const side of [-1, 1]) box(bed, teal, 0, 0.34, side * 0.45, width + 0.05, 0.13, 0.11);
  return bed;
}

export function press(parent: T.Object3D, x: number, z: number, waiting: boolean, tall = false) {
  const lift = tall ? .83 : 0;
  const root = group(parent, x, 0, z);
  box(root, navy, 0, 0.15, 0, 1.13, 0.3, 0.91);
  for (const side of [-1, 1]) box(root, red, side * 0.45, 0.78 + lift / 2, 0, 0.15, 1.38 + lift, 0.82);
  box(root, red, 0, 1.43 + lift, 0, 1.1, 0.25, 0.87);
  const shaft = cylinder(root, brass, 0, 1.13, 0, 0.14, 0.46);
  const stamp = group(root, 0, 0.91, 0);
  cylinder(stamp, steel, 0, 0.02, 0, 0.25, 0.16);
  box(stamp, cream, 0, -0.11, 0, 0.54, 0.08, 0.45);
  ball(root, waiting ? red : chargeColour, 0.37, 1.4 + lift, 0.48, 0.1, true);
  function positionDie(height: number) {
    const top = 1.43 + lift;
    stamp.position.y = height;
    shaft.position.y = (top + height) / 2;
    shaft.scale.y = (top - height) / .46;
  }
  if (tall) {
    shaft.name = 'Hub piston';
    box(stamp, amber, 0, .005, .23, .57, .17, .15);
    positionDie(1.58);
  }
  return { root, stamp, positionDie };
}

export function hub(parent: T.Object3D, x: number, y: number, z: number, style = 0) {
  const part = group(parent, x, y, z);
  cylinder(part, navy, 0, 0.07, 0, 0.24, 0.13, 0.24, style % 2 ? 6 : 14);
  cylinder(part, style % 2 ? amber : brass, 0, 0.15, 0, 0.19, 0.07, 0.19, style % 2 ? 6 : 14);
  cylinder(part, cream, 0, 0.21, 0, 0.075, 0.06);
  return part;
}

export function trolley(parent: T.Object3D, colour = teal) {
  const cart = group(parent);
  box(cart, colour, 0, 0.26, 0, 0.84, 0.19, 0.52);
  for (const side of [-1, 1]) {
    for (const x of [-0.29, 0.29]) {
      cylinder(cart, navy, x, 0.15, side * 0.29, 0.15, 0.1).rotation.x = Math.PI / 2;
      cylinder(cart, brass, x, 0.15, side * 0.34, 0.065, 0.025).rotation.x = Math.PI / 2;
    }
  }
  hub(cart, -0.21, 0.37, 0, 0);
  hub(cart, 0.21, 0.37, 0, 1);
  return cart;
}
