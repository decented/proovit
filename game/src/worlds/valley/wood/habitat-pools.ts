import * as T from 'three';
import type { Action, PlaceFrame } from '../contract';
import type { Bench } from '../bay/glasshouse/types';
import { box, cylinder, frog, group, leaf, sphere, wateringCan } from './scenery';
import { act, board, ink, knob, stamp, tag } from './field-art';
import {
  boat,
  canal,
  dish,
  paddleWheel,
  pondMarker,
  shadeScreen,
  streamGlade,
  tank,
  waterBlue,
} from './habitat-art';
import { clamp, fillRun, fillSpec, shadeRun, shadeSpec, streamRun, streamSpec } from './habitat-model';

function numberSteps(
  tools: Action[],
  bench: Bench,
  id: string,
  key: string,
  name: string,
  value: number,
  max: number,
  min = 0,
) {
  for (const delta of [-1, 1])
    tools.push(
      act(
        `${id}-${delta > 0 ? 'more' : 'less'}`,
        `${name} ${value} L ${delta > 0 ? '+' : '−'}`,
        () => bench.edit({ [key]: value + delta }, 'number'),
        undefined,
        false,
        value + delta < min || value + delta > max,
      ),
    );
}

export function fillFrame(bench: Bench): PlaceFrame {
  const spec = fillSpec(bench.round, bench.level),
    limit = spec.rim + spec.can - spec.start;
  const added = clamp(bench.plan.added, 0, limit);
  const run = fillRun({ added }, spec);
  const scene = streamGlade();
  const actions: Action[] = [],
    tools: Action[] = [];
  const bath = tank(scene, -1.82, -1.0, {
    rim: spec.rim,
    level: run.filled,
    mark: spec.target,
    firstMark: spec.firstMark,
    width: 3.07,
    depth: 2.02,
    height: 1.85,
  });
  const slotY = bath.levelY(spec.target);
  const slot = group(scene, -1.82 + bath.width / 2 + 0.09, slotY, -0.98);
  for (const z of [-0.34, 0.34]) box(slot, ink.wood, 0, 0, z, 0.16, 0.28, 0.12);
  box(slot, ink.gold, 0, 0.12, 0, 0.17, 0.065, 0.63);
  box(slot, ink.cream, 0, -0.16, 0, 0.17, 0.08, 0.64);
  const chute = box(
    scene,
    '#b6a58c',
    0.46,
    (slotY + 0.28) / 2,
    -0.99,
    Math.hypot(1.5, slotY - 0.28),
    0.095,
    0.65,
  );
  chute.rotation.z = -Math.atan2(slotY - 0.28, 1.5);
  for (const side of [-1, 1]) {
    const sideRail = box(
      scene,
      ink.wood,
      0.46,
      (slotY + 0.28) / 2 + 0.09,
      -0.99 + side * 0.34,
      Math.hypot(1.5, slotY - 0.28),
      0.06,
      0.1,
    );
    sideRail.rotation.z = chute.rotation.z;
  }
  const path: [number, number][] = [
    [1.22, -1],
    [2.5, -1.0],
    [3.36, bench.use === 2 ? 0.78 : -0.35],
  ];
  const stream = canal(scene, path, bench.complete);
  const pond = pondMarker(scene, path[2]![0] + 0.35, path[2]![1]);
  const lilies = group(scene, 3.63, 0, path[2]![1]);
  if (bench.use === 2) {
    leaf(lilies, -0.3, 0.18, 0.31).scale.setScalar(0.46);
    leaf(lilies, 0.35, 0.18, 0.19, true).scale.setScalar(0.6);
  }
  const craft = boat(scene, -1.24, bath.levelY(run.filled) + 0.05, -0.98);
  const stock = wateringCan(scene, -3.65, 2.47, true);
  tag(stock, spec.can, 0, 0.07, 0.65, 0.28);
  const dipper = group(scene, -1.32, 0, 2.61);
  cylinder(dipper, '#c8a45e', 0, 0.16, 0, 0.29, 0.23, 0.29);
  cylinder(dipper, '#819b99', 0, 0.31, 0, 0.25, 0.25, 0.05);
  box(dipper, ink.bark, 0.47, 0.24, 0, 0.52, 0.065, 0.09);
  tag(dipper, 1, 0, 0.06, 0.47, 0.25);
  const returns = dish(scene, 0.85, 2.43, run.excess);
  const hop = frog(scene, 4.3, 0.08, -2.32);
  if (bench.complete && bench.use) {
    craft.position.set(path[2]![0] + 0.35, 0.22, path[2]![1]);
    if (bench.use === 2) hop.position.set(3.8, 0.1, path[2]![1] + 0.7);
  }
  if (bench.complete) {
    actions.push(act('WI07-launch', 'Send the leaf through the slot', () => bench.play(1), craft, true));
    actions.push(
      act('WI07-lily-course', 'Move the lily markers for another course', () => bench.play(2), pond, true),
    );
  } else if (bench.direct) {
    numberSteps(tools, bench, 'WI07-topup', 'added', 'Top-up', added, limit);
  } else {
    actions.push(
      act(
        'WI07-pour-can',
        `Pour ${spec.can} L can`,
        () => bench.edit({ added: added + spec.can }, 'large can'),
        stock,
        true,
        added + spec.can > limit,
      ),
    );
    actions.push(
      act(
        'WI07-pour-dipper',
        'Pour 1 L dipper',
        () => bench.edit({ added: added + 1 }, 'dipper'),
        dipper,
        true,
        added >= limit,
      ),
    );
    actions.push(
      act(
        'WI07-scoop',
        'Return 1 L',
        () => bench.edit({ added: added - 1 }, 'return dish'),
        returns,
        true,
        added <= 0,
      ),
    );
  }
  function sail(t: number) {
    const p = T.MathUtils.clamp(t / 3.5, 0, 1);
    const startX = -1.24,
      endX = path[2]![0] + 0.35;
    const x = T.MathUtils.lerp(startX, endX, p);
    const slope = T.MathUtils.clamp((x + 0.1) / 1.45, 0, 1);
    const y = T.MathUtils.lerp(slotY + 0.05, 0.22, slope);
    const z = T.MathUtils.lerp(-0.98, path[2]![1], Math.max(0, (p - 0.64) / 0.36));
    craft.position.set(x, y, z);
    craft.rotation.y = -Math.atan2(path[2]![1] + 1, 2) * p;
  }
  return {
    scene,
    actions,
    tools,
    focus: [0, -0.23, 10.75, 7.95],
    message: bench.complete
      ? `Leaf released at ${spec.target} L. Sail through the slot or rearrange the lily course.`
      : `The tub holds ${spec.start} L at first. Release at exactly ${spec.target} L. Now ${run.filled} L in the tub${run.excess ? ` and ${run.excess} L in the return dish` : ''}.`,
    animate(seconds) {
      stream.animate(seconds);
      if (bench.complete && bench.use) sail(seconds);
      else craft.position.y = bath.levelY(run.filled) + 0.05 + 0.012 * Math.sin(seconds * 2.5);
    },
  };
}

