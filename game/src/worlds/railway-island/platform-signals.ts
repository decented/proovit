import * as T from 'three';
import type { Action, PlaceFrame } from '../valley/contract';
import type { Bench } from '../valley/bay/glasshouse/types';
import {
  arrow,
  box,
  circuit,
  cream,
  curved,
  group,
  lever,
  marker,
  metres,
  miniature,
  navy,
  rails,
  railwayScene,
  red,
  signal,
  station,
  straight,
  teal,
  type Route,
} from './platform-art';
import {
  exitName,
  integer,
  loopName,
  loopRun,
  passingRun,
  passingSpec,
  tailRun,
  tailSpec,
} from './platform-model';

function command(id: string, label: string, run: () => void, object?: T.Group, pin = false): Action {
  return { id, label, run, object, instant: true, pin, pinHeight: 0.48 };
}

export function loopFrame(bench: Bench): PlaceFrame {
  const plan = {
    first: integer(bench.plan.first, 0, 2),
    second: integer(bench.plan.second, 0, 2),
    exit1: integer(bench.plan.exit1, 0, 2),
    exit2: integer(bench.plan.exit2, 0, 2),
  };
  const run = loopRun(plan, bench.round, bench.level);
  const scene = railwayScene();
  const actions: Action[] = [],
    tools: Action[] = [];
  const line = circuit();
  rails(scene, line.line, 0.34);
  // The first booked loop has a golden ballast bed. The second has a
  // pale base, so children can see the route before trying it.
  const ballast=(id:number)=>plan.first===id?'#d6a34f':plan.second===id?'#f1dca5':'#9c917e';
  rails(scene, line.factory, 0.34, ballast(1));
  rails(scene, line.farm, 0.34, ballast(2));
  const factory = station(
    scene,
    5.35,
    -2.58,
    bench.use === 2 ? ['#ba7852', '#ac8f49', '#6f8d9c'][bench.plays % 3]! : teal,
    2.0,
  );
  const farm = station(
    scene,
    -5.35,
    -2.46,
    bench.use === 2 ? ['#6e9b6a', '#b27f85', '#be9c57'][bench.plays % 3]! : '#8eac69',
    2.0,
  );
  factory.name = 'Factory loop marker';
  farm.name = 'Farm loop marker';
  const engine = miniature(scene, 0.34, true, bench.use === 1 ? 4 : 1);
  const from = line.start(run.start);
  const stops = [
    0.77,
    1.1 + line.span - 0.3,
    1.1 + line.span + line.length - 0.32,
    1.1 + 2 * line.span + line.length - 0.3,
  ];
  const total = line.route.length;
  const failed = bench.tested && !bench.complete;
  const distance =
    bench.complete && bench.use === 1 ? total : failed && run.firstWrong >= 0 ? stops[run.firstWrong]! : 0;
  engine.pose(from + distance, line.route);
  signal(scene, 2.45, 0.78, (bench.complete && bench.use === 1) || (plan.first === 1 && plan.exit1 === 1));
  signal(scene, -2.45, -0.78, (bench.complete && bench.use === 1) || (plan.first === 2 && plan.exit1 === 2));
  const arrow1 = arrow(scene, -1.25, 2.6, plan.exit1),
    arrow2 = arrow(scene, 1.25, 2.6, plan.exit2);
  const routeBoard = group(scene, 0, 0, 3.5);
  box(routeBoard, navy, 0, 0.13, 0, 4.28, 0.25, 0.6);
  for (let i = 0; i < 2; i++) {
    const value = i === 0 ? plan.first : plan.second;
    box(
      routeBoard,
      value === 1 ? teal : value === 2 ? '#8eac69' : cream,
      (i - 0.5) * 1.8,
      0.28,
      0,
      1.62,
      0.09,
      0.5,
    );
    metres(routeBoard, i + 1, (i - 0.5) * 1.8, 0.34, 0, 0.32, navy);
  }
  if (bench.complete) {
    actions.push(command('RA07-ride', 'Ride the full round trip', () => bench.play(1), engine.engine, true));
    actions.push(command('RA07-paint', 'Paint both loop landmarks', () => bench.play(2), factory, true));
  } else {
    if (bench.direct) {
      for (const key of ['first', 'second'] as const)
        for (const n of [1, 2]) {
          tools.push({
            ...command(
              `RA07-${key}-${n}`,
              `${key === 'first' ? 'First' : 'Second'}: ${loopName(n)} loop`,
              () => bench.edit({ [key]: n }, 'route list'),
            ),
            selected: plan[key] === n,
          });
        }
    } else {
      for (const [n, target] of [
        [1, factory],
        [2, farm],
      ] as const) {
        actions.push(
          command(
            `RA07-loop-${n}`,
            `Choose ${loopName(n)} loop ${plan.first ? 'second' : 'first'}`,
            () => bench.edit({ [plan.first ? 'second' : 'first']: n }, 'loop route'),
            target,
            true,
          ),
        );
      }
      tools.push(
        command('RA07-clear-route', 'Clear both loop choices', () =>
          bench.edit({ first: 0, second: 0 }, 'route pegs'),
        ),
      );
    }
    for (const [i, target] of [arrow1, arrow2].entries()) {
      const key = i === 0 ? 'exit1' : 'exit2';
      const act = command(
        `RA07-exit-${i + 1}`,
        `Exit ${i + 1}: ${exitName(plan[key])}`,
        () => bench.edit({ [key]: plan[key] === 1 ? 2 : 1 }, 'exit arrow'),
        target,
        !bench.direct,
      );
      (bench.direct ? tools : actions).push(bench.direct ? { ...act, object: undefined } : act);
    }
  }
  return {
    scene,
    actions,
    tools,
    ride: bench.complete && bench.use===1 ? {subject:engine.engine, seconds:12.5, width:5.4}:undefined,
    focus: [0, 0.15, 15.45, 8.55],
    message: bench.complete
      ? 'Both turns keep the locomotive leading. Ride them or paint the landmarks for your next service.'
      : `The nose faces out from ${loopName(run.start)}. Choose the two loops and their exit arrows. First ${loopName(plan.first)}, second ${loopName(plan.second)}.`,
    animate(seconds) {
      if (distance)
        engine.pose(from + distance * Math.min(1, seconds / (bench.complete ? 12.5 : 5.0)), line.route);
    },
  };
}

