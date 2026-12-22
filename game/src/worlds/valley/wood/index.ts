import { invitations } from '../invitations';
import { field } from './field';
import { habitat as habitatProjects } from './habitat';
import * as T from 'three';
import type { Action, Outcome, PlaceGame } from '../contract';
import {
  type Cell,
  type Direction,
  type WoodJob,
  type WoodSave,
  boxCount,
  directions,
  follow,
  habitatJobs,
  inTrail,
  nestStands,
  newNest,
  newPool,
  newTrail,
  plantHabitat,
  pour,
  restoreWood,
  sameCell,
  seedsAvailable,
  spaces,
  step,
  toggleBox,
  trailColumns,
  trailPosition,
  trailRows,
  undoPour,
  water,
} from './model';
import {
  animatedFox,
  potterFox,
  bankFlower,
  bird,
  box,
  butterfly,
  cylinder,
  frog,
  groundDisc,
  group,
  habitatPlant,
  leaf,
  nestStand,
  ring,
  sphere,
  stonePoint,
  trailLink,
  trailStone,
  wateringCan,
  woodland,
  type Motion,
} from './scenery';

type Mode = 'woods' | WoodJob | 'trail-play' | 'nest-play' | 'pool-play';
const skills = { trail: 'direction', nest: 'groups', pool: 'capacity' } as const;
const titles: Record<WoodJob, string> = {
  trail: 'Follow the fox tracks',
  nest: 'Bird nesting grove',
  pool: 'Rainwater pool',
};
const views: Record<WoodJob, [number, number, number, number]> = {
  trail: [-6.35, -2.2, 7.8, 6.2],
  nest: [4.7, -3.1, 8.4, 5.8],
  pool: [5.1, 3.6, 8.8, 5.8],
};
const turnName: Record<Direction, string> = {
  north: 'north, towards the pines',
  east: 'east, towards the bird grove',
  south: 'south, towards the path',
  west: 'west, deeper into the woods',
};
const standX = [1.7, 3.25, 4.8, 6.35, 7.9];
const standZ = [-3.65, -4.2, -4.37, -4.2, -3.65];
const perches: Array<[number, number]> = [
  [2.35, -2.12],
  [4.8, -1.9],
  [7.3, -2.12],
];
const lilyPositions: Array<[number, number]> = [
  [-1.5, -0.4],
  [-0.68, 0.72],
  [0.28, -0.75],
  [1.31, 0.42],
  [-1.05, -1.04],
  [0.53, 0.82],
];
const seedReward = ' A packet of woodland wildflower seeds is ready for the village.';
const planting: Record<
  WoodJob,
  {
    spots: Array<[number, number]>;
    name: string;
    plantName: string;
    need: string;
    result: string;
  }
> = {
  trail: {
    spots: [
      [-2.95, -4.65],
      [-2.95, -3.25],
      [-2.95, -1.85],
    ],
    name: 'hazel bush',
    plantName: 'a hazel bush',
    need: 'A fox cub could use a leafy hiding place.',
    result: 'A curious fox cub sniffs its new cover.',
  },
  nest: {
    spots: [
      [2.38, -5.02],
      [3.96, -5.17],
      [5.52, -5.02],
    ],
    name: 'berry bush',
    plantName: 'a berry bush',
    need: 'The nesting birds could use a place to find berries.',
    result: 'A hungry bird flies down to look for berries.',
  },
  pool: {
    spots: [
      [4.8, 5.4],
      [6.0, 5.4],
      [7.2, 5.4],
    ],
    name: 'pond flowers',
    plantName: 'pond flowers',
    need: 'Butterflies are looking for flowers by the water.',
    result: 'A butterfly has found the fresh flowers by the pond.',
  },
};
const periods = ['Morning', 'Afternoon', 'Evening'];
const foxStops: Array<[number, number]> = [
  [-1.65, 1.42], // Main trail, clear of the keeper and the shelter on entry
  [-3.55, 1.55], // Edge of the tracking clearing
  [0.65, -1.1], // Outside the nesting grove
  [1.05, 5.35], // Bank of the rain pool
];