export function streamFrame(bench: Bench): PlaceFrame {
  const spec = streamSpec(bench.round, bench.level);
  const moved = clamp(bench.plan.moved, 0, spec.upper),
    channel = clamp(bench.plan.channel, 0, 1);
  const run = streamRun({ moved, channel }, spec);
  const scene = streamGlade();
  const actions: Action[] = [],
    tools: Action[] = [];
  const total = spec.upper + spec.lower;
  const upper = tank(scene, -3.1, -1.48, {
    rim: spec.upper + 1,
    level: run.upper,
    mark: spec.upperMin,
    raised: 0.33,
    width: 2.66,
    depth: 1.88,
    height: 1.55,
  });
  const lower = tank(scene, 3.15, -0.22, {
    rim: total,
    level: run.lower,
    mark: spec.lowerMin,
    width: 2.7,
    depth: 1.92,
    height: 1.63,
  });
  const gate = group(scene, -1.45, 0.11, -1.46);
  for (const side of [-1, 1]) box(gate, ink.bark, 0, 0.67, side * 0.31, 0.12, 1.23, 0.13);
  box(gate, ink.bark, 0, 1.32, 0, 0.17, 0.13, 0.8);
  const sluice = group(gate, 0, 0.18 + Math.min(0.68, moved * 0.11), 0);
  box(sluice, '#88a69b', 0, 0.26, 0, 0.115, 0.54, 0.56);
  box(sluice, ink.cream, 0, 0.55, 0, 0.18, 0.085, 0.66);
  const handle = group(gate, 0, 1.41, 0);
  cylinder(handle, ink.gold, 0, 0.1, 0, 0.17, 0.21, 0.17);
  box(handle, ink.bark, 0, 0.24, 0, 0.62, 0.09, 0.1).rotation.y = moved * 0.6;
  const points: [number, number][] = [
    [-1.54, -1.46],
    [-0.15, channel ? 1.62 : -1.46],
    [1.33, channel ? 1.62 : -0.22],
    [1.8, -0.22],
  ];
  const stream = canal(scene, points, moved > 0);
  // The unused channel remains visible so a child can change the route without changing litres.
  const unused: [number, number][] = [
    [-1.54, -1.46],
    [-0.15, channel ? -1.46 : 1.62],
    [1.33, channel ? -0.22 : 1.62],
    [1.8, -0.22],
  ];
  canal(scene, unused, false, 0.43);
  const switchGate = group(scene, -0.6, 0.15, 0.1);
  cylinder(switchGate, ink.bark, 0, 0.19, 0, 0.25, 0.31, 0.38);
  box(switchGate, ink.gold, 0, 0.47, 0, 0.72, 0.1, 0.15).rotation.y = channel ? -0.49 : 0.49;
  const paddle = paddleWheel(scene, 1.18, channel ? 1.67 : -0.81);
  const petal = leaf(scene, -1.26, 0.28, -1.46, true);
  petal.scale.setScalar(0.55);
  if (bench.complete && bench.use === 1) paddle.wheel.rotation.x = 0.59;
  if (bench.complete && bench.use === 2) petal.position.set(3.3, lower.levelY(run.lower) + 0.04, -0.3);
  frog(scene, 4.72, 0.07, 1.67);
  const pump = group(scene, 3.05, 0, 2.62);
  cylinder(pump, ink.slate, 0, 0.27, 0, 0.16, 0.22, 0.52);
  box(pump, ink.wood, 0, 0.6, 0, 0.68, 0.095, 0.15).rotation.z = -0.24;
  tag(pump, 1, 0, 0.07, 0.37, 0.22);
  if (bench.complete) {
    actions.push(act('WI08-paddle', 'Run the paddle wheel', () => bench.play(1), paddle.stand, true));
    actions.push(act('WI08-petal', 'Float a petal down your channel', () => bench.play(2), petal, true));
  } else {
    if (bench.direct) numberSteps(tools, bench, 'WI08-transfer', 'moved', 'Transfer', moved, spec.upper);
    else {
      actions.push(
        act(
          'WI08-open-sluice',
          `Transfer another 1 L (${moved} moved)`,
          () => bench.edit({ moved: moved + 1 }, 'sluice'),
          gate,
          true,
          moved >= spec.upper,
        ),
      );
      actions.push(
        act(
          'WI08-return',
          'Pump 1 L back uphill',
          () => bench.edit({ moved: moved - 1 }, 'return pump'),
          pump,
          true,
          moved <= 0,
        ),
      );
    }
    actions.push(
      act(
        'WI08-channel',
        channel ? 'Choose the stone channel' : 'Choose the reed channel',
        () => bench.edit({ channel: 1 - channel }, 'fork gate'),
        switchGate,
        true,
      ),
    );
  }
  return {
    scene,
    actions,
    tools,
    focus: [0, -0.35, 11.5, 8.4],
    message: bench.complete
      ? `${run.upper} L above and ${run.lower} L below. Run the wheel or send a petal along the channel.`
      : `Start ${spec.upper} L above and ${spec.lower} L below. Leave at least ${spec.upperMin} above and ${spec.lowerMin} below. Now ${run.upper} L and ${run.lower} L.`,
    animate(seconds) {
      stream.animate(seconds);
      if (bench.complete && bench.use === 1) paddle.wheel.rotation.x = seconds * 2.4;
      if (bench.complete && bench.use === 2) {
        const phase = Math.min(1, seconds / 3.8) * 4;
        const i = Math.min(3, Math.floor(phase));
        const from = points[i]!,
          to = points[i + 1];
        if (to)
          petal.position.set(
            T.MathUtils.lerp(from[0], to[0], phase - i),
            0.27,
            T.MathUtils.lerp(from[1], to[1], phase - i),
          );
        else
          petal.position.set(
            T.MathUtils.lerp(from[0], 3.3, phase - i),
            T.MathUtils.lerp(0.27, lower.levelY(run.lower) + 0.04, phase - i),
            T.MathUtils.lerp(from[1], -0.3, phase - i),
          );
      }
    },
  };
}