export function tailFrame(bench: Bench): PlaceFrame {
  const spec = tailSpec(bench.round, bench.level),
    needed = Math.max(0, spec.length - spec.nose);
  const advance = integer(bench.plan.advance, 0, needed + 3),
    run = tailRun({ advance }, spec);
  const scene = railwayScene();
  const actions: Action[] = [],
    tools: Action[] = [];
  const unit = Math.min(0.46, 6.4 / (spec.nose + needed + 3)),
    scale = (spec.length * unit) / 6.26;
  const line = straight(-7.25, 7.5, 0);
  rails(scene, line, scale);
  const extraRoute = curved([
    [-7.1, 0],
    [-2.1, 0],
    [-0.5, -1.65],
    [5.7, -1.65],
  ]);
  rails(
    scene,
    curved([
      [-2.1, 0],
      [-0.5, -1.65],
      [5.7, -1.65],
    ]),
    scale,
  );
  box(scene, cream, 0, 0.135, 0, 0.085, 0.035, scale * 2.4);
  const engine = miniature(scene, scale, true, 2);
  const mail = miniature(scene, scale, false);
  const extra = bench.complete && bench.use === 2 ? miniature(scene, scale, true, 3) : undefined;
  if (extra) extra.engine.visible = false;
  function pose(n: number) {
    const d = (spec.nose + n) * unit - 1.72 * scale + 7.25;
    engine.pose(d, line);
    extra?.pose(d - engine.spacing, line);
  }
  pose(advance);
  mail.pose(bench.complete && bench.use === 1 ? extraRoute.length - 1.15 : 0.9, extraRoute);
  const lock = lever(scene, -0.72, 1.62, run.clear && !extra, !run.clear || !!extra);
  signal(scene, -0.49, 0.9, run.clear && !extra);
  const tailX = (spec.nose + advance - spec.length) * unit;
  box(scene, run.clear ? teal : red, tailX, 0.17, scale * 0.95, 0.09, 0.04, 0.44);
  if (extra) box(scene, red, tailX - engine.spacing, 0.17, scale * 0.95, 0.09, 0.04, 0.44);
  for (let i = 0; i <= needed + 3; i++) {
    const x = (spec.nose + i) * unit;
    const peg = marker(scene, x, 1.15 + (i % 2) * 0.22, i, i === advance);
    if (!bench.complete && !bench.direct)
      actions.push(
        command(
          `RA08-mark-${i}`,
          `Move nose ${i} m farther`,
          () => bench.edit({ advance: i }, 'release marker'),
          peg,
        ),
      );
  }
  const gauge = group(scene, -3.45, 0, 2.75);
  box(gauge, '#c4b697', 0, 0.09, 0, 5.1, 0.18, 0.68);
  const rulerLength = Math.min(4.8, spec.length * 0.28);
  box(gauge, teal, 0, 0.22, 0, rulerLength, 0.06, 0.35);
  for (let n = 0; n <= spec.length; n++)
    box(gauge, cream, -rulerLength / 2 + (n * rulerLength) / spec.length, 0.26, 0, 0.02, 0.02, 0.18);
  metres(gauge, spec.length, 0, 0.3, 0, 0.29, navy);
  if (bench.complete) {
    actions.push(
      command(
        'RA08-mail',
        'Run the mail engine through the cleared points',
        () => bench.play(1),
        mail.engine,
        true,
      ),
    );
    actions.push(
      command(
        'RA08-long-train',
        'Couple another coach for a longer model test',
        () => bench.play(2),
        engine.coach,
        true,
      ),
    );
  } else if (bench.direct) {
    for (const delta of [-1, 1])
      tools.push({
        ...command(
          `RA08-advance-${delta > 0 ? 'more' : 'less'}`,
          `Advance ${advance} m ${delta > 0 ? '+' : '−'}`,
          () => bench.edit({ advance: advance + delta }, 'number'),
        ),
        disabled: advance + delta < 0 || advance + delta > needed + 3,
      });
  }
  return {
    scene,
    actions,
    tools,
    ride: bench.complete && bench.use===1 ? {subject:mail.engine, seconds:4.3, width:7.2}:undefined,
    focus: [0, -0.08, 15.0, 8],
    message: bench.complete
      ? extra
        ? 'A longer train is coupled. Its last axle is behind the white line, so the model lever locks again.'
        : 'The tail has cleared. Let the mail engine through or make a longer model.'
      : `Nose to last axle is ${spec.length} m. The nose is ${spec.nose} m beyond the white line. Mark the first safe extra distance (${advance} m selected).`,
    animate(seconds) {
      if (bench.tested && !bench.complete) pose(advance * Math.min(1, seconds / 1.8));
      if (bench.complete && bench.use === 1)
        mail.pose(T.MathUtils.lerp(0.9, extraRoute.length - 1.15, Math.min(1, seconds / 4.3)), extraRoute);
    },
  };
}