export const createWood: PlaceGame = (ctx) => {
  let save = restoreWood(ctx.saved);
  let mode: Mode = 'woods';
  let feedback = '';
  let wrongStone: Cell | undefined;
  let freeCell: Cell | undefined;
  let foxTrack: Cell | undefined;
  let watchingFox = false;
  let watchedBirds = false;
  let hintVisible = false;
  let foxFrom: [number, number] | undefined;
  let foxFromYaw = -0.32;
  let frogFrom: number | undefined;

  function commit(next: WoodSave, outcome?: Outcome) {
    save = next;
    ctx.change(next, outcome);
  }
  const projects = invitations(ctx, {...field,...habitatProjects},save.works,
    (works,result)=>commit({...save,works},result),
    [['WI01','WI04','WI07'],['WI02','WI05','WI08'],['WI03','WI06','WI09'],['WI10','WI11','WI12']],
    'Back to Wildwood');
  function overview() {
    mode = 'woods';
    feedback = '';
    wrongStone = undefined;
    ctx.redraw();
  }
  function openPlay(job: WoodJob) {
    mode = `${job}-play`;
    feedback = '';
    wrongStone = undefined;
    if (job === 'trail' && save.trail) freeCell = trailPosition(save.trail);
    foxTrack = undefined;
    ctx.redraw();
  }
  function guide(job: WoodJob, next = save): WoodSave {
    const key = `${job}Draft` as const;
    const draft = next[key];
    return draft && !draft.guided ? { ...next, [key]: { ...draft, guided: true } } : next;
  }
  function openDraft(job: WoodJob, next: WoodSave) {
    const guided = ctx.challenge(skills[job]).help ? guide(job, next) : next;
    if (guided !== save) commit(guided);
    else ctx.redraw();
  }
  function start(job: WoodJob, newRound = false) {
    feedback = '';
    wrongStone = undefined;
    watchedBirds = false;
    watchingFox = false;
    hintVisible = false;
    if (!newRound && save[job] && !save[`${job}Draft`]) {
      openPlay(job);
      return;
    }
    mode = job;
    const visits = save.visits[job];
    if (job === 'trail') {
      openDraft(job, save.trailDraft ? save : { ...save, trailDraft: newTrail(ctx.challenge(skills.trail).level, visits) });
    } else if (job === 'nest') {
      openDraft(job, save.nestDraft ? save : { ...save, nestDraft: newNest(ctx.challenge(skills.nest).level, visits) });
    } else {
      openDraft(job, save.poolDraft ? save : { ...save, poolDraft: newPool(ctx.challenge(skills.pool).level, visits) });
    }
  }
  function done(job: WoodJob, next: WoodSave, message: string) {
    mode = `${job}-play`;
    feedback = message + ' You earned a native plant for any restored habitat.' + seedReward;
    commit(
      { ...next, visits: { ...save.visits, [job]: Math.max(save.visits[job], save[job] ? 1 : 0) + 1 } },
      { jobs: 1, gifts: 1, skill: skills[job], result: save[`${job}Draft`]?.guided ? 'supported' : 'success' },
    );
  }
  function travel(direction: Direction) {
    wrongStone = undefined;
    const trail = save.trailDraft;
    if (!trail || mode !== 'trail') return;
    const position = trailPosition(trail),
      next = step(position, direction);
    const leg = trail.legs[trail.leg]!;
    const followed = follow(trail, direction);
    if (followed === trail) {
      wrongStone = next;
      feedback = `Those tracks head ${turnName[leg.direction]}. Try the stone on that side.`;
      commit(guide('trail'), { skill: skills.trail, result: 'miss' });
      return;
    }
    if (followed.leg === followed.legs.length) {
      freeCell = trailPosition(followed);
      foxTrack = freeCell;
      done(
        'trail',
        { ...save, trail: followed, trailDraft: null },
        `You followed all ${followed.path.length - 1} steps. Look, a fox has appeared!`,
      );
    } else {
      feedback = followed.leg !== trail.leg ? 'You found the next set of pawprints! Now turn.' : '';
      commit({ ...save, trailDraft: followed });
    }
  }
  function roam(direction: Direction) {
    if (!freeCell) return;
    const next = step(freeCell, direction);
    if (!inTrail(next)) return;
    freeCell = next;
    if (foxTrack && sameCell(next, foxTrack)) {
      watchingFox = true;
      feedback = 'You spotted the fox quietly resting. Follow another track or watch it explore.';
    } else {
      feedback = 'Explore the stones. Tap the fox to watch it sniff the ground.';
    }
    ctx.redraw();
  }
  function placeBox(index: number) {
    if (!save.nestDraft) return;
    const next = toggleBox(save.nestDraft, index);
    feedback = '';
    commit({ ...save, nestDraft: next });
  }
  function checkNest() {
    const nest = save.nestDraft;
    if (!nest) return;
    const beds = spaces(nest);
    if (beds !== nest.birds) {
      const difference = Math.abs(beds - nest.birds);
      feedback =
        beds < nest.birds
          ? `${difference} ${difference === 1 ? 'bird is' : 'birds are'} still on the ground. Hang another box to make more space.`
          : `${difference} ${difference === 1 ? 'space is' : 'spaces are'} empty. Take down a spare box for the next flock.`;
      commit(guide('nest'), { skill: skills.nest, result: 'miss' });
      return;
    }
    watchedBirds = true;
    done(
      'nest',
      { ...save, nest, nestDraft: null },
      `All ${nest.birds} birds fit in ${boxCount(nest)} boxes. Choose a perch and watch them fly!`,
    );
  }
  function addWater(volume: number) {
    const pool = save.poolDraft;
    if (!pool) return;
    const next = pour(pool, volume);
    if (next === pool) {
      feedback = 'The pool is over its marker. Tip the last can back into the rain barrel.';
      ctx.redraw();
      return;
    }
    const level = water(next);
    feedback =
      level > next.target
        ? `The water is ${level - next.target} above the line. Tip the last can back.`
        : level === next.target
          ? 'The water touches the golden marker. Check the pool to see who arrives!'
          : '';
    commit({ ...save, poolDraft: next });
  }
  function checkPool() {
    const pool = save.poolDraft;
    if (!pool) return;
    const amount = water(pool);
    if (amount !== pool.target) {
      feedback =
        amount < pool.target
          ? `The pool needs ${pool.target - amount} more. Choose a can and count the gauge.`
          : `It is ${amount - pool.target} above the golden marker. Empty the last can back into the barrel.`;
      commit(guide('pool'), { skill: skills.pool, result: 'miss' });
      return;
    }
    done(
      'pool',
      { ...save, pool, poolDraft: null },
      'The pool has just enough water! Frogs have come to the lily pads.',
    );
  }
  function hopFrog() {
    const pads = save.lilies.flatMap((present, i) => (present ? [i] : []));
    if (pads.length < 2) {
      feedback = 'The frog rests quietly. Float another lily pad to make room for a hop.';
      ctx.redraw();
      return;
    }
    const frogSpot = pads[(pads.indexOf(save.frogSpot) + 1) % pads.length]!;
    frogFrom = save.frogSpot;
    feedback = 'The frog leaps to the next lily pad and watches for insects.';
    commit({ ...save, frogSpot });
  }
  function callBirds(perch: number) {
    watchedBirds = true;
    feedback = `The birds fly to the ${['left', 'middle', 'right'][perch]} perch.`;
    commit({ ...save, perch });
  }

  return () => {
    if(mode==='woods'){
      const current=projects.render();
      if(current)return current;
    }
    const stop = foxFrom && foxStops[save.foxStop];
    const { scene, shelter } = woodland(ctx.reduced);
    const actions: Action[] = [];
    const tools: Action[] = [];
    const motions: Motion[] = [];
    const currentJob: WoodJob | undefined =
      mode === 'woods' ? undefined : (mode.replace('-play', '') as WoodJob);
    const period = save.outing;
    const habitat = habitatJobs[period]!;
    const seeds = seedsAvailable(save);
    const plantingInvite =
      mode === 'woods' && seeds > 0 && !!save[habitat] && save.plantings[habitat].includes(false);
    let message = '';
    function a(list: Action[], id: string, label: string, run: () => void, props: Partial<Action> = {}) {
      list.push({ id, label, run, ...props });
    }
    function target(
      id: string,
      label: string,
      object: T.Group,
      run: () => void,
      pin = false,
      instant = true,
      approachX?: number,
    ) {
      a(actions, id, label, run, { object, pin, instant, approachX });
    }
    function tool(id: string, label: string, run: () => void, disabled = false) {
      a(tools, id, label, run, { instant: true, disabled });
    }
    function enterPin(job: WoodJob, object: T.Group, label: string) {
      target('wood-' + job, label, object, () => start(job), true, false);
    }

    // The woods are somewhere to spend time, even before any maths work.
    // Visiting the shelter lets a child see the animals' different activity
    // through the day at their own pace.
    if (mode === 'woods') {
      const nextPeriod = (period + 1) % periods.length;
      const rest = group(shelter, 0.67, 1.33, 0.12);
      sphere(rest, ['#f5cf66', '#f3a85a', '#d3dbfa'][period]!, 0, 0, 0, 0.19, 0.19, 0.08);
      target(
        'wood-rest',
        `Rest until ${periods[nextPeriod]!.toLowerCase()}`,
        shelter,
        () => {
          feedback = '';
          watchedBirds = false;
          commit({ ...save, outing: nextPeriod });
        },
        true,
        false,
      );

      const [x, z] = foxStops[save.foxStop]!;
      const travellerFox = animatedFox(scene, x, z, ctx.reduced);
      const { root: traveller, pose } = travellerFox;
      traveller.name = 'Woodland fox';
      traveller.scale.setScalar(1.48);
      const from = foxFrom;
      foxFrom = undefined;
      const route = from
        ? new T.CatmullRomCurve3(
            (save.foxStop <= 1 ? [from, [x, z]] : [from, foxStops[0]!, [x, z]]).map(
              ([px, pz]) => new T.Vector3(px, 0, pz),
            ),
          )
        : undefined;
      const length = route?.getLength() ?? 0;
      const travelTime = length ? length / 1.3 + 0.35 : 0;
      const anticipation = travelTime ? 0.4 : 0;
      const tangent = new T.Vector3();
      const heading = (progress: number) => {
        route!.getTangentAt(progress, tangent);
        return Math.atan2(tangent.x, tangent.z);
      };
      const arriveYaw = travelTime ? heading(1) : -0.32;
      if (ctx.reduced) traveller.rotation.y = -0.32;
      else {
        const move = (t: number) => {
          const age = Math.max(0, t - anticipation);
          if (!route || !travelTime || age >= travelTime) {
            potterFox(travellerFox, Math.max(0, age - travelTime), x, z, 0.19 + period * 0.025, arriveYaw);
            return;
          }
          if (t < anticipation) {
            route.getPointAt(0, traveller.position);
            const delta = Math.atan2(Math.sin(heading(0) - foxFromYaw), Math.cos(heading(0) - foxFromYaw));
            traveller.rotation.y = foxFromYaw + delta * T.MathUtils.smoothstep(t / anticipation, 0, 1);
            pose(t, false);
            return;
          }
          const ramp = Math.min(0.35, travelTime / 3);
          const duration = travelTime - ramp;
          const remaining = travelTime - age;
          let travelled = age - ramp / 2;
          let pace = 1;
          if (age < ramp) {
            travelled = age * age / (2 * ramp);
            pace = age / ramp;
          } else if (remaining < ramp) {
            travelled = duration - remaining * remaining / (2 * ramp);
            pace = remaining / ramp;
          }
          const progress = travelled / duration;
          route.getPointAt(progress, traveller.position);
          traveller.rotation.y = heading(progress);
          pose(t, true, length / duration * pace, 0, length * progress);
        };
        move(0);
        motions.push(move);
      }
      target('wood-follow-fox', 'Watch the wandering fox', traveller, () => {
        const foxStop = (save.foxStop + 1) % foxStops.length;
        foxFrom = [traveller.position.x, traveller.position.z];
        foxFromYaw = traveller.rotation.y;
        feedback = [
          'The fox trots back to the trailhead.',
          save.trail
            ? 'The fox follows the familiar pawprints.'
            : 'The fox sniffs the pawprints by the clearing. Follow the tracks if you like.',
          save.nest
            ? 'The fox watches the birds from the safety of the path.'
            : 'The fox passes the grove where birds are waiting for nest boxes.',
          save.pool
            ? 'The fox visits the restored pool for a drink.'
            : 'The fox looks for a drink by the shallow pool.',
        ][foxStop]!;
        commit({ ...save, foxStop });
      });
    }

    // The tracking clearing is a grid of natural stepping stones in moss. Pawprints
    // and a changing marker let a child count the distances they actually walked.
    const trail = mode === 'trail' ? save.trailDraft : (save.trail ?? save.trailDraft);
    const tracking = mode === 'trail' && !!save.trailDraft;
    const trackingPlay = mode === 'trail-play' && !!save.trail;
    const cursor =
      tracking && trail
        ? trailPosition(trail)
        : trackingPlay
          ? freeCell
          : trail
            ? trailPosition(trail)
            : undefined;
    if (trail)
      for (let i = 1; i < trail.path.length; i++) trailLink(scene, trail.path[i - 1]!, trail.path[i]!);
    const board = group(scene, -6.4, 0, 1.0);
    box(board, '#846447', -0.43, 0.53, 0, 0.11, 1.06, 0.13);
    box(board, '#846447', 0.43, 0.53, 0, 0.11, 1.06, 0.13);
    box(board, '#bc986a', 0, 1.0, 0, 1.32, 0.66, 0.12);
    // Large paw sign at the trail entrance.
    sphere(board, '#705645', 0, 0.98, 0.076, 0.17, 0.13, 0.023);
    for (let i = 0; i < 3; i++) sphere(board, '#705645', (i - 1) * 0.15, 1.19, 0.077, 0.062, 0.073, 0.025);
    for (let row = 0; row < trailRows; row++)
      for (let col = 0; col < trailColumns; col++) {
        const cell: Cell = [col, row];
        const stone = trailStone(
          scene,
          cell,
          !!trail?.path.some((c) => sameCell(c, cell)),
          !!cursor && sameCell(cursor, cell),
          !!wrongStone && sameCell(wrongStone, cell),
        );
        if (mode === 'woods') {
          // One accessible entry for the whole clearing.
          board.attach(stone);
        } else if ((tracking || trackingPlay) && cursor) {
          const direction = directions.find((d) => sameCell(step(cursor, d), cell));
          if (direction) {
            if (
              tracking &&
              trail?.legs[trail.leg]?.direction === direction &&
              (hintVisible || ctx.challenge(skills.trail).help)
            )
              ring(stone, '#e5f5a2', 0, 0.21, 0, 0.51, 0.045);
            target('wood-step-' + direction, `Step ${direction}`, stone, () =>
              tracking ? travel(direction) : roam(direction),
            );
          }
        }
      }
    if (mode === 'woods')
      enterPin(
        'trail',
        board,
        save.trailDraft
          ? 'Continue fox tracks'
          : save.trail
            ? 'Fox tracks & wildlife'
            : 'Follow the fox tracks',
      );
    if (tracking || trackingPlay) {
      for (const direction of directions)
        tool(
          'wood-dir-' + direction,
          direction[0]!.toUpperCase() + direction.slice(1),
          () => (tracking ? travel(direction) : roam(direction)),
          !cursor || !inTrail(step(cursor, direction)),
        );
      if (tracking && trail) {
        const leg = trail.legs[trail.leg]!;
        message = `Tap or step ${turnName[leg.direction]} ${leg.steps - trail.steps} more ${leg.steps - trail.steps === 1 ? 'stone' : 'stones'}. ${trail.path.length - 1} steps so far.`;
      } else {
        message =
          'Explore the stones and tap the fox to watch its ears and tail. You can follow a new set of tracks whenever you like.';
        tool('wood-trail-repeat', save.trailDraft ? 'Continue new tracks' : 'New tracks', () =>
          start('trail', true),
        );
        target('wood-fresh-tracks', 'Look for fresh tracks', board, () => start('trail', true), true);
      }
    }
    if (save.trail && mode !== 'woods' && (!tracking || trackingPlay)) {
      const cell = foxTrack ?? trailPosition(save.trail);
      const [x, z] = stonePoint(cell);
      const trailFox = animatedFox(scene, x + 0.43, z - 0.34, ctx.reduced);
      const { root: animal, pose } = trailFox;
      animal.rotation.y = -0.7;
      if (trackingPlay)
        target('wood-watch-fox', 'Watch the fox', animal, () => {
          watchingFox = !watchingFox;
          feedback = watchingFox
            ? 'The fox lowers its nose to sniff the trail. Watch its little steps.'
            : 'The fox settles in the clearing.';
          ctx.redraw();
        });
      const originalX = animal.position.x,
        originalZ = animal.position.z;
      if (watchingFox) {
        if (ctx.reduced) {
          animal.rotation.y = 1.15;
          animal.position.x += 0.32;
        }
        motions.push((t) => {
          potterFox(trailFox, t, originalX, originalZ, 0.21, -0.7);
        });
      } else
        motions.push((t) => {
          pose(t, false, 0, Math.max(0, Math.sin(t * 0.85 - 1.4)) ** 5 * 0.7);
        });
    }

    // Nesting work takes place among five separate stands. Each bird and each
    // entrance hole is a physical counter, so spare and missing places can be seen.
    const nest = mode === 'nest' ? save.nestDraft : (save.nest ?? save.nestDraft);
    const nesting = mode === 'nest' && !!save.nestDraft;
    const nestingPlay = mode === 'nest-play' && !!save.nest;
    const nestCount = nest ?? newNest(ctx.challenge(skills.nest).level, save.visits.nest);
    const available = spaces(nestCount);
    const perchGroups = perches.map(([x, z], i) => {
      const g = group(scene, x, 0, z);
      cylinder(g, '#846343', 0, 0.34, 0, 0.042, 0.07, 0.67, 9);
      box(g, save.perch === i && nestingPlay ? '#d6ba81' : '#a2855b', 0, 0.69, 0, 0.9, 0.105, 0.11);
      return g;
    });
    const flock = group(scene, 4.8, 0, -1.34);
    const destinations: Array<[number, number, number]> = [];
    for (let i = 0; i < nestStands; i++) {
      const built = nestCount.boxes[i]!;
      const stand = nestStand(scene, standX[i]!, standZ[i]!, built, nestCount.capacity, i < nestCount.fixed);
      if (built)
        for (let j = 0; j < nestCount.capacity; j++) {
          destinations.push([
            standX[i]! + (j - (nestCount.capacity - 1) / 2) * 0.34,
            1.43,
            standZ[i]! + 0.48,
          ]);
        }
      if (mode === 'woods') flock.attach(stand);
      if (nesting && i >= nestCount.fixed)
        target('wood-box-' + i, `${built ? 'Take down' : 'Hang'} box ${i + 1}`, stand, () => placeBox(i));
    }
    const colours = ['#5d91a9', '#bf8551', '#8a9580', '#caac57'];
    for (let i = 0; i < nestCount.birds; i++) {
      const home = destinations[i];
      const grounded: [number, number, number] = [
        2.1 + (i % 6) * 0.92,
        0.02,
        -0.75 - Math.floor(i / 6) * 0.58,
      ];
      let [x, y, z] = home ?? grounded;
      const perched =
        (nestingPlay && watchedBirds) || (mode === 'woods' && !!save.nest && (watchedBirds || period === 1));
      if (perched) {
        const [px, pz] = perches[save.perch]!;
        x = px + ((i % 5) - 2) * 0.25;
        y = 0.79 + Math.floor(i / 5) * 0.31;
        z = pz - Math.floor(i / 5) * 0.46;
      }
      const b = bird(scene, x, y, z, colours[i % colours.length]!);
      b.scale.setScalar(0.97);
      b.rotation.y = ((i % 3) - 1) * 0.42;
      if (mode === 'woods' && save.pool && save.nest && period !== 0 && i === nestCount.birds - 1) {
        // A bird from the established grove now visits the restored pool.
        // Its familiar shelter is still there when it returns.
        b.name = 'Bird visiting the rain pool';
        b.position.set(4.3, 0.4, 4.95);
        motions.push((t) => {
          const p = (1 + Math.cos(t * 0.33)) / 2;
          b.position.set(
            4.3 + Math.sin(p * Math.PI) * 0.55,
            0.4 + Math.sin(p * Math.PI) * 1.9,
            -2.12 + p * 7.07,
          );
          b.rotation.y = Math.sin(t * 0.33) < 0 ? 0 : Math.PI;
        });
      } else if (perched) {
        const bx = x,
          bz = z,
          by = y;
        motions.push((t) => {
          const flying = Math.max(0, Math.sin(t * 1.4 + i * 0.9));
          b.position.set(
            bx + Math.cos(t * 2 + i) * flying * 0.46,
            by + flying * 0.48,
            bz + Math.sin(t * 2 + i) * flying * 0.45,
          );
          b.rotation.y = Math.sin(t + i) * 0.7;
        });
      } else if (!home && mode === 'woods') {
        const bx = x,
          bz = z;
        motions.push((t) => {
          const phase = t * 1.2 + i * 0.8;
          b.position.set(
            bx + Math.sin(phase) * 0.25,
            y + Math.max(0, Math.sin(phase * 3)) * 0.18,
            bz + Math.cos(phase) * 0.18,
          );
          b.rotation.y = Math.sin(phase) * 0.8;
        });
      } else {
        const by = y;
        motions.push((t) => {
          b.position.y = by + Math.max(0, Math.sin(t * 2.1 + i * 2.4)) * 0.044;
        });
      }
    }
    // The little ranger board sits in front of the grove, with a painted bird.
    box(flock, '#927453', 0, 0.56, 0, 0.12, 1.12, 0.12);
    box(flock, '#d3b481', 0, 0.98, 0, 1.08, 0.56, 0.12);
    sphere(flock, '#548aa4', -0.14, 0.98, 0.077, 0.22, 0.15, 0.029);
    sphere(flock, '#548aa4', 0.06, 1.09, 0.083, 0.116, 0.114, 0.032);
    box(flock, '#ad8150', 0.2, 1.07, 0.078, 0.13, 0.06, 0.033);
    if (mode === 'woods')
      enterPin(
        'nest',
        flock,
        save.nestDraft ? 'Continue nesting boxes' : save.nest ? 'Watch birds' : 'Help the birds nest',
      );
    if (nesting) {
      message = `Make room for ${nestCount.birds} birds, ${nestCount.capacity} per box. Tap stands to hang or remove boxes. ${boxCount(nestCount)} ${boxCount(nestCount) === 1 ? 'box makes' : 'boxes make'} ${available} ${available === 1 ? 'space' : 'spaces'}.`;
      tool('wood-check-nest', 'Check the boxes', checkNest);
      if (ctx.challenge(skills.nest).help && !feedback)
        message = 'Look at the waiting birds and the box openings. ' + message;
    }
    if (nestingPlay || (mode === 'woods' && save.nest)) {
      perchGroups.forEach((object, i) =>
        target('wood-perch-' + i, `Call birds to the ${['left', 'middle', 'right'][i]} perch`, object, () =>
          callBirds(i),
        ),
      );
    }
    if (nestingPlay) {
      message =
        'Tap one of the three wooden perches and watch the birds land. You can welcome another flock with different numbers.';
      tool('wood-watch-birds', watchedBirds ? 'Let birds return to boxes' : 'Watch birds fly', () => {
        watchedBirds = !watchedBirds;
        feedback = watchedBirds
          ? 'The flock comes out to the perch.'
          : 'The flock returns to the nesting boxes.';
        ctx.redraw();
      });
      tool('wood-nest-repeat', save.nestDraft ? 'Continue new boxes' : 'Welcome another flock', () =>
        start('nest', true),
      );
      target('wood-new-flock', 'Make room for more birds', flock, () => start('nest', true), true);
    }

    // An old stone-lined rain pool. The gauge has an individual wooden marking
    // for each unit, a golden target and a blue portion which actually rises.
    const pool = mode === 'pool' ? save.poolDraft : (save.pool ?? save.poolDraft);
    const filling = mode === 'pool' && !!save.poolDraft;
    const poolPlay = mode === 'pool-play' && !!save.pool;
    const poolModel = pool ?? newPool(ctx.challenge(skills.pool).level, save.visits.pool);
    const volume = water(poolModel),
      max = poolModel.target + poolModel.larger;
    const surface = 0.12 + 0.43 * Math.min(1, volume / poolModel.target);
    const pond = group(scene, 5.2, 0, 3.19);
    groundDisc(pond, '#837e58', 0, 0, 2.77, 1.94, 0.025);
    groundDisc(pond, '#b6bea0', 0, 0, 2.6, 1.77, 0.05);
    groundDisc(pond, '#7ba8a3', 0, 0, 2.3, 1.52, 0.079);
    const waterMesh = groundDisc(pond, volume > 0 ? '#5eb3c0' : '#a5ae90', 0, 0, 2.21, 1.43, surface);
    waterMesh.castShadow = false;
    for (let i = 0; i < 23; i++) {
      const angle = (i * Math.PI * 2) / 23;
      const rock = sphere(
        pond,
        i % 3 === 0 ? '#a8aa91' : '#bcc0a8',
        Math.cos(angle) * 2.39,
        0.26 + (i % 3) * 0.027,
        Math.sin(angle) * 1.65,
        0.36,
        0.3,
        0.26,
      );
      rock.rotation.y = -angle;
    }
    // Water level markings are positioned where the child can see the whole gauge.
    const gauge = group(scene, 7.92, 0, 3.1);
    const display = group(gauge, 0, 0.34, 0.22);
    display.rotation.x = -Math.PI / 4;
    const tick = Math.min(0.33, 2.55 / max);
    box(display, '#846547', 0, ((max + 1) * tick) / 2, 0, 0.96, (max + 1) * tick + 0.18, 0.16);
    box(display, '#e4d1a2', 0, ((max + 1) * tick) / 2, 0.084, 0.78, (max + 1) * tick, 0.035);
    for (let i = 1; i <= max; i++) {
      box(display, i <= volume ? '#459ec0' : '#d8c6a3', -0.08, i * tick, 0.125, 0.46, tick * 0.73, 0.044);
      box(
        display,
        i === poolModel.target ? '#f3bb39' : '#8b7c5b',
        0.28,
        i * tick,
        0.151,
        i === poolModel.target ? 0.38 : 0.17,
        0.052,
        0.045,
      );
    }
    box(display, '#f1be43', 0, poolModel.target * tick, 0.18, 0.87, 0.042, 0.058);
    box(gauge, '#917047', 0, 0.27, 0, 0.21, 0.54, 0.25);
    // The rain barrel and two distinctly sized watering cans stay in the scene.
    const barrel = group(scene, 1.93, 0, 2.24);
    cylinder(barrel, '#987448', 0, 0.5, 0, 0.43, 0.37, 0.95);
    for (const y of [0.18, 0.72, 0.98]) cylinder(barrel, '#665f4a', 0, y, 0, 0.435, 0.435, 0.06);
    cylinder(barrel, '#5a9ba5', 0, 1.016, 0, 0.35, 0.35, 0.05);
    const little = wateringCan(scene, 2.16, 4.9, false);
    const bigger = wateringCan(scene, 3.62, 5.64, true);
    if (mode === 'woods') {
      const entrance = group(scene, 5.2, 0, 3.19);
      for (const object of [pond, barrel, little, bigger, gauge]) entrance.attach(object);
      enterPin(
        'pool',
        entrance,
        save.poolDraft
          ? 'Continue the rain pool'
          : save.pool
            ? 'Play at the frog pool'
            : 'Fill the rainwater pool',
      );
    }
    if (filling) {
      target('wood-can-small', 'Small can · 1', little, () => addWater(1), true);
      target(
        'wood-can-large',
        `Large can · ${poolModel.larger}`,
        bigger,
        () => addWater(poolModel.larger),
        true,
      );
      target('wood-return-water', 'Return last can into the rain barrel', barrel, () => {
        if (save.poolDraft) {
          feedback = '';
          commit({ ...save, poolDraft: undoPour(save.poolDraft) });
        }
      });
      message = `Fill to the golden line at ${poolModel.target}. Tap a can. Small holds 1, large holds ${poolModel.larger}. The gauge has ${volume} units.`;
      tool('wood-check-pool', 'Check the water', checkPool);
      if (ctx.challenge(skills.pool).help && !feedback)
        message = 'Count the pale marks between the blue water and golden line. ' + message;
    }
    if (!save.pool || (filling && volume < poolModel.target)) {
      const waiting = frog(scene, 3.08, 0.06, 1.6);
      waiting.name = 'Frog waiting for water';
      waiting.scale.setScalar(1.65);
      waiting.rotation.y = 0.8;
      if (mode === 'woods')
        target('wood-waiting-frog', 'Help the frog find water', waiting, () => start('pool'), false, false);
      motions.push((t) => {
        waiting.position.y = 0.06 + Math.max(0, Math.sin(t * 2.1)) * 0.13;
        waiting.rotation.y = 0.8 + Math.sin(t * 0.7) * 0.28;
      });
    }
    if (save.pool && (!filling || volume >= poolModel.target)) {
      // The rainwater pool makes this bank fertile. Flowers and visiting
      // butterflies remain in the landscape when the player leaves the pool.
      for (let i = 0; i < 7; i++) {
        const angle = 0.2 + (i * Math.PI) / 6;
        const bloom = bankFlower(
          pond,
          Math.cos(angle) * 2.85,
          Math.sin(angle) * 1.98,
          i % 2 ? '#f3df96' : '#dd91b7',
        );
        bloom.name = 'Wetland wildflower';
      }
      for (let i = 0; i < 2; i++) {
        const x = -1.3 + i * 1.15,
          z = 1.65 + i * 0.32;
        const { root, wings } = butterfly(pond, x, 0.65, z);
        root.name = 'Butterfly over the wildflowers';
        motions.push((t) => {
          const phase = t * 0.95 + i * Math.PI;
          root.position.set(
            x + Math.sin(phase) * 0.47,
            0.6 + Math.sin(phase * 2) * 0.21,
            z + Math.cos(phase) * 0.34,
          );
          root.rotation.y = phase;
          wings[0]!.rotation.z = -0.7 * Math.sin(t * 11 + i);
          wings[1]!.rotation.z = 0.7 * Math.sin(t * 11 + i);
        });
      }
      lilyPositions.forEach(([x, z], i) => {
        if (save.lilies[i]) {
          const pad = leaf(pond, x, surface + 0.037, z, i % 2 === 0);
          if (poolPlay)
            target('wood-lily-' + i, `Move lily pad ${i + 1} away`, pad, () => {
              const lilies = save.lilies.map((value, index) => (index === i ? !value : value));
              const frogSpot = save.frogSpot === i ? lilies.findIndex(Boolean) : save.frogSpot;
              frogFrom = save.frogSpot === i ? save.frogSpot : undefined;
              feedback =
                save.frogSpot === i
                  ? 'The frog looks for a different lily pad.'
                  : 'The frog stays on its favourite pad.';
              commit({ ...save, lilies, frogSpot });
            });
        } else if (poolPlay) {
          const ripple = group(pond, x, surface + 0.037, z);
          ring(ripple, '#9ed0bc', 0, 0, 0, 0.24, 0.025);
          // Let a finger land in the water inside the thin ring.
          const hit = new T.Mesh(
            new T.CircleGeometry(0.37, 20),
            new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: T.DoubleSide }),
          );
          hit.rotation.x = -Math.PI / 2;
          ripple.add(hit);
          target('wood-lily-' + i, `Float a lily pad here (${i + 1})`, ripple, () => {
            feedback = 'The frog hops over to the new lily pad.';
            frogFrom = save.frogSpot;
            commit({
              ...save,
              lilies: save.lilies.map((value, index) => (index === i ? !value : value)),
              frogSpot: i,
            });
          });
        }
      });
      const first = save.frogSpot;
      const [fx, fz] = first >= 0 ? lilyPositions[first]! : [0, -0.1];
      const animal = frog(pond, fx, surface + 0.07, fz);
      animal.name = 'Frog at home in the pond';
      animal.scale.setScalar(mode === 'woods' ? 1.5 : 1.1);
      animal.rotation.y = 0.3;
      const from = frogFrom;
      frogFrom = undefined;
      if (poolPlay) target('wood-watch-frog', 'Watch the frog', animal, hopFrog);
      else if (mode === 'woods') target('wood-hop-frog', 'Watch the pond frog hop', animal, hopFrog);
      motions.push((t) => {
        if (from !== undefined && t < 0.75) {
          const [ax, az] = from >= 0 ? lilyPositions[from]! : [0, -0.1];
          const p = t / 0.75;
          animal.position.set(
            T.MathUtils.lerp(ax, fx, p),
            surface + 0.07 + Math.sin(p * Math.PI) * 0.75,
            T.MathUtils.lerp(az, fz, p),
          );
          animal.rotation.y = Math.atan2(fx - ax, fz - az);
        } else {
          animal.position.set(fx, surface + 0.07 + Math.max(0, Math.sin(t * 1.3)) * 0.038, fz);
          animal.rotation.y = 0.3;
        }
      });
      if (poolPlay && save.nest) {
        const visitor = bird(pond, -0.96, 0.3, 1.75);
        visitor.scale.setScalar(1.16);
        visitor.rotation.y = Math.PI;
        target('wood-pool-bird', 'Watch the visiting bird', visitor, () => {
          feedback = 'One of the birds from your nesting grove has come to drink at the pool.';
          ctx.redraw();
        });
        motions.push((t) => {
          visitor.position.y = 0.3 + Math.max(0, Math.sin(t * 2)) * 0.075;
          visitor.rotation.x = Math.max(0, Math.sin(t * 1.8)) * 0.3;
        });
      }
    }
    if (poolPlay) {
      const leafPile = group(scene, 2.35, 0, 5.85);
      for (let i = 0; i < 3; i++) {
        const l = leaf(leafPile, (i - 1) * 0.16, 0.03 + i * 0.008, 0);
        l.scale.setScalar(0.55);
        l.rotation.y = i * 0.8;
      }
      target(
        'wood-launch-leaf',
        'Launch a leaf boat',
        leafPile,
        () => {
          feedback = 'Your little leaf boat sails around the pool. Move the lily pads to change the scene.';
          commit({ ...save, leafBoat: true });
        },
        true,
      );
      message =
        'The frogs live here now. Tap lily pads or ripple rings to arrange them, or launch a leaf boat.';
      tool('wood-pool-repeat', save.poolDraft ? 'Continue filling' : 'Fill again after a dry spell', () =>
        start('pool', true),
      );
      target('wood-new-water', 'Check the rainwater again', barrel, () => start('pool', true), true);
    }
    if ((mode === 'woods' || poolPlay) && save.pool && save.leafBoat) {
      const craft = leaf(pond, 0, surface + 0.09, 1.0);
      craft.name = 'Your leaf boat';
      craft.scale.setScalar(0.66);
      box(craft, '#a57b4f', 0, 0.18, 0, 0.023, 0.33, 0.023);
      box(craft, '#eac96c', 0.12, 0.23, 0, 0.23, 0.24, 0.027);
      motions.push((t) => {
        craft.position.x = 1.55 * Math.sin(t * 0.65);
        craft.position.z = 1.01 * Math.cos(t * 0.65);
        craft.rotation.y = -t * 0.65;
      });
    }

    // A plant earned on any job can be used in any of the restored habitats.
    // Returning work grows the landscape; leaving for the day never withers it.
    for (const job of habitatJobs) {
      if (!save[job]) continue;
      const habitat = planting[job];
      const plants = save.plantings[job];
      const atHome = mode === 'woods' || mode === `${job}-play`;
      habitat.spots.forEach(([x, z], i) => {
        const planted = plants[i]!;
        const patch = habitatPlant(scene, job, x, z, planted);
        patch.name = planted ? `Restored ${habitat.name} ${i + 1}` : `Bare ${job} planting patch ${i + 1}`;
        if (atHome && !planted) {
          if (seeds) {
            const label = `Plant ${habitat.plantName} here (${i + 1})`;
            target(
              'wood-plant-' + job + '-' + i,
              label,
              patch,
              () => {
                const next = plantHabitat(save, job, i);
                if (next === save) return;
                const remaining = seedsAvailable(next);
                feedback = remaining
                  ? `${habitat.result} ${remaining} ${remaining === 1 ? 'plant remains' : 'plants remain'} for other patches.`
                  : habitat.result;
                commit(next);
              },
              i === plants.indexOf(false) &&
                (mode !== 'woods' || (plantingInvite && job === habitatJobs[period])),
              mode !== 'woods',
              -1.05,
            );
          } else {
            target(
              'wood-plant-' + job + '-' + i,
              `Find a plant for patch ${i + 1} (${habitat.name})`,
              patch,
              () => {
                feedback = 'Complete any woodland job to earn another plant, or carry on exploring.';
                ctx.redraw();
              },
              false,
              mode !== 'woods',
            );
          }
        }
        if (!planted) return;
        // Every restored patch attracts a small visitor the child can watch.
        let visitor: T.Group;
        if (job === 'trail') {
          const fox = animatedFox(scene, x + 0.38, z + 0.38, ctx.reduced);
          visitor = fox.root;
          visitor.scale.setScalar(0.68);
          visitor.rotation.y = -0.7;
          motions.push((t) => {
            potterFox(fox, t + i * 0.58, x + 0.38, z + 0.38, 0.15, -0.7);
          });
        } else if (job === 'nest') {
          visitor = bird(scene, x + 0.25, 0.68, z + 0.18, '#b96946');
          motions.push((t) => {
            visitor.position.y = 0.68 + Math.max(0, Math.sin(t * 1.8 + i)) * 0.13;
            visitor.rotation.x = Math.sin(t * 1.4 + i) * 0.22;
          });
        } else {
          const b = butterfly(scene, x, 0.6, z);
          visitor = b.root;
          motions.push((t) => {
            visitor.position.set(x + Math.sin(t + i) * 0.36, 0.66 + Math.sin(t * 2 + i) * 0.12, z);
            visitor.rotation.y = t + i;
            b.wings[0]!.rotation.z = -Math.sin(t * 11) * 0.7;
            b.wings[1]!.rotation.z = Math.sin(t * 11) * 0.7;
          });
        }
        visitor.name = `Visitor at ${habitat.name} ${i + 1}`;
        if (atHome)
          target(
            `wood-plant-visitor-${job}-${i}`,
            `Watch the visitor at ${habitat.name} ${i + 1}`,
            visitor,
            () => {
              feedback = habitat.result;
              ctx.redraw();
            },
          );
      });
      if (mode === `${job}-play` && plants.some((planted) => !planted)) {
        message += seeds
          ? ` ${habitat.need} Tap a bare patch to plant ${habitat.plantName}.`
          : ' You can earn another plant for the bare patches by revisiting a job.';
      }
    }

    if (mode === 'woods') {
      const news = [
        save.trail
          ? 'The fox is exploring again. Follow it or look for fresh tracks.'
          : 'The fox has left pawprints by the clearing. Can you follow them?',
        save.nest
          ? 'Birds are out of their boxes. Make room for more or watch them fly.'
          : 'Birds are waiting for nesting places in the grove.',
        save.pool
          ? 'The frogs are awake. Visit the pool or see if it needs more rainwater.'
          : 'The frog is waiting for enough water in the rain pool.',
      ][period]!;
      message = `${periods[period]} in Wildwood. ${plantingInvite ? planting[habitat].need + ' Tap a bare patch to plant.' : news} Tap a creature or wander along the paths.`;
    } else {
      if (currentJob && mode === currentJob)
        tool('wood-help', 'A little help', () => {
          hintVisible = true;
          if (currentJob === 'trail')
            feedback =
              'Follow the green ring around the next stone, counting one step for each stone you reach.';
          else if (currentJob === 'nest')
            feedback = 'Count the birds still waiting. Each box you hang has the same number of openings.';
          else
            feedback =
              'Count up from the last blue mark to the golden line. Pick a can that fills that gap or part of it.';
          commit(guide(currentJob), { skill: skills[currentJob], result: 'hint' });
        });
      if (currentJob && mode === currentJob && save[currentJob]) {
        const label =
          currentJob === 'trail'
            ? 'Watch the fox'
            : currentJob === 'nest'
              ? 'Watch existing birds'
              : 'Play at the restored pool';
        tool('wood-play-existing', label, () => openPlay(currentJob));
      }
      tool('wood-back', 'Back to woods', overview);
    }

    if(mode==='woods'){
      // Keep one physical station at each habitat. A new flower marks each completed field study.
      projects.add(actions,tools,(_,i)=>{
        const stand=group(scene,[-3.85,2.4,4.32][i]!,0,[3.75,-.65,1.73][i]!);
        cylinder(stand,'#79583a',0,.28,0,.36,.45,.56,9);
        cylinder(stand,'#e0bd82',0,.58,0,.43,.43,.08,9);
        if(i===0){
          const book=group(stand,0,.66,0);
          book.rotation.y=.38;
          box(book,'#447568',0,0,0,.57,.08,.43);
          for(const side of [-1,1]){
            box(book,'#fff1cd',side*.134,.055,0,.25,.05,.37).rotation.z=side*.1;
            for(let j=-1;j<=1;j++)box(book,'#816047',side*.134,.082,j*.08,.135,.013,.024);
          }
        }else if(i===1){
          const guest=bird(stand,0,.63,0);
          motions.push(t=>{guest.rotation.y=.78*Math.sin(.85*t);guest.rotation.x=.47*Math.max(0,Math.sin(t*2.1))**14;});
        }else{
          cylinder(stand,'#407b93',0,.8,0,.26,.19,.36);
          cylinder(stand,'#96dadc',0,.98,0,.235,.235,.02);
          for(let j=0;j<3;j++)box(stand,'#f9edc5',0,.76+j*.07,.23,.16,.022,.04);
        }
        for(let j=0;j<4;j++){
          const key='WI'+String(j<3?1+i*3+j:10+i).padStart(2,'0');
          if(projects.state.finished[key])bankFlower(stand,-.58+.38*j,.48+.12*(j%2),['#ffd874','#ffb2a3','#c3a6e6'][i]!);
        }
        return stand;
      });
    }
    return {
      scene,
      actions,
      tools,
      walkTo: mode === 'woods' && stop ? [stop[0] + 0.92, stop[1] + 1.45] : undefined,
      invitation: plantingInvite
        ? `wood-plant-${habitat}-${save.plantings[habitat].indexOf(false)}`
        : ['wood-trail', 'wood-nest', 'wood-pool'][period],
      job: currentJob ? titles[currentJob] : undefined,
      focus: currentJob ? views[currentJob] : undefined,
      keeperAt:
        (tracking || trackingPlay) && cursor
          ? stonePoint(cursor)
          : currentJob === 'nest'
            ? [1.05, -1.8]
            : currentJob === 'pool'
              ? [1.6, 4.05]
              : undefined,
      message: feedback
        ? mode === 'woods' || (mode.endsWith('-play') && !feedback.endsWith(seedReward))
          ? feedback
          : feedback + ' ' + message
        : message,
      animate: ctx.reduced
        ? undefined
        : (time) => {
            for (const move of motions) move(time);
          },
    };
  };
};