export function shadeFrame(bench: Bench): PlaceFrame {
  const spec = shadeSpec(bench.round, bench.level);
  const shaded = clamp(bench.plan.shade, 0, 1),
    prediction = clamp(bench.plan.prediction, 0, spec.rim);
  const run = shadeRun({ shade: shaded, prediction }, spec);
  const tested = bench.tested || bench.complete;
  const scene = streamGlade();
  const actions: Action[] = [],
    tools: Action[] = [];
  const swap = bench.complete && bench.use === 1;
  const firstLevel = tested ? (swap ? run.open : run.actual) : spec.start;
  const secondLevel = tested ? (swap ? run.shadedLevel : run.open) : spec.start;
  const first = tank(scene, -2.05, -0.86, {
    rim: spec.rim,
    level: firstLevel,
    mark: spec.start,
    width: 2.75,
    depth: 1.65,
  });
  const second = tank(scene, 2.15, -0.86, {
    rim: spec.rim,
    level: secondLevel,
    mark: spec.start,
    width: 2.75,
    depth: 1.65,
  });
  const screen = shadeScreen(
    scene,
    swap ? 2.15 : shaded ? -2.05 : 0.1,
    swap || shaded ? -0.99 : -3.72,
    2.24,
    2.91,
    1.7,
  );
  const predicted = group(scene, -0.51, first.levelY(prediction), -0.86 + first.depth / 2 + 0.16);
  box(predicted, ink.gold, 0.03, 0, 0, 0.37, 0.12, 0.13);
  const predictedLabel = group(predicted, 0.31, 0, 0.08);
  predictedLabel.rotation.x = Math.PI / 2;
  tag(predictedLabel, prediction, 0, 0, 0, 0.25, ink.green);
  if (tested && !bench.complete && prediction !== run.actual) {
    const bottom = Math.min(first.levelY(prediction), first.levelY(run.actual));
    const top = Math.max(first.levelY(prediction), first.levelY(run.actual));
    box(scene, ink.red, -0.29, (bottom + top) / 2, 0.18, 0.07, Math.max(0.04, top - bottom), 0.045);
  }
  const gate = group(scene, -0.18, 0, 1.63);
  cylinder(gate, ink.wood, 0, 0.3, 0, 0.23, 0.32, 0.52);
  box(gate, shaded ? ink.green : ink.gold, 0, 0.67, 0, 0.53, 0.14, 0.2).rotation.z = shaded ? 0.56 : -0.54;
  // Sun marker and two independent loss bars are physical reads of the model rule.
  const sun = group(scene, 0, 0.1, -3.18);
  cylinder(sun, ink.gold, 0, 0.15, 0, 0.41, 0.41, 0.2, 24);
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * i) / 4;
    box(sun, ink.gold, Math.sin(a) * 0.56, 0.14, Math.cos(a) * 0.56, 0.13, 0.08, 0.27).rotation.y = a;
  }
  tag(scene, spec.loss, 1.54, 0.2, -3.17, 0.32);
  tag(scene, spec.saving, -1.54, 0.2, -3.17, 0.32, ink.green);
  const logbook = board(scene, 0.06, 3.06, 2.86, 1.44, '#e4d6b3');
  if (bench.complete && bench.use === 2) {
    for (const [i, level] of [run.shadedLevel, run.open].entries()) {
      const x = (i ? 1 : -1) * 0.66;
      box(logbook, ink.cream, x, 0.26, 0, 1.18, 0.07, 1.2);
      const h = level / spec.rim;
      box(logbook, '#9aafa3', x, 0.32, 0.08, 0.77, 0.035, 0.8);
      box(logbook, waterBlue, x, 0.35, 0.08 + (1 - h) * 0.36, 0.64, 0.037, h * 0.72);
      stamp(logbook, level, x, 0.4, -0.48, 0.27, ink.dark);
    }
  } else {
    box(logbook, ink.dark, 0, 0.24, 0, 1.52, 0.1, 0.91);
    box(logbook, ink.cream, 0, 0.31, 0, 1.46, 0.055, 0.86);
    box(logbook, ink.green, 0, 0.37, 0, 0.12, 0.05, 0.89);
  }
  if (bench.complete) {
    actions.push(
      act('WI09-move-screen', 'Put the shade over the second tub', () => bench.play(1), screen, true),
    );
    actions.push(
      act('WI09-compare', 'Compare the two levels in the field book', () => bench.play(2), logbook, true),
    );
  } else {
    actions.push(
      act(
        'WI09-screen',
        shaded ? 'Move the shade away' : 'Slide the shade over the tub',
        () => bench.edit({ shade: 1 - shaded }, 'shade screen'),
        gate,
        true,
      ),
    );
    if (bench.direct)
      numberSteps(tools, bench, 'WI09-prediction', 'prediction', 'Finish at', prediction, spec.rim);
    else {
      const up = knob(scene, 1.08, 1.91, true),
        down = knob(scene, -1.06, 1.91, false);
      actions.push(
        act(
          'WI09-peg-up',
          `Raise prediction peg to ${prediction + 1} L`,
          () => bench.edit({ prediction: prediction + 1 }, 'level peg'),
          up,
          true,
          prediction === spec.rim,
        ),
      );
      actions.push(
        act(
          'WI09-peg-down',
          `Lower prediction peg to ${prediction - 1} L`,
          () => bench.edit({ prediction: prediction - 1 }, 'level peg'),
          down,
          true,
          prediction === 0,
        ),
      );
    }
  }
  return {
    scene,
    actions,
    tools,
    focus: [0, -0.05, 11.0, 8.6],
    message: bench.complete
      ? `Shade keeps ${spec.saving} L more in this model. Move the screen or compare ${run.shadedLevel} L shaded with ${run.open} L open.`
      : `${spec.start} L at first. A sunny model turn loses ${spec.loss} L; shade saves ${spec.saving} L of that. Use the screen, predict the finish (${prediction} L).`,
    animate(seconds) {
      if (tested) {
        const p = Math.min(1, seconds / 1.8);
        first.show(T.MathUtils.lerp(spec.start, firstLevel, p));
        second.show(T.MathUtils.lerp(spec.start, secondLevel, p));
      }
    },
  };
}
