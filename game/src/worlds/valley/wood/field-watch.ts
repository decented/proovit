import * as T from 'three';
import type { Bench, Brief, Plan } from '../bay/glasshouse/types';
import type { Action, PlaceFrame } from '../contract';
import {
  bankFlower,
  bird,
  box,
  butterfly,
  cylinder,
  group,
  groundDisc,
  ring,
  sphere,
  nestStand,
} from './scenery';
import {
  act,
  board,
  centred,
  cord,
  ease,
  glade,
  hide,
  ink,
  integer,
  knob,
  pick,
  tag,
} from './field-art';

// Each recorded landing has an identity mark: repeated butterflies match shape, not just colour.
const shapes = ['crescent', 'dot', 'stripe', 'ring', 'cross'];
const wings = ['#e99a49', '#d8cb66', '#7db8cf', '#d986a6', '#a5c46f'];
const watches: readonly (readonly (readonly number[])[])[] = [
  [
    [0, 1, 0, 2, 1],
    [1, 0, 1, 0, 2],
    [2, 2, 0, 1, 0],
  ],
  [
    [0, 1, 2, 0, 3, 1],
    [1, 2, 1, 3, 2, 0],
    [0, 1, 0, 1, 0, 1],
  ],
  [
    [0, 3, 1, 0, 2, 3, 4],
    [2, 0, 2, 3, 1, 0, 3],
    [1, 0, 4, 2, 1, 4, 0],
  ],
];
const watch = (r: number, l: number) => pick<readonly number[]>(r, l, watches);
function identityMark(p: T.Group, identity: number, x: number, y: number, z: number, scale = 0.15) {
  const g = group(p, x, y, z);
  g.scale.setScalar(scale);
  // Use the same solid silhouettes on moving wings and on the notebook's enlarged ink prints.
  // All five marks are recognisable without colour, including the dot and the hollow ring.
  const shape = new T.Shape();
  const figures = [shape];
  if (identity === 0) {
    shape.moveTo(0.66, 0.9);
    shape.bezierCurveTo(-1.48, 1.3, -1.48, -1.3, 0.66, -0.9);
    shape.bezierCurveTo(-0.52, -0.54, -0.52, 0.54, 0.66, 0.9);
  } else if (identity === 1) shape.absarc(0, 0, 0.85, 0, Math.PI * 2, false);
  else if (identity === 2) {
    figures.length = 0;
    for (const a of [-0.49, 0.49]) {
      const bar = new T.Shape();
      bar.moveTo(a - 0.25, -0.91);
      bar.lineTo(a + 0.25, -0.91);
      bar.lineTo(a + 0.25, 0.91);
      bar.lineTo(a - 0.25, 0.91);
      bar.closePath();
      figures.push(bar);
    }
  } else if (identity === 3) {
    shape.absarc(0, 0, 0.94, 0, Math.PI * 2, false);
    const hole = new T.Path();
    hole.absarc(0, 0, 0.53, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  } else {
    const outline = [
      [0, 0.32], [0.58, 0.9], [0.9, 0.58], [0.32, 0],
      [0.9, -0.58], [0.58, -0.9], [0, -0.32], [-0.58, -0.9],
      [-0.9, -0.58], [-0.32, 0], [-0.9, 0.58], [-0.58, 0.9],
    ] as const;
    shape.moveTo(0, 0.32);
    for (const [px, pz] of outline.slice(1)) shape.lineTo(px, pz);
    shape.closePath();
  }
  const face = new T.Mesh(new T.ShapeGeometry(figures), new T.MeshBasicMaterial({ color: '#332a23', side: T.DoubleSide }));
  face.rotation.x = -Math.PI / 2;
  g.add(face);
  return g;
}
function markedButterfly(p: T.Group, id: number, x: number, y: number, z: number, scale = 1) {
  const model = butterfly(p, x, y, z);
  model.root.scale.setScalar(scale);
  for (const side of [-1, 1]) {
    const wing = model.wings[side === -1 ? 0 : 1]!;
    // Distinct inked shapes follow the same wings for every repeat visit.
    for (const child of wing.children)
      if (child instanceof T.Mesh && child.material instanceof T.MeshStandardMaterial)
        child.material.color.set(wings[id]!);
    identityMark(wing, id, side * 0.14, 0.037, 0.04, 0.127);
  }
  return model;
}

function watchSign(p: T.Group, words: string, x: number, y: number, z: number, width: number, depth = 0.45) {
  box(p, '#f1dfaa', x, y, z, width, 0.065, depth).userData.reading = words;
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.height = 144;
  canvas.width = Math.max(120, Math.round((width / depth) * canvas.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#f1dfaa';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#253f34';
  ctx.font = `bold ${words.length === 1 ? 112 : 100}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(words, canvas.width / 2, canvas.height / 2, canvas.width - 12);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const sign = new T.Mesh(new T.PlaneGeometry(width - 0.04, depth - 0.04), new T.MeshBasicMaterial({ map: texture }));
  sign.position.set(x, y + 0.034, z);
  sign.userData.reading = words;
  sign.rotation.x = -Math.PI / 2;
  p.add(sign);
}
function tally(p: Plan, events: readonly number[]) {
  const marked = events.filter((_, i) => p[`seen${i}`] === 1).length;
  const groups = new Set(events.map((_, i) => integer(p[`g${i}`])).filter((n) => n > 0));
  return { visits: marked, individuals: groups.size };
}
function tallyCheck(p: Plan, r: number, l: number) {
  const sequence = watch(r, l),
    different = new Set(sequence).size;
  const observed =
    p.mode === 1 ? { visits: integer(p.visits), individuals: integer(p.individuals) } : tally(p, sequence);
  let paired = true;
  if (p.mode !== 1) {
    paired = sequence.every((_, i) => integer(p[`g${i}`]) > 0);
    for (let i = 0; i < sequence.length; i++)
      for (let j = i + 1; j < sequence.length; j++)
        if ((sequence[i] === sequence[j]) !== (integer(p[`g${i}`]) === integer(p[`g${j}`]))) paired = false;
  }
  const ok = observed.visits === sequence.length && observed.individuals === different && paired;
  return {
    ok,
    skills: { data: ok },
    feedback: ok
      ? `${sequence.length} landings, ${different} individual butterflies. The same wing can return.`
      : observed.visits !== sequence.length
        ? `Every landing counts, including a return. Check the ${sequence.length} recording frames.`
        : !paired
          ? 'Two matching marks must belong to the same butterfly. Recheck the groups.'
          : `You have ${observed.individuals} individuals. Compare the marks on the wings.`,
  };
}
function watchFrame(b: Bench): PlaceFrame {
  const sequence = watch(b.round, b.level),
    count = sequence.length,
    scene = glade(),
    actions: Action[] = [],
    active = T.MathUtils.clamp(integer(b.plan.active), 0, count - 1),
    direct = b.direct || b.plan.mode === 1;
  const values = direct
    ? { visits: integer(b.plan.visits), individuals: integer(b.plan.individuals) }
    : tally(b.plan, sequence);
  scene.name = 'Wildwood butterfly hide and five-minute observation notebook';
  const notebook = board(scene, 0, 0.14, 6.58, 3.28, '#d9c49b');
  const columns = Math.ceil(count / 2),
    modelWidth = 6.25 / columns,
    positions = sequence.map((_, i): [number, number] => i < columns
      ? [centred(i, columns, modelWidth), -0.66]
      : [centred(i - columns, count - columns, modelWidth), 0.94]);
  for (let i = 0; i < count; i++) {
    const id = sequence[i]!,
      [x, z] = positions[i]!,
      card = group(scene, x, 0.26, z);
    const colour = b.plan[`seen${i}`] === 1 ? ink.green : ink.slate;
    const selected = !b.complete && !b.direct && active === i;
    box(card, selected ? '#d3a950' : colour, 0, 0.045, 0, modelWidth - 0.075, 0.09, 1.48);
    box(card, '#f2e6c6', 0, 0.103, 0, modelWidth - 0.20, 0.026, 1.35);
    const butterfly = markedButterfly(card, id, 0, 0.18, -0.30, Math.min(1.95, (modelWidth - 0.22) / 0.65));
    for (const w of butterfly.wings) w.rotation.z = 0;
    // A field notebook magnifies each wing pattern on its own clear strip of paper.
    // Reserve this space even with seven landings, so repeated symbols remain comparable.
    box(card, '#fff4d9', 0, 0.122, 0.35, 0.78, 0.014, 0.66);
    const print = identityMark(card, id, 0, 0.135, 0.35, 0.34);
    print.name = `Observation print: ${shapes[id]}`;
    tag(card, i + 1, -modelWidth / 2 + 0.24, 0.13, 0.37, 0.24);
    if (!b.complete && !b.direct) {
      actions.push(
        act(
          `wi04-event-${i}`,
          `Landing ${i + 1}: ${shapes[id]}`,
          () => {
            const p = { active: i, [`seen${i}`]: 1, mode: 0 };
            const counted = tally({ ...b.plan, ...p }, sequence);
            b.edit({ ...p, ...counted }, 'landing bead');
          },
          card,
          false,
          false,
          active === i,
        ),
      );
    }
    if (!b.direct && integer(b.plan[`g${i}`]) > 0)
      tag(card, integer(b.plan[`g${i}`]), modelWidth / 2 - 0.24, 0.14, 0.37, 0.25, ink.blue);
  }
  if (!b.direct) board(scene, 0, 2.22, 6.30, 0.85, ink.wood);
  const pegs: T.Group[] = [];
  for (let i = 0; !b.direct && i < count; i++) {
    const x = centred(i, count, 5.65 / count),
      peg = group(scene, x, 0.26, 2.19);
    pegs.push(peg);
    box(peg, integer(b.plan[`g${active}`]) === i + 1 ? '#e0c379' : '#c09360', 0, 0.034, 0, 0.68, 0.068, 0.64);
    cylinder(peg, ink.bark, 0, 0.09, 0, 0.077, 0.08, 0.16, 12);
    sphere(peg, ink.gold, 0, 0.21, 0, 0.15, 0.15, 0.15);
    tag(peg, i + 1, 0, 0.14, 0.22, 0.25, ink.blue);
    if (!b.complete && !b.direct)
      actions.push(
        act(
          `wi04-pair-${i + 1}`,
          `Group ${i + 1}: place landing ${active + 1}`,
          () => {
            const p = { mode: 0, [`g${active}`]: i + 1, [`seen${active}`]: 1 };
            b.edit({ ...p, ...tally({ ...b.plan, ...p }, sequence) }, 'matching thread');
          },
          peg,
          false,
          false,
          integer(b.plan[`g${active}`]) === i + 1,
        ),
      );
  }
  if (!b.direct)
    for (let i = 0; i < count; i++) {
      const n = integer(b.plan[`g${i}`]);
      if (n > 0 && n <= count) {
        const [from, fromZ] = positions[i]!,
          to = pegs[n - 1]!.position.x;
        // Threads run along the notebook under the raised cards, leaving their wing marks clear.
        cord(scene, '#3b6d83', from, fromZ + 0.68, to, 1.93, 0.324, 0.035);
      }
    }
  for (const [key, x] of [
    ['visits', -1.65],
    ['individuals', 1.65],
  ] as const) {
    const tray = board(scene, x, b.direct ? 2.74 : 3.37, 3.05, 1.45, ink.warm);
    watchSign(tray, key === 'visits' ? 'Visits' : 'Butterflies', 0, 0.218, -0.33, 2.85, 0.65);
    tag(tray, values[key], 0, 0.25, 0.34, 0.54, ink.dark);
    if (b.direct && !b.complete)
      for (const delta of [-1, 1]) {
        const g = knob(scene, x + delta * 0.98, 3.21, delta > 0);
        g.scale.setScalar(1.28);
        actions.push(
          act(
            `wi04-${key}-${delta > 0 ? 'more' : 'less'}`,
            `${delta > 0 ? '+' : '−'}1 ${key} (${values[key]})`,
            () => b.edit({ mode: 1, [key]: values[key] + delta }, 'direct tally'),
            g,
            false,
            values[key] + delta < 0 || values[key] + delta > count,
          ),
        );
      }
  }
  const hut = hide(scene, -2.6, -2.47, 0.81);
  const plot = group(scene, 0.93, 0.0, -2.48);
  groundDisc(plot, '#71884e', 0, 0, 1.9, 0.86);
  const flowers: T.Vector3[] = [];
  for (let i = 0; i < 7; i++) {
    const flower = bankFlower(plot, (i % 4 - 1.5) * 0.73, Math.floor(i / 4) * 0.67 - 0.34, i % 2 ? '#e8b65b' : '#d98aaf');
    flower.scale.setScalar(i < 4 ? 1.22 : 1.07);
    flowers.push(new T.Vector3(plot.position.x + flower.position.x, flower.scale.y * 0.46, plot.position.z + flower.position.z));
  }
  const live = sequence.map((id) => markedButterfly(scene, id, 0.93, 0.62, -2.48, 1.75));
  live.forEach((v, i) => (v.root.visible = i === 0));
  if (!b.complete)
    actions.push(
      act(
        'wi04-replay',
        'Watch the recorded landings',
        () => b.edit({ watch: integer(b.plan.watch) + 1 }, 'observation replay'),
        hut,
        true,
      ),
    );
  else {
    actions.push(act('wi04-flipbook', 'Play the visit flipbook', () => b.play(1), notebook, true));
    actions.push(act('wi04-follow', 'Follow a marked butterfly', () => b.play(2), plot, true));
  }
  const distinct = [...new Set(sequence)];
  const focused =
    b.complete && b.use === 2
      ? sequence.findIndex((id) => id === distinct[(Math.max(1, b.plays) - 1) % distinct.length])
      : (b.complete && b.use === 1 ? Math.max(0, b.plays - 1) : Math.max(0, integer(b.plan.watch) - 1)) % count;
  if (focused >= 0) {
    live.forEach((v, i) => (v.root.visible = i === focused));
    live[focused]!.root.position.copy(flowers[focused % flowers.length]!);
    live[focused]!.wings.forEach((w) => { w.rotation.z = 0; });
  }
  return {
    scene,
    actions,
    focus: [0, 0.24, 7.3, 7.9],
    job: 'Return of the crescent wing',
    message: b.complete
      ? b.use === 1
        ? 'The same marked wings return in your flipbook.'
        : b.use === 2
          ? 'Follow this butterfly between the flowers.'
          : 'Your tally distinguishes landings and returning butterflies.'
      : 'Count every landing and match identical wing marks. ' +
        (b.direct ? 'Enter visits and individual butterflies.' : 'Tap a landing, then its group peg.'),
    animate(t) {
      const playback = b.complete ? b.use === 1 : integer(b.plan.watch) > 0;
      const index = playback
        ? (Math.floor(t / 2.4) + Math.max(0, focused)) % count
        : Math.max(0, focused);
      for (let i = 0; i < count; i++) {
        const v = live[i]!;
        v.root.visible = i === index;
        if (v.root.visible) {
          const f = (t / 2.4) % 1;
          const travel = Math.min(1, f / 0.58),
            flower = (playback ? index : index + Math.floor(t / 2.4)) % flowers.length,
            from = flowers[(flower + flowers.length - 1) % flowers.length]!,
            to = flowers[flower]!,
            flutter = Math.sin(Math.PI * travel);
          v.root.position.lerpVectors(from, to, ease(travel));
          v.root.position.y += flutter * 0.62;
          v.wings.forEach((wing, j) => (wing.rotation.z = (j ? -1 : 1) * Math.sin(t * 12) * (0.08 + flutter * 0.75)));
        }
      }
    },
  };
}

interface Grove {
  birds: number;
  capacity: number;
  fixed: number;
  stands: number;
}
const groves: readonly (readonly Grove[])[] = [
  [
    { birds: 7, capacity: 2, fixed: 1, stands: 5 },
    { birds: 8, capacity: 3, fixed: 1, stands: 5 },
    { birds: 5, capacity: 2, fixed: 1, stands: 5 },
  ],
  [
    { birds: 11, capacity: 3, fixed: 1, stands: 6 },
    { birds: 9, capacity: 2, fixed: 2, stands: 6 },
    { birds: 13, capacity: 4, fixed: 1, stands: 6 },
  ],
  [
    { birds: 14, capacity: 3, fixed: 2, stands: 6 },
    { birds: 17, capacity: 4, fixed: 1, stands: 6 },
    { birds: 19, capacity: 4, fixed: 2, stands: 6 },
  ],
];
const grove = (r: number, l: number) => pick(r, l, groves);
function boxCount(p: Plan, h: Grove) {
  return (
    h.fixed +
    Array.from({ length: h.stands - h.fixed }, (_, i) => (p[`b${i}`] === 1 ? 1 : 0)).reduce(
      (a: number, v) => a + v,
      0,
    )
  );
}
function groveCheck(p: Plan, r: number, l: number) {
  const h = grove(r, l),
    n = boxCount(p, h),
    room = n * h.capacity,
    required = Math.ceil(h.birds / h.capacity),
    ok = n === required;
  return {
    ok,
    skills: { groups: ok },
    feedback: ok
      ? `${n} boxes have ${room} places for ${h.birds} birds. Only ${room - h.birds} place${room - h.birds === 1 ? '' : 's'} spare.`
      : room < h.birds
        ? `${h.birds - room} bird${h.birds - room === 1 ? ' is' : 's are'} still waiting. Fit another roof.`
        : `${room} places leave a whole box unused. Find the fewest boxes.`,
  };
}
function groveFrame(b: Bench): PlaceFrame {
  const h = grove(b.round, b.level),
    n = boxCount(b.plan, h),
    scene = glade(),
    actions: Action[] = [],
    steps = 6.2 / h.stands;
  scene.name = 'Wildwood model nest grove';
  const stands: T.Group[] = [],
    slots: [number, number, number][] = [];
  for (let i = 0; i < h.stands; i++) {
    const x = centred(i, h.stands, steps),
      fixed = i < h.fixed,
      built = fixed || b.plan[`b${i - h.fixed}`] === 1;
    const obj = nestStand(scene, x, -1.45, built, h.capacity, fixed),
      scale = h.capacity >= 4 ? 0.67 : 0.84;
    obj.scale.setScalar(scale);
    stands.push(obj);
    if (built)
      for (let j = 0; j < h.capacity; j++)
        slots.push([x + (j - (h.capacity - 1) / 2) * 0.34 * scale, -1.45 + 0.32 * scale, 1.43 * scale]);
    if (!fixed && !b.complete)
      actions.push(
        act(
          `wi05-box-${i - h.fixed}`,
          `${built ? 'Remove' : 'Attach'} box ${i + 1}${built ? ` (${h.capacity} places)` : ''}`,
          () => b.edit({ [`b${i - h.fixed}`]: built ? 0 : 1 }, b.direct ? 'direct manifest' : 'nest roof'),
          obj,
          true,
          false,
          built,
          1.25,
        ),
      );
  }
  const rail = board(scene, 0, 1.13, 6.58, 1.72, ink.wood);
  const birdCols = Math.ceil(h.birds / 2),
    space = Math.min(0.62, 5.92 / birdCols),
    birds: T.Group[] = [];
  const colours = ['#5587a4', '#c17b51', '#7da365', '#947fa3', '#b4a05c'];
  for (let i = 0; i < h.birds; i++) {
    const x = centred(i % birdCols, birdCols, space),
      z = 0.72 + Math.floor(i / birdCols) * 0.8;
    const animal = bird(scene, x, 0.34, z, colours[i % colours.length]!);
    animal.scale.setScalar(h.birds > 12 ? 0.67 : 0.88);
    birds.push(animal);
    // Little printed identity numbers on perches help count a large waiting group.
    tag(scene, i + 1, x, 0.23, z + 0.26, 0.135);
    if ((b.tested || b.complete) && slots[i]) {
      const [sx, sz, sy] = slots[i]!;
      animal.position.set(sx, sy, sz);
    }
  }
  if (b.direct && !b.complete)
    for (const delta of [-1, 1]) {
      const g = knob(scene, delta * 1.03, 2.55, delta > 0);
      const first = Array.from({ length: h.stands - h.fixed }, (_, i) => i).find(
        (i) => b.plan[`b${i}`] === (delta > 0 ? 0 : 1),
      );
      actions.push(
        act(
          delta > 0 ? 'wi05-more' : 'wi05-less',
          `${delta > 0 ? 'Add' : 'Return'} a box (${n - h.fixed} new)`,
          () => {
            if (first !== undefined) b.edit({ [`b${first}`]: delta > 0 ? 1 : 0 }, 'direct box count');
          },
          g,
          true,
          first === undefined,
        ),
      );
    }
  const paint = group(scene, 2.68, 0.16, 2.22);
  for (const [i, colour] of [ink.blue, ink.gold, ink.red].entries())
    cylinder(paint, colour, (i - 1) * 0.31, 0.14, 0, 0.13, 0.14, 0.25, 12);
  if (b.complete) {
    actions.push(act('wi05-chorus', 'Choose a chorus perch', () => b.play(1), rail, true));
    actions.push(act('wi05-paint', 'Repaint a roof', () => b.play(2), paint, true));
    if (b.use === 2) {
      const selected = stands[(Math.max(1, b.plays) - 1) % stands.length];
      selected?.traverse((o) => {
        if (
          o instanceof T.Mesh &&
          o.material instanceof T.MeshStandardMaterial &&
          o.material.color.getHexString() === '647d52'
        )
          o.material.color.set([ink.blue, ink.gold, ink.red][b.plays % 3]!);
      });
    }
  }
  return {
    scene,
    actions,
    focus: [0, 0, 7.48, 6.08],
    job: 'Rooms in the model grove',
    message: b.complete
      ? b.use === 1
        ? 'The birds sing from the chosen perch.'
        : b.use === 2
          ? 'One model roof has a new colour.'
          : 'All the model birds have places. Watch the chorus or paint.'
      : `${h.birds} birds need places. Each model box has ${h.capacity}; ${h.fixed} already fitted. Fit the fewest more boxes.`,
    animate(t) {
      if (b.tested || b.complete) {
        birds.forEach((g, i) => {
          if (!slots[i]) return;
          const q = ease((t - i * 0.055) / 1.2),
            [sx, sz, sy] = slots[i]!,
            x = centred(i % birdCols, birdCols, space),
            z = 0.72 + Math.floor(i / birdCols) * 0.8;
          g.position.set(
            T.MathUtils.lerp(x, sx, q),
            T.MathUtils.lerp(0.34, sy, q) + Math.sin(q * Math.PI) * 0.35,
            T.MathUtils.lerp(z, sz, q),
          );
          g.rotation.y = q * Math.PI;
        });
      }
      if (b.complete && b.use === 1) {
        const g = birds[(Math.max(1, b.plays) - 1) % birds.length]!;
        g.position.y += Math.max(0, Math.sin(t * 3.5)) * 0.15;
        g.rotation.z = Math.sin(t * 4) * 0.07;
      }
    },
  };
}

interface Change {
  before: readonly number[];
  after: readonly number[];
}
const changes: readonly (readonly Change[])[] = [
  [
    { before: [4, 1], after: [5, 4] },
    { before: [2, 3], after: [4, 4] },
    { before: [3, 1], after: [3, 3] },
  ],
  [
    { before: [4, 3], after: [8, 5] },
    { before: [2, 5], after: [5, 8] },
    { before: [5, 2], after: [7, 6] },
  ],
  [
    { before: [8, 3], after: [9, 8] },
    { before: [3, 4], after: [8, 9] },
    { before: [7, 6], after: [7, 6] },
  ],
];
const change = (r: number, l: number) => pick(r, l, changes);
function changeCheck(p: Plan, r: number, l: number) {
  const h = change(r, l),
    g = h.after.map((a, i) => a - h.before[i]!),
    chosen = integer(p.choice, -1),
    selected = chosen === 0 || chosen === 1,
    correct = selected && g[chosen] === Math.max(...g),
    gain = selected && integer(p[`g${chosen}`], -1) === g[chosen],
    both = p.mode === 1 || g.every((v, i) => p[`g${i}`] === v),
    ok = correct && gain && both;
  return {
    ok,
    skills: { data: ok },
    feedback: ok
      ? `Grove gained ${g[0]} and bank gained ${g[1]}. ${g[0] === g[1] ? 'Both changes are equal.' : `${chosen === 0 ? 'Grove' : 'Bank'} changed more.`}`
      : !selected
        ? 'Choose a place for the hide.'
        : !correct
          ? 'Compare how many visits were added, not the busiest site today.'
          : !gain
            ? 'Measure the increase from yesterday’s end mark.'
          : 'Check how much each green strip has grown.',
  };
}
interface BankVisitor {
  animal: T.Group;
  body?: T.Group;
  wings?: T.Group[];
  site: number;
  day: number;
  index: number;
  perchHeight: number;
}

function changeFrame(b: Bench): PlaceFrame {
  const h = change(b.round, b.level),
    actions: Action[] = [],
    max = Math.max(...h.after),
    unit = Math.min(0.78, 3.55 / max),
    start = -1.38,
    headerZ = -1.70,
    gainZ = 1.69,
    tileColumns = Math.min(6, max + 1),
    numberRoute = b.direct && !b.complete,
    farEdge = -2.10,
    nearEdge = numberRoute ? (max >= tileColumns ? 3.35 : 2.70) : 2.08,
    spacing = nearEdge - farEdge + 0.28,
    centreZ = (farEdge + nearEdge) / 2,
    depth = spacing + nearEdge - farEdge,
    siteZ = [-spacing / 2, spacing / 2] as const,
    savedChoice = integer(b.plan.choice, -1),
    choice = savedChoice === 0 || savedChoice === 1 ? savedChoice : -1,
    hutX = 2.60,
    scene = glade({ width: 6.18, depth, z: centreZ });
  scene.name = 'Wildwood berry grove and flower bank observation sites';
  const visitors: BankVisitor[] = [];
  const birdColours = ['#588ba1', '#b4764f', '#8aa06b'];
  const sites = ['Grove', 'Bank'] as const;
  const hideZ = siteZ.map((z) => z + headerZ);
  const freeSite = b.complete && b.use === 1 ? (Math.max(0, choice) + Math.max(1, b.plays)) % 2 : choice;
  const hut = hide(scene, hutX, freeSite < 0 ? centreZ : hideZ[freeSite]!, 0.52);
  // A low, continuous track lets the shelter slide between the two clear lookouts.
  groundDisc(scene, '#b69b72', hutX, centreZ - 0.50, 0.50, depth * 0.49, 0.016);
  hut.rotation.y = -Math.PI / 2;
  for (const side of [-1, 1]) {
    box(hut, '#98744d', 0, 0.025, side * 0.44, 1.53, 0.05, 0.15);
    box(scene, '#927649', hutX + side * 0.23, 0.041, (hideZ[0]! + hideZ[1]!) / 2, 0.045, 0.04, spacing + 0.66);
  }

  for (let i = 0; i < 2; i++) {
    const grove = i === 0,
      site = group(scene, 0, 0, siteZ[i]!),
      guess = T.MathUtils.clamp(integer(b.plan['g' + i]), 0, max),
      picked = choice === i;
    groundDisc(site, grove ? '#b4a681' : '#a0b982', -0.48, (farEdge + nearEdge) / 2, 2.69, (nearEdge - farEdge) / 2, 0.022);

    // The plaque and its little patch of habitat form a generous physical
    // selection target. The shelter has a separate, unobstructed rail.
    const lookout = group(site, -2.12, 0.06, headerZ);
    box(lookout, picked ? '#e9c66b' : ink.bark, 0, 0.06, 0, 1.66, 0.13, 0.74);
    watchSign(lookout, sites[i]!, 0, 0.146, 0, 1.49, 0.57);
    if (picked) {
      for (const pos of [-0.77, 0.77]) cylinder(lookout, '#e9c66b', pos, 0.18, 0, 0.06, 0.09, 0.21, 8);
    }
    if (!grove) {
      // The flower bank is a real waterside habitat, kept behind the work.
      groundDisc(site, '#659aa6', 0.43, headerZ - 0.27, 1.64, 0.25, 0.043);
      for (let j = 0; j < 4; j++)
        groundDisc(site, '#789e64', -0.64 + j * 0.68, headerZ - 0.41, 0.095, 0.067, 0.062);
    }
    for (let j = 0; j < 5; j++) {
      const x = 1.44 + j * 0.53;
      if (grove) {
        const bush = group(lookout, x, -0.02, (j % 2) * 0.16);
        sphere(bush, '#668749', 0, 0.19, 0, 0.31, 0.23, 0.25);
        sphere(bush, '#819c55', 0.08, 0.27, -0.05, 0.22, 0.19, 0.19);
        for (let berry = 0; berry < 3; berry++)
          sphere(bush, '#b8484c', -0.10 + berry * 0.10, 0.28, 0.17, 0.045, 0.046, 0.046);
      } else {
        const flower = bankFlower(lookout, x, -0.04 + (j % 2) * 0.11, j % 2 ? '#d68eaf' : '#eac466');
        flower.scale.setScalar(1.17);
      }
    }
    const pad = group(lookout, hutX + 2.12, -0.06, 0);
    box(pad, picked ? '#e9c66b' : '#96764b', 0, 0.04, 0, 0.94, 0.09, 0.84);
    if (!b.complete) actions.push(act(
      grove ? 'wi06-grove' : 'wi06-bank',
      grove ? 'Hide at the grove' : 'Hide at the bank',
      () => b.edit({ choice: i, mode: b.direct ? (b.plan.mode === 2 ? 2 : 1) : 0 }, b.direct ? 'direct site' : 'hide position'),
      lookout, false, false, picked,
    ));

    const end = start + (h.before[i]! - 0.5) * unit;
    for (let day = 0; day < 2; day++) {
      const total = (day === 0 ? h.before : h.after)[i]!,
        row = group(site, 0, 0, day === 0 ? -0.63 : 0.61);
      // Day labels have their own space, in a readable two-part stake.
      // Tally signs remain meaningful even while the visitors are in flight.
      watchSign(row, day === 0 ? 'Day 1' : 'Day 2', -2.42, 0.10, -0.24, 1.07, 0.41);
      tag(row, total, -2.42, 0.13, 0.28, 0.34);
      if (grove) {
        box(row, '#896445', start + (max - 1) * unit / 2, 0.13, 0, max * unit, 0.19, 0.36);
        for (const x of [start - 0.28 * unit, start + (max - 0.72) * unit])
          box(row, '#71523e', x, 0.07, 0, 0.12, 0.14, 0.52);
      }
      for (let j = 0; j < max; j++) {
        const x = start + j * unit,
          landing = group(row, x, 0, 0),
          seen = j < total,
          extra = day === 1 && j >= h.before[i]!,
          marked = extra && j - h.before[i]! < guess && (!b.direct || b.tested || b.complete);
        groundDisc(landing, grove ? '#cfb187' : '#cad29c', 0, 0, unit * 0.46, 0.31, 0.036);
        if (grove)
          box(landing, seen ? '#e1c08f' : '#ae926b', 0, 0.231, 0, unit * 0.86, 0.025, 0.30);
        // Empty flowers and empty perches are still visible. Count the
        // recorded visitors, rather than counting plants or pieces of wood.
        const flowerScale = Math.min(1.00, unit / 0.48);
        if (!grove) {
          const flower = bankFlower(landing, 0, 0, j % 2 ? '#bc98c8' : '#d6b0da');
          flower.scale.setScalar(flowerScale);
        }

        if (seen) {
          if (grove) {
            const perchHeight = 0.245, animal = group(landing, 0, perchHeight, 0);
            const scale = Math.min(1.13, unit / 0.57);
            const body = bird(animal, 0, 0.035 * scale, 0, birdColours[j % 3]!);
            body.scale.setScalar(scale);
            for (const foot of [-1, 1])
              box(animal, '#b78443', foot * 0.065 * scale, 0.015, 0.04, 0.043 * scale, 0.025, 0.12 * scale);
            sphere(landing, '#bf555b', 0.05, 0.28, 0.19, 0.045, 0.035, 0.045);
            visitors.push({ animal, body, site: i, day, index: j, perchHeight });
          } else {
            const perchHeight = 0.45 * flowerScale;
            const model = butterfly(landing, 0, perchHeight, 0);
            model.root.scale.setScalar(Math.min(1.15, unit / 0.65));
            model.wings.forEach((w) => { w.rotation.z = 0; });
            visitors.push({ animal: model.root, wings: model.wings, site: i, day, index: j, perchHeight });
          }
        }

        if (extra && (!b.direct || b.complete || b.tested)) {
          // A tape of individual blocks starts at yesterday's endpoint.
          // A mistaken overshoot remains visible below an empty landing.
          box(landing, marked ? ink.green : '#afaa88', 0, 0.069, 0.435, unit - 0.04, 0.07, 0.24);
          if ((b.tested || b.complete) && j < total)
            box(landing, '#f1ce79', 0, 0.116, 0.435, unit - 0.05, 0.023, 0.065);
          if (!b.direct && !b.complete) {
            const value = j - h.before[i]! + 1;
            actions.push(act(
              `wi06-${i}-mark-${j}`,
              `${sites[i]}: extend to landing ${j + 1} (${value})`,
              () => b.edit({ ['g' + i]: value, mode: 0 }, 'landing endpoint'),
              landing, false, false, value === guess,
            ));
          }
        }
      }
    }
    if (!b.direct || b.tested || b.complete) {
      cord(site, '#77583c', end, -0.99, end, 1.14, 0.11, 0.042);
      for (const z of [-1.02, 1.15])
        cylinder(site, '#77583c', end, 0.20, z, 0.032, 0.044, 0.34, 8);
    }
    // Keep the measuring controls in an open strip, apart from wing and
    // day markers. In number mode it also holds a separate subtraction record.
    const result = group(site, 0, 0, gainZ);
    watchSign(result, 'Gain', -2.32, 0.10, 0, 1.04, 0.49);
    tag(result, guess, -1.27, 0.14, 0, 0.39, guess > max - h.before[i]! ? ink.red : ink.green);
    if (!b.complete) {
      for (const delta of [-1, 1]) {
        const g = knob(result, delta > 0 ? 1.02 : 0.02, 0, delta > 0);
        actions.push(act(
          `wi06-${i}-${delta > 0 ? 'more' : 'less'}`,
          `${sites[i]} gain ${delta > 0 ? '+' : '−'}1 (${guess})`,
          () => b.edit({ ['g' + i]: guess + delta, mode: b.direct ? 1 : 0 }, b.direct ? 'direct gain' : 'bar extension'),
          g, false, guess + delta < 0 || guess + delta > max,
        ));
      }
    }
    if (numberRoute) {
      // Subtract the two tally signs and record the numerical difference.
      // At higher levels, two rows keep even the largest tile easy to press.
      const tileGap = 0.72;
      for (let value = 0; value <= max; value++) {
        const row = Math.floor(value / tileColumns),
          length = Math.min(tileColumns, max + 1 - row * tileColumns),
          tile = group(site, -0.25 + centred(value % tileColumns, length, tileGap), 0.06, 2.35 + row * 0.68);
        box(tile, guess === value ? ink.green : ink.bark, 0, 0.045, 0, tileGap - 0.06, 0.10, 0.59);
        watchSign(tile, String(value), 0, 0.13, 0, tileGap - 0.16, 0.48);
        actions.push(act(
          `wi06-${i}-difference-${value}`,
          `${sites[i]}: ${h.after[i]} minus ${h.before[i]} equals ${value}`,
          () => b.edit({ ['g' + i]: value, mode: 2 }, 'compare two numerical differences'),
          tile, false, false, guess === value,
        ));
      }
    }
  }

  if (b.complete) {
    const replay = group(scene, hutX, 0.05, siteZ[1]! + gainZ);
    box(replay, ink.bark, 0, 0.07, 0, 1.25, 0.14, 0.61);
    watchSign(replay, 'Replay', 0, 0.16, 0, 1.14, 0.48);
    actions.push(act('wi06-move', 'Move the hide', () => b.play(1), hut));
    actions.push(act('wi06-compare', 'Replay yesterday and today', () => b.play(2), replay));
  }
  return {
    scene,
    actions,
    focus: [0.08, centreZ, 6.48, depth + 0.26],
    job: 'Which bank changed most?',
    message: b.complete
      ? b.use === 1
        ? 'You moved the hide. Watch the new view.'
        : b.use === 2
          ? 'Watch today’s visitors arrive beside yesterday’s watch.'
          : 'Tap the hide to move it, or the Replay plaque to watch both days.'
      : `Grove ${h.before[0]}→${h.after[0]}, bank ${h.before[1]}→${h.after[1]}. ${b.direct ? 'Mark both increases.' : 'Tap the last new visitor in each row.'} Tap the sign with the bigger gain.`,
    animate(t) {
      if (b.complete && b.use === 1)
        hut.position.z = T.MathUtils.lerp(hideZ[1 - freeSite]!, hideZ[freeSite]!, ease(t / 2.2));
      const playback = b.complete && b.use === 2;
      for (const visitor of visitors) {
        const phase = (t * 0.67 + visitor.index * 0.31 + visitor.day * 0.47 + visitor.site * 0.23) % 1;
        const activity = phase < 0.34 ? Math.sin((phase / 0.34) * Math.PI) : 0;
        const arrival = playback && visitor.day === 1
          ? ease(((t % 7.5) - visitor.index * 0.49) / 0.62)
          : 1;
        visitor.animal.visible = arrival > 0;
        // Feet stay on the perch and butterflies on flower centres. Each
        // arrival finishes with contact before the independent peck/flutter.
        visitor.animal.position.y = visitor.perchHeight + Math.sin(arrival * Math.PI) * 0.36 + (1 - arrival) * 0.17;
        visitor.animal.position.z = -0.38 * (1 - arrival);
        if (visitor.body) visitor.body.rotation.x = arrival === 1 ? activity * 0.62 : 0;
        if (visitor.wings) {
          const flutter = arrival === 1 ? 0.07 + activity * 0.18 : 0.48;
          visitor.wings.forEach((wing, j) => {
            wing.rotation.z = (j ? -1 : 1) * (0.08 + flutter * Math.sin(t * 12 + visitor.index * 1.8));
          });
        }
      }
    },
  };
}

export const watchBriefs: Record<string, Brief> = {
  WI04: {
    title: 'Return of the crescent wing',
    skill: 'data',
    initial: (r, l) => ({
      visits: 0,
      individuals: 0,
      mode: 0,
      active: 0,
      watch: 0,
      ...Object.fromEntries(
        watch(r, l).flatMap((_, i) => [
          ['seen' + i, 0],
          ['g' + i, 0],
        ]),
      ),
    }),
    check: tallyCheck,
    hint: () => 'Each landing is one visit. Pair the returning pictures with the same mark on the wings.',
    frame: watchFrame,
  },
  WI05: {
    title: 'Rooms in the model grove',
    skill: 'groups',
    initial: (r, l) =>
      Object.fromEntries(
        Array.from({ length: grove(r, l).stands - grove(r, l).fixed }, (_, i) => [`b${i}`, 0]),
      ),
    check: groveCheck,
    hint: (b) =>
      `There are ${grove(b.round, b.level).capacity} places in each box. Include the boxes already fitted. One waiting bird still needs a place.`,
    frame: groveFrame,
  },
  WI06: {
    title: 'Which bank changed most?',
    skill: 'data',
    initial: () => ({ g0: 0, g1: 0, choice: -1, mode: 0 }),
    check: changeCheck,
    hint: () =>
      'Count from yesterday’s end mark to the last visitor today.',
    frame: changeFrame,
  },
};