function villagePath(track: number, farm: boolean): Route {
  if (track !== 2) return straight(farm ? -7.3 : 7.3, farm ? 7.3 : -7.3, 0);
  const points: [number, number][] = [
    [-7.3, 0],
    [-3.5, 0],
    [-1.68, 1.45],
    [1.68, 1.45],
    [3.5, 0],
    [7.3, 0],
  ];
  return curved(farm ? points : points.reverse());
}
export function passFrame(bench: Bench): PlaceFrame {
  const base = passingSpec(bench.round, bench.level);
  const original = {
    farmTrack: integer(bench.plan.farmTrack, 0, 2),
    mailTrack: integer(bench.plan.mailTrack, 0, 2),
    release: integer(bench.plan.release, 0, 50),
  };
  const alternate = bench.complete && bench.use === 2;
  const spec = alternate ? { farm: base.mail, mail: base.farm } : base;
  const plan = alternate
    ? {
        farmTrack: spec.farm < spec.mail ? 2 : 1,
        mailTrack: spec.mail < spec.farm ? 2 : 1,
        release: Math.max(spec.farm, spec.mail),
      }
    : original;
  const run = passingRun(plan, spec);
  const scene = railwayScene();
  const actions: Action[] = [],
    tools: Action[] = [];
  rails(scene, straight(-7.5, 7.5), 0.38);
  rails(scene, villagePath(2, true), 0.38);
  const platform = station(scene, 0, -1.2, teal, 3.7);
  // A low open platform keeps the siding visible from the driver's
  // side of the crossing. A second canopy would hide the waiting train.
  const siding = group(scene,0,0,2.39);
  box(siding,'#a98b56',0,.12,0,3.7,.24,.88);
  box(siding,cream,0,.25,-.34,3.7,.035,.1);
  for(const x of [-1.28,1.28]){
    box(siding,navy,x,.31,.12,.43,.12,.22);
    box(siding,cream,x,.4,.12,.56,.07,.27);
  }
  const farmPath = villagePath(plan.farmTrack, true),
    mailPath = villagePath(plan.mailTrack, false);
  const farm = miniature(scene, 0.38, true, 3),
    mail = miniature(scene, 0.38, false);
  const left = lever(scene, -3.33, 2.15, plan.farmTrack === 2, bench.tested && !run.direction);
  const right = lever(scene, 3.33, 2.15, plan.mailTrack === 2, bench.tested && !run.direction);
  const release = signal(scene, 1.55, 0.64, run.ok && (bench.tested || bench.complete));
  signal(scene, -1.55, -0.64, run.ok && (bench.tested || bench.complete));
  const at = (route: Route, arrive: number, early: boolean, t: number) => {
    const start = 1.15,
      middle = route.length / 2;
    const hold = !run.direction && !early ? middle - 2.45 : middle;
    if (t <= arrive) return T.MathUtils.lerp(start, hold, Math.min(1, t / arrive));
    if (!run.ok) return hold;
    const departure = early ? plan.release : run.late + 1;
    return T.MathUtils.lerp(middle, route.length - 0.72, T.MathUtils.clamp((t - departure) / 14, 0, 1));
  };
  function simulate(t: number) {
    farm.pose(at(farmPath, spec.farm, run.farmFirst, t), farmPath);
    mail.pose(at(mailPath, spec.mail, !run.farmFirst, t), mailPath);
  }
  const finish =
    bench.complete && bench.use
      ? Math.max(plan.release, run.late) + 14
      : bench.complete || bench.tested
        ? run.late
        : 0;
  simulate(finish);
  const timeline = group(scene, 0, 0, 3.59);
  box(timeline, navy, 0, 0.11, 0, 7.0, 0.22, 0.7);
  for (let t = 0; t <= run.late + 10; t += 5) {
    const x = -3.1 + (t / (run.late + 10)) * 6.2;
    const peg = marker(scene, x, 3.55, t, plan.release === t);
    if (!bench.complete && !bench.direct && t >= run.early)
      actions.push(
        command(
          `RA09-release-${t}`,
          `Release at 09.${String(t).padStart(2, '0')}`,
          () => bench.edit({ release: t }, 'reservation strips'),
          peg,
        ),
      );
  }
  const priority = group(scene, 0, 0, -2.3);
  box(priority, navy, 0, 0.53, 0, 0.11, 1.06, 0.11);
  box(priority, run.farmFirst ? teal : '#b66d52', 0.28, 0.85, 0, 0.58, 0.32, 0.055);
  if (bench.complete) {
    actions.push(command('RA09-watch', 'Watch the two trains pass', () => bench.play(1), platform, true));
    actions.push(
      command(
        'RA09-priority',
        'Give the other service priority in a replay',
        () => bench.play(2),
        priority,
        true,
      ),
    );
  } else {
    for (const [key, name, object] of [
      ['farmTrack', 'farm', left],
      ['mailTrack', 'mail', right],
    ] as const) {
      if (bench.direct)
        for (const track of [1, 2])
          tools.push({
            ...command(`RA09-${name}-${track}`, `${name}: ${track === 1 ? 'main' : 'siding'}`, () =>
              bench.edit({ [key]: track }, 'track list'),
            ),
            selected: plan[key] === track,
          });
      else
        actions.push(
          command(
            `RA09-${name}-track`,
            `${name}: ${plan[key] === 2 ? 'siding' : plan[key] === 1 ? 'main' : 'choose track'}`,
            () => bench.edit({ [key]: plan[key] === 1 ? 2 : 1 }, 'points lever'),
            object,
            true,
          ),
        );
    }
    if (bench.direct)
      for (let t = run.early; t <= run.late + 10; t += 5)
        tools.push({
          ...command(`RA09-release-${t}`, `09.${String(t).padStart(2, '0')}`, () =>
            bench.edit({ release: t }, 'time'),
          ),
          selected: plan.release === t,
        });
  }
  return {
    scene,
    actions,
    tools,
    ride: bench.complete && bench.use ? {subject:platform, seconds:10, width:9.5}:undefined,
    focus: [0, 0, 15.2, 8.8],
    message: bench.complete
      ? alternate
        ? 'The other service leads this replay. Both still wait for a free block.'
        : 'Both trains have a clear platform and block. Watch them pass or swap priority.'
      : `Both start 09.00. Farm arrives 09.${String(spec.farm).padStart(2, '0')}; mail 09.${String(spec.mail).padStart(2, '0')}. Send the earlier train into the siding and release when the opposite block is free.`,
    animate(seconds) {
      if (finish) simulate(finish * Math.min(1, seconds / (bench.complete ? 10 : 6)));
    },
  };
}
