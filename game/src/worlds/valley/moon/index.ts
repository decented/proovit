import * as T from 'three';
import type { Skill } from '@core/session/practicalSkills';
import type { Action, Outcome, PlaceFrame, PlaceGame } from '../contract';
import {
  assessGarden,
  cropKinds,
  fire,
  gardenCells,
  gardenCols,
  gardenRows,
  landing,
  mayVisit,
  newEnergy,
  newGarden,
  newOrbit,
  requiredPulses,
  restoreMoon,
  setPulses,
  sites,
  supplied,
  switchEnergy,
  toggleCell,
  type Crop,
  type EnergyPlan,
  type Job,
  type MoonSave,
  type OrbitPlan,
  type Site,
} from './model';
import {
  antenna,
  ball,
  battery,
  bedCell,
  box,
  bulb,
  cyl,
  disc,
  earthGround,
  greenhouse,
  group,
  line,
  moonGround,
  pad,
  palette,
  paths,
  planet,
  probe,
  ring,
  rocket,
  rover,
  roverPoints,
  sampleSite,
  scoutBot,
  seedling,
  solarPanel,
  space,
} from './art';

type Mode =
  'earth' | 'outbound' | 'inbound' | 'moon' | Job | 'orbit-free' | 'garden-free' | 'energy-free' | 'rover';
const skills: Record<Job, Skill> = { orbit: 'orbits', garden: 'area', energy: 'energy' };
const siteNames: Record<Site, string> = {
  base: 'Moon Base',
  ridge: 'Basalt ridge',
  crater: 'Silver crater',
  ice: 'Polar ice field',
};
const cropNames: Record<Crop, string> = {
  lettuce: 'lettuce',
  radish: 'radishes',
  strawberry: 'strawberries',
};
function plural(count: number, name: string) {
  return `${count} ${name}${count === 1 ? '' : 's'}`;
}
const moonPositions = {
  rocket: [-7, 3.9],
  dish: [-6.15, -3.6],
  greenhouse: [0, -3.3],
  energy: [6.1, -2.7],
  rover: [6.2, 3.6],
} as const;
function station(i: number, count: number, r = 2.45) {
  const a = (i * Math.PI * 2) / count;
  return [Math.sin(a) * r, -Math.cos(a) * r] as const;
}

function scoutRequest(save: MoonSave) {
  const round = Math.floor(save.scoutChecks / 4);
  switch (save.scoutChecks % 4) {
    case 0: {
      const station = round % save.relaySectors;
      return {
        name: 'radio',
        request: save.visits.orbit
          ? `Scout wants a radio reading. Steer the relay probe to station ${station + 1}, then tap Scout.`
          : 'Scout’s radio is quiet. Visit the relay dish and get a signal.',
        response: `Scout received the signal from station ${station + 1} and recorded it!`,
        ready: save.visits.orbit > 0 && save.relay === station,
        color: 0x67c4fb,
      };
    }
    case 1: {
      const crop = cropKinds[round % cropKinds.length]!;
      return {
        name: 'crops',
        request: `Scout is studying ${cropNames[crop]}. Grow some in the greenhouse and show Scout.`,
        response: `Scout photographed the ${cropNames[crop]} growing in lunar soil. The plants are still yours.`,
        ready: save.plants.includes(crop),
        color: 0x8dca69,
      };
    }
    case 2:
      return {
        name: 'charge',
        request: 'Scout needs a charge. Light the workshop and visit Scout.',
        response: 'Scout is charged and ready to explore.',
        ready: save.visits.energy > 0 && save.light,
        color: 0xffd36b,
      };
    default: {
      const site = (['ridge', 'crater', 'ice'] as const)[round % 3]!;
      return {
        name: 'rocks',
        request: `Scout wants pictures of ${siteNames[site]}. Drive the expedition rover there, then tell Scout.`,
        response: `Scout saved the expedition photographs of ${siteNames[site]}. Survey round ${round + 1} complete!`,
        ready: save.rover === site,
        color: 0xf1a174,
      };
    }
  }
}

export const createMoon: PlaceGame = (ctx) => {
  let save = restoreMoon(ctx.saved),
    mode: Mode = 'earth',
    feedback = '',
    hint = false,
    arrived = false;
  let returnPoint: [number, number] | undefined;
  let watering = false;
  let roverFrom: Site = save.rover;
  let relayFrom = save.relay,
    relayTravel = 0;
  function persist(next: MoonSave, outcome?: Outcome) {
    save = next;
    ctx.change(next, outcome);
  }
  function enter(next: Mode, message = '') {
    mode = next;
    feedback = message;
    hint = false;
    watering = false;
    ctx.redraw();
  }
  function base(message = '') {
    arrived = mode === 'outbound';
    if (mode === 'garden' || mode === 'garden-free') returnPoint = [0, -0.6];
    else if (mode === 'energy' || mode === 'energy-free') returnPoint = [6.1, -0.3];
    else if (mode === 'orbit' || mode === 'orbit-free') returnPoint = [-6.15, -1.3];
    else if (mode === 'rover') returnPoint = [6.2, 5];
    enter('moon', message);
  }
  function start(job: Job, fresh = false) {
    mode = job;
    feedback = '';
    watering = false;
    hint = ctx.challenge(skills[job]).help;
    const level = ctx.challenge(skills[job]).level,
      visit = save.visits[job];
    if (job === 'orbit') {
      if (save.orbit) ctx.redraw();
      else if (!fresh && visit > 0) {
        relayFrom = save.relay;
        relayTravel = 0;
        enter('orbit-free');
      } else persist({ ...save, orbit: newOrbit(level, visit) });
    } else if (job === 'garden') {
      if (save.planting) ctx.redraw();
      else if (!fresh && visit > 0) enter('garden-free');
      else persist({ ...save, planting: newGarden(level, visit) });
    } else if (save.energy) ctx.redraw();
    else if (!fresh && visit > 0) enter('energy-free');
    else persist({ ...save, energy: newEnergy(level, visit) });
  }
  function complete(job: Job, changed: MoonSave, message: string) {
    mode = `${job}-free` as Mode;
    feedback = message;
    hint = false;
    persist(
      { ...changed, visits: { ...save.visits, [job]: save.visits[job] + 1 } },
      { jobs: 1, gifts: 1, skill: skills[job], result: 'success' },
    );
  }
  function showHint(job: Job, message: string) {
    hint = true;
    feedback = message;
    persist(save, { skill: skills[job], result: 'hint' });
  }
  function checkOrbit() {
    const plan = save.orbit;
    if (!plan) return;
    const fired = fire(plan),
      arrival = fired.fired!;
    if (arrival !== plan.target) {
      const difference = plan.pulses - requiredPulses(plan);
      feedback = `The probe reached station ${arrival + 1}. ${difference < 0 ? 'Add' : 'Remove'} ${plural(Math.abs(difference), 'pulse')} to dock at the gold relay.`;
      persist({ ...save, orbit: fired }, { skill: 'orbits', result: 'miss' });
      return;
    }
    relayFrom = plan.start;
    relayTravel = plan.clockwise ? plan.pulses : -plan.pulses;
    complete(
      'orbit',
      { ...save, orbit: null, relay: arrival, relaySectors: plan.sectors },
      `Docked at the relay with ${plural(plan.pulses, 'pulse')}! Earth received a signal. Fly your probe around the Moon whenever you like.`,
    );
  }
  function adjustPulse(pulses: number) {
    if (save.orbit) {
      feedback = '';
      persist({ ...save, orbit: setPulses(save.orbit, pulses) });
    }
  }
  function checkGarden() {
    const plan = save.planting;
    if (!plan) return;
    const { missing, extra } = assessGarden(plan);
    if (missing || extra) {
      feedback =
        `${missing ? `Fill ${plural(missing, 'empty square')} in the rectangle. ` : ''}${extra ? `Lift ${plural(extra, 'plant')} outside it.` : ''}`.trim();
      persist(save, { skill: 'area', result: 'miss' });
      return;
    }
    // Nursery deliveries are additional plantings. They cannot uproot an existing keeper's garden.
    const plants = save.plants.map((crop, index) => crop ?? (plan.cells.includes(index) ? save.crop : null));
    watering = true;
    complete(
      'garden',
      { ...save, planting: null, plants },
      `${plan.rows} rows of ${plan.cols} made ${plan.rows * plan.cols} crops. The village has a packet of lunar seeds. ${save.visits.garden ? 'Your established crops are still growing. ' : ''}Harvest or grow your own pattern.`,
    );
  }
  function checkEnergy() {
    const plan = save.energy;
    if (!plan) return;
    const difference = supplied(plan) - plan.demand;
    if (difference) {
      feedback =
        difference < 0
          ? `${plural(-difference, 'lamp')} still ${difference === -1 ? 'needs' : 'need'} power. Switch on more energy.`
          : `There ${difference === 1 ? 'is' : 'are'} ${plural(difference, 'spare unit')} of power. Turn off a source or swap panels and batteries.`;
      persist(save, { skill: 'energy', result: 'miss' });
      return;
    }
    complete(
      'energy',
      { ...save, energy: null, grid: plan, light: true },
      `All ${plan.demand} lamps are on. Rover charged! A power experiment goes to the village. Drive to the polar ice field.`,
    );
  }
  function drive(site: Site) {
    if (!mayVisit(save, site)) {
      feedback =
        'The ice field is too far for this battery. Balance the Moon Base power first to charge the rover for longer journeys.';
      ctx.redraw();
      return;
    }
    roverFrom = save.rover;
    feedback = `Driving to ${siteNames[site]}. ${site === 'base' ? 'Choose where to explore next.' : save.samples.includes(site) ? 'You have already collected a sample here.' : 'Look for the golden sample marker.'}`;
    persist({ ...save, rover: site });
  }
  function collect() {
    const site = save.rover;
    if (site === 'base' || save.samples.includes(site)) return;
    roverFrom = site;
    feedback = `You collected a ${site === 'ice' ? 'water ice' : site === 'ridge' ? 'basalt' : 'silver-grey rock'} sample for the village. Explore another site or head home.`;
    persist({ ...save, samples: [...save.samples, site] }, { gifts: 1 });
  }
  function talkScout() {
    const request = scoutRequest(save);
    if (!request.ready) {
      feedback = request.request;
      ctx.redraw();
      return;
    }
    const next = { ...save, scoutChecks: Math.min(Number.MAX_SAFE_INTEGER, save.scoutChecks + 1) };
    feedback = `${request.response} ${scoutRequest(next).request}`;
    persist(next);
  }
  function frame(scene: T.Group, message: string, job: string, focus?: PlaceFrame['focus']): PlaceFrame {
    return { scene, actions: [], tools: [], message: feedback || message, job, focus };
  }
  function add(
    f: PlaceFrame,
    id: string,
    label: string,
    run: () => void,
    object?: T.Group,
    pin = false,
    instant = true,
    selected?: boolean,
    disabled?: boolean,
  ) {
    f.actions.push({ id, label, object, pin, instant, selected, disabled, run });
  }
  function tool(f: PlaceFrame, id: string, label: string, run: () => void, disabled = false) {
    f.tools!.push({ id, label, run, disabled });
  }
  function back(f: PlaceFrame) {
    tool(f, 'moon-base', 'Back to Moon Base', () => base());
  }

  function launchpad() {
    const scene = earthGround();
    pad(scene, 3.4, 0);
    const ship = rocket(scene, 3.4, 0.16, 0, 1.35);
    const f = frame(scene, 'The Moon rocket is ready. Walk to it or tap it to lift off.', 'Launchpad');
    add(f, 'launch', 'Launch to Moon', () => enter('outbound'), ship.p, true, false);
    f.actions[0]!.pinHeight = 4;
    f.keeperAt = [2.5, 6.1];
    return f;
  }
  function flight(outbound: boolean) {
    const scene = space(),
      earth = planet(scene, -6.0, 2.8, -0.4, 2.8, true),
      moon = planet(scene, 6.2, 2.0, -0.2, 2.1, false);
    const target = outbound ? moon : earth;
    const from = outbound ? -4.5 : 5.4,
      to = outbound ? 4.5 : -4.4;
    const ship = rocket(scene, from, 2.5, 2.2, 0.66);
    ship.plume.visible = true;
    const point = (t: number) =>
      new T.Vector3(
        T.MathUtils.lerp(from, to, t),
        2.45 + Math.sin(t * Math.PI) * 1.45,
        2.8 - Math.sin(t * Math.PI) * 1.2,
      );
    for (let i = 0; i <= 18; i++) {
      const v = point(i / 18);
      const spot = ball(scene, v.x, v.y - 0.1, v.z, 0.045, 0xffdf84, 8);
      spot.material.emissive.setHex(0xf2ae45);
      spot.material.emissiveIntensity = 0.6;
    }
    function position(t: number) {
      const current = point(t),
        next = point(Math.min(1, t + 0.01));
      ship.p.position.copy(current);
      const heading = t < 0.985 ? next.sub(current).normalize() : new T.Vector3(0, 1, 0);
      ship.p.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), heading);
      ship.plume.visible = t < 0.985;
      ship.plume.scale.y = 0.85 + Math.sin(t * 100) * 0.15;
    }
    position(ctx.reduced ? 1 : 0);
    const f = frame(
      scene,
      outbound
        ? 'Your rocket is crossing from Earth to the Moon. Tap the Moon to land.'
        : 'Your rocket is returning to Earth. Tap Earth to land at the countryside launchpad.',
      outbound ? 'Flight to the Moon' : 'Flight to Earth',
      [0, 0, 19, 10],
    );
    add(
      f,
      outbound ? 'land-moon' : 'land-earth',
      outbound ? 'Land at Moon Base' : 'Land on Earth',
      () =>
        outbound
          ? base(
              save.visits.orbit + save.visits.garden + save.visits.energy
                ? 'Welcome back to Moon Base! Your plants, relay and equipment are just as you left them. Scout is waiting.'
                : 'Welcome to Moon Base! Scout’s radio needs a signal. Visit the relay dish, or potter around the base.',
            )
          : enter('earth', 'Touchdown at the launchpad. Your lunar work is saved.'),
      target,
      true,
      true,
    );
    f.animate = (seconds) => position(Math.min(1, seconds / 3.4));
    return f;
  }
  function overview() {
    const scene = moonGround();
    paths(
      scene,
      Object.values(moonPositions).map((p) => [...p]),
    );
    const [rx, rz] = moonPositions.rocket;
    pad(scene, rx, rz);
    const ship = rocket(scene, rx, 0.15, rz, 0.94);
    const [dx, dz] = moonPositions.dish;
    const dish = antenna(scene, dx, dz, 1.15, save.visits.orbit > 0);
    const relayAngle = (save.relay * Math.PI * 2) / save.relaySectors;
    dish.rotation.y = relayAngle;
    const [gx, gz] = moonPositions.greenhouse;
    const house = greenhouse(
      scene,
      gx,
      gz,
      save.plants,
      1.12,
      save.light || (save.backup && !!ctx.gifts['power-planet']),
    );
    const [px, pz] = moonPositions.energy;
    const power = group(scene, px, 0, pz);
    box(power, 0, 0.1, 0, 4.15, 0.16, 3.2, palette.navy);
    for (let i = 0; i < 3; i++) {
      solarPanel(power, -1.37 + i * 1.37, -0.55, !!(save.grid && save.grid.panels & (1 << i)), 0.68);
      battery(
        power,
        -1.3 + i * 1.3,
        0.88,
        save.light && !!(save.grid && save.grid.packs & (1 << i)),
      ).scale.setScalar(0.51);
    }
    bulb(power, 1.92, 1.08, save.light).scale.setScalar(0.65);
    line(
      scene,
      new T.Vector3(px - 2, 0.12, pz),
      new T.Vector3(gx + 2.8, 0.12, gz + 1.4),
      0.065,
      save.light ? palette.gold : palette.track,
    );
    const [vx, vz] = moonPositions.rover;
    const roverBay = group(scene, vx, 0, vz);
    box(roverBay, 0, 0.06, 0, 2.35, 0.12, 2.6, palette.navy);
    ring(roverBay, 0, 0.14, 0, 1.03, 0.05, palette.gold);
    if (save.rover === 'base') rover(roverBay, 0, 0, 1.14, save.visits.energy > 0);
    else {
      const tracker = antenna(roverBay, 0, 0, 0.64, true);
      tracker.rotation.y = Math.PI / 3;
      bulb(roverBay, 0.83, 0.83, true, palette.teal).scale.setScalar(0.58);
    }
    // Hab module, airlock, crates and a small moving communication probe tell the story of the base.
    const hab = group(scene, -1.4, 0, 4.0);
    box(hab, 0, 0.1, 0, 3.45, 0.2, 2.5, palette.navy);
    const capsule = cyl(hab, 0, 1.05, 0, 0.88, 0.88, 3.0, palette.cream, 32);
    capsule.rotation.z = Math.PI / 2;
    for (const x of [-0.75, 0.15, 0.95]) box(hab, x, 1.32, 0.82, 0.55, 0.58, 0.09, palette.blue);
    box(hab, -0.8, 0.32, 0.98, 0.64, 0.64, 0.48, palette.teal);
    for (let i = 0; i < Math.min(save.samples.length, 3); i++) {
      box(hab, -1.1 + i * 1.05, 0.3, 1.58, 0.65, 0.49, 0.56, palette.orange);
      ball(hab, -1.1 + i * 1.05, 0.65, 1.58, 0.16, i === 2 ? 0x87d9e2 : palette.light, 12);
    }
    // The growing harvest and Scout’s observation rounds leave physical cargo and records at the hab.
    for (let i = 0; i < Math.min(4, Math.ceil(save.harvest / 4)); i++) {
      const crate = group(hab, 2.05 + (i % 2) * 0.62, 0.1 + Math.floor(i / 2) * 0.42, -0.65);
      box(crate, 0, 0.19, 0, 0.55, 0.38, 0.66, palette.orange);
      seedling(crate, cropKinds[i % cropKinds.length]!, 0.64).position.y = 0.33;
    }
    const request = scoutRequest(save);
    const scout = scoutBot(scene, 1.95, 1.75, request.ready ? palette.gold : request.color);
    const log = group(scene, 0.7, 0, 4.2);
    box(log, 0, 0.33, 0, 1.12, 0.62, 0.57, palette.navy);
    for (let i = 0; i < 4; i++)
      box(
        log,
        -0.4 + i * 0.26,
        0.68,
        0,
        0.19,
        0.08,
        0.4,
        i < save.scoutChecks % 4 ? palette.gold : palette.metal,
      );
    for (let i = 0; i < Math.min(4, Math.floor(save.scoutChecks / 4)); i++)
      box(log, -0.39 + i * 0.26, 0.44, 0.3, 0.18, 0.17, 0.04, palette.teal);
    const Earth = planet(scene, -10, 3.3, -8.6, 1.42, true);
    Earth.rotation.y = 0.8;
    const signal = save.visits.orbit ? probe(scene, dx, dz, 0.66) : undefined;
    if (signal) signal.position.set(dx + Math.sin(relayAngle) * 1.42, 2.6, dz + Math.cos(relayAngle) * 1.42);
    const f = frame(
      scene,
      request.ready
        ? 'Scout has a new reading ready to record. Tap the little helper to add it to the hab log.'
        : request.request,
      'Moon Base',
    );
    f.spaceSuit = true;
    f.invitation = request.ready
      ? 'scout'
      : ({ radio: 'orbit', crops: 'garden', charge: 'energy', rocks: 'rover' } as Record<string, string>)[
          request.name
        ];
    if (arrived) {
      f.keeperAt = [0.54, 1.42];
      arrived = false;
      returnPoint = undefined;
    } else if (returnPoint) {
      f.keeperAt = returnPoint;
      returnPoint = undefined;
    }
    add(f, 'orbit', 'Relay dish', () => start('orbit'), dish, true, false);
    add(f, 'garden', 'Lunar greenhouse', () => start('garden'), house, true, false);
    add(f, 'energy', 'Power workshop', () => start('energy'), power, true, false);
    add(
      f,
      'scout',
      request.ready ? 'Scout: reading ready' : `Scout: ${request.name}`,
      talkScout,
      scout.dock,
      true,
      true,
    );
    add(
      f,
      'rover',
      'Drive the rover',
      () => {
        manual = true;
        roverFrom = save.rover;
        enter('rover');
      },
      roverBay,
      true,
      false,
    );
    add(f, 'return-earth', 'Return to Earth', () => enter('inbound'), ship.p, false, false);
    add(
      f,
      'survey-log',
      'Read Scout’s survey log',
      () => {
        feedback = `Scout has recorded ${plural(save.scoutChecks, 'observation')}. ${plural(Math.floor(save.scoutChecks / 4), 'survey round')} complete. ${request.request}`;
        ctx.redraw();
      },
      log,
      false,
    );
    tool(f, 'return-earth-tool', 'Return to Earth', () => enter('inbound'));
    f.animate = (seconds) => {
      if (signal) {
        signal.position.y = 2.6 + Math.sin(seconds * 1.7) * 0.08;
        signal.rotation.y = relayAngle + Math.sin(seconds * 0.7) * 0.12;
      }
      scout.bot.position.x = Math.sin(seconds * 0.65) * 0.64;
      scout.bot.position.z = Math.sin(seconds * 1.3) * 0.15;
      scout.bot.rotation.y = Math.sin(seconds * 0.65) * 0.55;
      scout.head.rotation.y = Math.sin(seconds * 1.3) * 0.3;
      scout.lamp.material.emissiveIntensity = 0.68 + Math.sin(seconds * 3) * 0.2;
      Earth.rotation.y = 0.8 + seconds * 0.035;
    };
    return f;
  }
  function orbitBoard(plan: OrbitPlan | null) {
    const free = !plan,
      scene = moonGround(true),
      sectors = plan?.sectors ?? save.relaySectors,
      r = 2.46;
    antenna(scene, -5.4, -3.7, 1.05, save.visits.orbit > 0);
    paths(scene, [
      [-4.5, -3.8],
      [-4.5, 3.4],
    ]);
    const center = group(scene, 0, 0, -0.65);
    disc(center, 0, 0, 3.25, palette.navy);
    disc(center, 0, 0, 2.93, 0x46506b, 0.09);
    const miniature = planet(center, 0, 0.64, 0, 0.49, false);
    miniature.rotation.y = 0.28;
    ring(center, 0, 0.16, 0, r, 0.045, palette.metal);
    // A physical console, with a little control antenna and an illuminated rim.
    const stand = group(scene, -3.52, 0, -2.4);
    box(stand, 0, 0.23, 0, 0.82, 0.45, 0.9, palette.navy);
    antenna(stand, 0, 0, 0.45, save.visits.orbit > 0);
    for (let i = 0; i < 3; i++)
      bulb(scene, 3.42, -2.2 + i * 0.64, save.visits.orbit > 0).scale.setScalar(0.56);
    const f = frame(
      scene,
      free
        ? 'The relay is yours. Tap any station to steer the probe. Plot a different relay route when ready.'
        : `${sectors} stations. Start at blue ${plan.start + 1} and reach gold ${plan.target + 1}, moving ${plan.clockwise ? 'clockwise (increasing station numbers)' : 'anticlockwise (decreasing station numbers)'}. One pulse moves one station. Set pulses and fire.`,
      free ? 'Your lunar relay' : 'Plot the relay orbit',
      [0, 0, 9.6, 8.8],
    );
    f.spaceSuit = true;
    f.keeperAt = [-3.75, 2.85];
    const count = sectors;
    for (let i = 0; i < count; i++) {
      const [x, z] = station(i, count, r),
        point = group(center, x, 0.13, z);
      const isStart = plan?.start === i,
        isGoal = plan?.target === i;
      const onPath =
        plan &&
        (hint || ctx.challenge('orbits').help) &&
        Array.from({ length: requiredPulses(plan) }, (_, step) => landing(plan, step + 1)).includes(i);
      disc(
        point,
        0,
        0,
        0.3,
        isGoal ? palette.gold : isStart ? 0x61c1de : onPath ? palette.teal : palette.metal,
        0.04,
      );
      if (isGoal) ring(point, 0, 0.15, 0, 0.36, 0.06, palette.gold);
      const a = ((i + 0.5) * Math.PI * 2) / count;
      const arrow = box(center, Math.sin(a) * r, 0.2, -Math.cos(a) * r, 0.1, 0.05, 0.22, 0xdbe2df);
      arrow.rotation.y = plan?.clockwise === false ? Math.PI - a : -a;
      // Arrow tips indicate the actual direction of travel around the ring.
      const dir = plan?.clockwise === false ? -1 : 1;
      const tip = meshArrow(center, a, r, dir);
      tip.material.color.setHex(0xe7e3c9);
      if (free)
        add(
          f,
          `relay-${i + 1}`,
          `Steer probe to station ${i + 1}`,
          () => {
            relayFrom = save.relay;
            relayTravel = (i - save.relay + count) % count;
            feedback = `Probe is heading to station ${i + 1}. Fly wherever you choose.`;
            persist({ ...save, relay: i });
          },
          point,
          false,
          true,
          save.relay === i,
        );
    }
    const start = plan?.start ?? relayFrom;
    const craft = probe(center, 0, 0, 0.7);
    const travel = plan
      ? plan.fired === null
        ? 0
        : plan.clockwise
          ? plan.pulses
          : -plan.pulses
      : relayTravel;
    function position(progress: number) {
      const [x, z] = station(start + travel * progress, count, r);
      craft.position.set(x, 0.27, z);
      craft.rotation.y = ((start + travel * progress) * Math.PI * 2) / count;
    }
    position(ctx.reduced ? 1 : 0);
    f.animate = (seconds) => position(Math.min(1, seconds / 1.8));
    if (free) {
      add(f, 'relay-console', 'Plan another relay route at the console', () => startJob('orbit'), stand);
      tool(f, 'new-orbit', 'Plot a new route', () => startJob('orbit'));
      back(f);
      return f;
    }
    const total = plan.sectors - 1;
    for (let i = 1; i <= total; i++) {
      const x = (i - (total + 1) / 2) * 0.85;
      const token = group(scene, x, 0, 3.05);
      box(token, 0, 0.06, 0, 0.75, 0.12, 0.72, palette.navy);
      cyl(token, 0, 0.19, 0, 0.28, 0.28, 0.18, i <= plan.pulses ? palette.orange : palette.metal, 16);
      if (i <= plan.pulses) ball(token, 0, 0.34, 0, 0.1, palette.gold, 10);
      add(
        f,
        `pulse-${i}`,
        `Set ${plural(i, 'pulse')}`,
        () => adjustPulse(i),
        token,
        false,
        true,
        i === plan.pulses,
      );
    }
    // The pulse count and fire status remain legible without relying on the 3-D display.
    f.message = `${f.message} Set: ${plural(plan.pulses, 'pulse')}.`;
    tool(f, 'pulse-minus', '− Pulse', () => adjustPulse(plan.pulses - 1), plan.pulses === 0);
    tool(f, 'pulse-plus', '+ Pulse', () => adjustPulse(plan.pulses + 1), plan.pulses === total);
    add(f, 'fire-console', 'Fire the selected pulses at the console', checkOrbit, stand);
    tool(f, 'fire', 'Fire pulses', checkOrbit);
    tool(f, 'orbit-hint', 'Show path', () =>
      showHint(
        'orbit',
        'Count the turquoise stations along the arrows, then the gold station. Use one pulse for each step.',
      ),
    );
    back(f);
    return f;
  }
  function meshArrow(center: T.Group, a: number, r: number, dir: number) {
    const arrow = cyl(center, Math.sin(a) * r, 0.21, -Math.cos(a) * r, 0, 0.1, 0.28, palette.gold, 3);
    arrow.quaternion.setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      new T.Vector3(Math.cos(a) * dir, 0, Math.sin(a) * dir),
    );
    return arrow;
  }
  function startJob(job: Job) {
    start(job, true);
  }
  function planting() {
    const plan = save.planting,
      free = mode === 'garden-free' || !plan,
      scene = moonGround(true);
    // The close view is the crop module on the Moon’s surface. Other base structures sit
    // beyond the glass, and a service path and tanks lead to the open front.
    paths(scene, [
      [0, 3.5],
      [5.1, 2.9],
      [-5.5, 2.4],
    ]);
    antenna(scene, -6.1, -4.1, 0.84, save.visits.orbit > 0);
    for (let i = 0; i < 2; i++) solarPanel(scene, 5.1 + i * 1.25, -3.9, save.light, 0.82);
    const lit = save.light || (save.backup && !!ctx.gifts['power-planet']);
    box(scene, 0, 0.05, -0.15, 6.5, 0.1, 5.3, palette.navy);
    for (const z of [-2.7, 2.4]) box(scene, 0, 0.16, z, 6.55, 0.25, 0.18, palette.teal);
    for (const x of [-3.18, 3.18]) box(scene, x, 0.16, -0.15, 0.18, 0.25, 5.15, palette.teal);
    // The bed sits in a working greenhouse, with piping, supports and a seed store.
    for (const x of [-3.27, 3.27])
      for (const z of [-2.78, 2.52]) {
        box(scene, x, 0.78, z, 0.13, 1.43, 0.13, palette.cream);
        box(scene, x, 0.13, z, 0.26, 0.2, 0.26, palette.teal);
      }
    box(scene, 0, 1.48, -2.78, 6.66, 0.16, 0.15, palette.cream);
    box(scene, 0, 0.56, -2.83, 6.65, 0.62, 0.13, 0xa4d9dc, 0, 0.45);
    for (const x of [-3.27, 3.27]) {
      box(scene, x, 0.65, -0.15, 0.07, 0.8, 5.25, 0xa4d9dc, 0, 0.25);
      box(scene, x, 1.45, -0.15, 0.12, 0.12, 5.3, palette.cream);
    }
    for (const x of [-2.2, 0, 2.2])
      box(
        scene,
        x,
        1.38,
        -2.62,
        1.05,
        0.12,
        0.17,
        lit ? palette.gold : palette.metal,
        lit ? palette.gold : 0,
      );
    for (const x of [-2.88, 2.88])
      line(scene, new T.Vector3(x, 0.3, -2.65), new T.Vector3(x, 0.3, 2.41), 0.05, palette.teal);
    for (let i = 0; i < 5; i++) box(scene, -2.26 + i * 1.13, 0.19, -2.78, 0.72, 0.16, 0.35, palette.orange);
    const f = frame(
      scene,
      free
        ? `Grow a pattern of ${cropNames[save.crop]}. Tap the soil to plant or lift a crop. Harvest whenever you like, or choose another crop.`
        : levelGardenMessage(plan),
      free ? 'Your lunar garden' : 'Greenhouse beds',
      [0, 0, 9.5, 7.4],
    );
    f.keeperAt = [3.8, 2.6];
    f.spaceSuit = true;
    if (save.visits.garden && !free && !feedback)
      f.message += ' This nursery delivery keeps the existing garden safe.';
    const target = plan ? gardenCells(plan) : [];
    const outline = !!plan && (plan.rows * plan.cols <= 6 || hint || ctx.challenge('area').help);
    for (let r = 0; r < gardenRows; r++)
      for (let c = 0; c < gardenCols; c++) {
        const i = r * gardenCols + c;
        const crop = free ? (save.plants[i] ?? null) : plan!.cells.includes(i) ? save.crop : null;
        const cell = bedCell(
          scene,
          (c - 2) * 1.13,
          (r - 1.5) * 1.13 - 0.14,
          crop,
          outline && target.includes(i),
          1.16,
        );
        add(
          f,
          `cell-${r + 1}-${c + 1}`,
          `Row ${r + 1}, square ${c + 1}: ${crop ? `lift ${cropNames[crop]}` : `plant ${cropNames[save.crop]}`}`,
          () => {
            feedback = '';
            watering = false;
            if (free) {
              const plants = [...save.plants];
              plants[i] = plants[i] ? null : save.crop;
              persist({ ...save, plants });
            } else persist({ ...save, planting: toggleCell(plan!, i) });
          },
          cell,
          false,
          true,
          !!crop,
        );
      }
    const cropSelector = group(scene, -3.92, 0, 0.1);
    box(cropSelector, 0, 0.11, 0, 0.7, 0.2, 1.75, palette.metal);
    bedCell(cropSelector, 0, 0, save.crop, false, 0.8);
    add(f, 'change-crop', `Choose another crop (${cropNames[save.crop]})`, cycleCrop, cropSelector, false);
    const tank = group(scene, 3.85, 0, -1.65);
    cyl(tank, 0, 0.68, 0, 0.42, 0.42, 1.26, palette.metal, 20);
    cyl(tank, 0, 1.33, 0, 0.32, 0.39, 0.12, palette.teal, 12);
    box(tank, 0, 0.65, 0.43, 0.24, 0.55, 0.07, 0x70d1dd, 0x4e9da9);
    line(tank, new T.Vector3(-0.35, 0.35, 0), new T.Vector3(-0.9, 0.35, 0), 0.06, palette.teal);
    const drops: T.Mesh[] = [];
    if (watering) {
      for (let i = 0; i < 15; i++) {
        const drop = ball(
          scene,
          ((i % 5) - 2) * 1.13,
          0.45,
          (Math.floor(i / 5) - 1) * 1.3,
          0.065,
          0x83e8f5,
          8,
        );
        drops.push(drop);
      }
      f.animate = (seconds) => {
        for (let i = 0; i < drops.length; i++) {
          const drop = drops[i]!;
          drop.visible = seconds < 2.2;
          drop.position.y = 0.4 + (1 - ((seconds * 1.8 + i * 0.19) % 1)) * 0.75;
        }
      };
    }
    if (free) {
      const harvest = save.plants.filter(Boolean).length;
      const harvestCrop = () => {
        watering = false;
        feedback = `You harvested ${plural(harvest, 'crop')}! Change crop or plant a new pattern.`;
        persist({ ...save, harvest: save.harvest + harvest, plants: save.plants.map(() => null) });
      };
      const basket = group(scene, -3.9, 0, 2.1);
      box(basket, 0, 0.24, 0, 0.82, 0.48, 0.88, palette.orange);
      box(basket, 0, 0.49, 0, 0.68, 0.07, 0.71, palette.soil);
      for (let i = 0; i < Math.min(harvest, 4); i++) {
        const plant = seedling(basket, save.plants.filter((crop): crop is Crop => !!crop)[i]!, 0.46);
        plant.position.set(((i % 2) - 0.5) * 0.26, 0.5, (Math.floor(i / 2) - 0.5) * 0.32);
      }
      add(
        f,
        'harvest-basket',
        `Harvest into basket (${plural(harvest, 'crop')})`,
        harvestCrop,
        basket,
        false,
        true,
        undefined,
        harvest === 0,
      );
      add(
        f,
        'irrigation',
        'Water the garden',
        () => {
          watering = true;
          feedback = 'The irrigation pipe is misting your plants. Take a look under the grow lamps.';
          ctx.redraw();
        },
        tank,
        false,
      );
      tool(f, 'harvest', `Harvest ${plural(harvest, 'crop')}`, harvestCrop, harvest === 0);
      tool(f, 'change-crop-tool', `Crop: ${cropNames[save.crop]}`, cycleCrop);
      tool(f, 'new-garden', 'Plan a new delivery', () => startJob('garden'));
    } else {
      f.message = `${f.message} Planted: ${plan.cells.length}.`;
      add(f, 'nursery-water', 'Water the seed tray', checkGarden, tank, false);
      tool(f, 'check-garden', 'Water and check', checkGarden);
      tool(f, 'garden-hint', 'Show planting plan', () =>
        showHint(
          'garden',
          'The turquoise border follows your planting. Count along a row and down a column.',
        ),
      );
      tool(
        f,
        'clear-tray',
        'Clear tray',
        () => {
          feedback = '';
          persist({ ...save, planting: { ...plan, cells: [] } });
        },
        plan.cells.length === 0,
      );
    }
    back(f);
    return f;
  }
  function cycleCrop() {
    const crop = cropKinds[(cropKinds.indexOf(save.crop) + 1) % cropKinds.length]!;
    watering = false;
    feedback = `${cropNames[crop][0]!.toUpperCase() + cropNames[crop].slice(1)} selected. Tap the soil squares.`;
    persist({ ...save, crop });
  }
  function levelGardenMessage(plan: NonNullable<MoonSave['planting']>) {
    return plan.rows * plan.cols <= 9
      ? `Plant a rectangle of ${plan.rows} rows, ${plan.cols} squares across. Start anywhere. Then water.`
      : `Grow ${plan.rows * plan.cols} crops in ${plan.rows} equal rows anywhere in the bed. How many fit across?`;
  }
  function energyBoard() {
    const free = mode === 'energy-free';
    const plan: EnergyPlan = free ? (save.grid ?? { ...newEnergy(1, 0), panels: 7 }) : save.energy!;
    const scene = moonGround(true),
      total = supplied(plan),
      load = free && !save.light ? 0 : total;
    const f = frame(
      scene,
      free
        ? `The greenhouse and rover charge station are yours. ${save.light ? 'Lights are shining.' : 'Lights are switched off.'} Try the rover or work on a new energy balance.`
        : `Switch on solar panels (${plan.panelYield} unit${plan.panelYield === 1 ? '' : 's'} each) and battery packs (${plan.packYield} unit${plan.packYield === 1 ? '' : 's'} each). The workshop needs exactly ${plan.demand} units.`,
      free ? 'Powered workshop' : 'Power Moon Base',
      [0, 0, 11.5, 8.2],
    );
    f.spaceSuit = true;
    f.keeperAt = [5, 2.85];
    box(scene, -2.3, 0.05, 0, 5.75, 0.1, 5.4, palette.navy);
    box(scene, 3.4, 0.05, 0, 4.6, 0.1, 5.4, palette.navy);
    for (let i = 0; i < 3; i++) {
      const x = -4.12 + i * 1.7,
        panelOn = !!(plan.panels & (1 << i)),
        batteryOn = !!(plan.packs & (1 << i));
      const panel = solarPanel(scene, x, -1.6, panelOn, 0.94),
        pack = battery(scene, x, 1.5, batteryOn);
      for (let j = 0; j < plan.panelYield; j++)
        ball(
          panel,
          (j - (plan.panelYield - 1) / 2) * 0.29,
          0.35,
          0.77,
          0.09,
          panelOn ? palette.gold : palette.metal,
          12,
        );
      for (let j = 0; j < plan.packYield; j++)
        ball(
          pack,
          (j - (plan.packYield - 1) / 2) * 0.31,
          0.27,
          0.73,
          0.1,
          batteryOn ? palette.gold : palette.metal,
          12,
        );
      line(
        scene,
        new T.Vector3(x, 0.12, -0.87),
        new T.Vector3(x, 0.12, 0),
        0.045,
        panelOn ? palette.gold : palette.track,
      );
      line(
        scene,
        new T.Vector3(x, 0.12, 0.73),
        new T.Vector3(x, 0.12, 0),
        0.045,
        batteryOn ? palette.gold : palette.track,
      );
      if (!free) {
        add(
          f,
          `panel-${i + 1}`,
          `Solar panel ${i + 1}: ${panelOn ? 'on' : 'off'}, ${plural(plan.panelYield, 'unit')}`,
          () => {
            feedback = '';
            persist({ ...save, energy: switchEnergy(plan, 'panels', i) });
          },
          panel,
          false,
          true,
          panelOn,
        );
        add(
          f,
          `pack-${i + 1}`,
          `Battery ${i + 1}: ${batteryOn ? 'on' : 'off'}, ${plural(plan.packYield, 'unit')}`,
          () => {
            feedback = '';
            persist({ ...save, energy: switchEnergy(plan, 'packs', i) });
          },
          pack,
          false,
          true,
          batteryOn,
        );
      }
    }
    line(
      scene,
      new T.Vector3(-4.2, 0.13, 0),
      new T.Vector3(1.55, 0.13, 0),
      0.065,
      load ? palette.gold : palette.track,
    );
    const loadBoard = group(scene, 3.4, 0, 0);
    // A work module with physical cables and illuminated demand lamps.
    box(loadBoard, 0, 0.08, -2.48, 3.8, 0.16, 0.28, palette.teal);
    box(loadBoard, -1.96, 0.09, 0, 0.15, 0.18, 4.85, palette.teal);
    box(loadBoard, 1.96, 0.09, 0, 0.15, 0.18, 4.85, palette.teal);
    for (let i = 0; i < 2; i++) {
      const z = -2.66;
      box(scene, -3.75 + i * 1.56, 0.28, z, 0.72, 0.55, 0.38, palette.cream);
      box(scene, -3.75 + i * 1.56, 0.42, z + 0.23, 0.37, 0.13, 0.1, palette.teal);
    }
    for (let i = 0; i < plan.demand; i++) {
      const x = -1.55 + (i % 4) * 1.02,
        z = -1.65 + Math.floor(i / 4) * 1.05;
      bulb(loadBoard, x, z, i < load);
    }
    const extra = Math.max(0, total - plan.demand);
    for (let i = 0; i < Math.min(8, extra); i++)
      ball(loadBoard, -1.55 + (i % 4) * 0.97, 0.19, 2.0 + Math.floor(i / 4) * 0.3, 0.13, palette.orange, 12);
    if (!free) {
      f.message = `${f.message} Supply ${total} / ${plan.demand}.`;
      add(f, 'check-grid-connection', 'Connect the supply cable', checkEnergy, loadBoard);
      tool(f, 'check-energy', 'Connect and check', checkEnergy);
      tool(f, 'energy-hint', 'Show how to balance', () =>
        showHint(
          'energy',
          'Start with solar. Count the golden dots for the energy it makes. Then use or swap batteries until every demand lamp lights without spare orange dots.',
        ),
      );
      tool(
        f,
        'clear-grid',
        'Switch all off',
        () => {
          feedback = '';
          persist({ ...save, energy: { ...plan, panels: 0, packs: 0 } });
        },
        total === 0,
      );
    } else {
      add(
        f,
        'toggle-lamps',
        save.light ? 'Switch workshop lights off' : 'Switch workshop lights on',
        () => {
          feedback = '';
          persist({ ...save, light: !save.light });
        },
        loadBoard,
        true,
        true,
        save.light,
      );
      tool(f, 'new-energy', 'Balance new demand', () => startJob('energy'));
      tool(f, 'charged-rover', 'Drive the charged rover', () => {
        manual = false;
        roverFrom = save.rover;
        enter('rover');
      });
    }
    if (ctx.gifts['power-planet']) {
      // Collaboration is visible and optional. The challenge remains solvable by every keeper.
      const link = group(scene, -4.55, 0, 3.05);
      battery(link, 0, 0, save.backup).scale.setScalar(0.58);
      const seedLamp = bulb(link, 1.05, 0, save.backup, palette.teal);
      seedLamp.scale.setScalar(0.7);
      line(
        link,
        new T.Vector3(0.25, 0.11, 0),
        new T.Vector3(1.05, 0.11, 0),
        0.046,
        save.backup ? palette.teal : palette.track,
      );
      if (free) {
        add(
          f,
          'backup-cell',
          save.backup ? 'Disconnect seed starter battery' : 'Connect seed starter battery',
          () => {
            const backup = !save.backup;
            feedback = backup
              ? 'The Power Planet battery is keeping a separate seed starter lamp lit. Switch the workshop off and visit the greenhouse.'
              : 'You disconnected the backup battery. The greenhouse lamp now relies on workshop power.';
            persist({ ...save, backup });
          },
          link,
          true,
          true,
          save.backup,
        );
        if (!feedback) f.message += ' Try the Power Planet backup battery for the greenhouse seed starter.';
      } else f.message += ' The village sent a backup power experiment from Power Planet.';
    }
    back(f);
    return f;
  }
  let manual = false;
  function explore() {
    const scene = moonGround(true);
    for (const site of sites) {
      if (site === 'base') continue;
      const [ax, az] = roverPoints.base,
        [bx, bz] = roverPoints[site];
      const track = box(
        scene,
        (ax + bx) / 2,
        0.039,
        (az + bz) / 2,
        0.56,
        0.05,
        Math.hypot(bx - ax, bz - az),
        palette.track,
      );
      track.rotation.y = Math.atan2(bx - ax, bz - az);
    }
    const f = frame(
      scene,
      'Pick a place to drive your rover. Collect the golden samples for the village. Power the workshop to reach the distant ice field.',
      'Rover expeditions',
      [0, 0, 13.0, 9.6],
    );
    for (const site of sites) {
      const marker = sampleSite(scene, site, save.samples.includes(site));
      const collecting = site === save.rover && site !== 'base' && !save.samples.includes(site);
      add(
        f,
        `site-${site}`,
        collecting
          ? `Collect ${siteNames[site]} sample`
          : site === save.rover
            ? `At ${siteNames[site]}`
            : `Drive to ${siteNames[site]}`,
        collecting ? collect : () => drive(site),
        marker,
        true,
        true,
        site === save.rover,
      );
      if (site === 'ice' && !mayVisit(save, site)) {
        for (let i = 0; i < 3; i++) box(marker, -0.6 + i * 0.6, 0.36, 1.19, 0.09, 0.65, 0.09, palette.orange);
        box(marker, 0, 0.58, 1.19, 1.35, 0.12, 0.12, palette.gold);
      }
    }
    const [ax, az] = roverPoints[roverFrom],
      [bx, bz] = roverPoints[save.rover];
    const buggy = rover(scene, ctx.reduced ? bx : ax, ctx.reduced ? bz : az, 0.78, save.visits.energy > 0);
    f.animate = (seconds) => {
      const t = Math.min(1, seconds / 1.6);
      buggy.position.set(T.MathUtils.lerp(ax, bx, t), 0, T.MathUtils.lerp(az, bz, t));
      buggy.rotation.y = Math.atan2(bx - ax, bz - az);
    };
    if (manual) {
      f.focus = undefined;
      f.vehicle = buggy;
      f.keeperAt = [bx, bz + 0.65];
      f.animate = undefined;
      f.canMove = (x, z) =>
        mayVisit(save, 'ice') || Math.hypot(x - roverPoints.ice[0], z - roverPoints.ice[1]) > 1.6;
      f.invitation =
        save.rover !== 'base' && !save.samples.includes(save.rover)
          ? 'site-' + save.rover
          : 'site-' +
            (sites.find((s) => s !== 'base' && !save.samples.includes(s) && mayVisit(save, s)) ?? 'base');
      f.message =
        feedback ||
        'Drive with the stick or arrows. Tap a marker to park and collect a sample. The orange gate needs workshop power.';
      for (const a of f.actions) {
        const site = sites.find((s) => a.id === 'site-' + s);
        if (!site) continue;
        a.instant = !mayVisit(save, site);
      }
    }
    tool(f, 'wheel', manual ? 'Route map' : 'Take the wheel', () => {
      manual = !manual;
      roverFrom = save.rover;
      feedback = '';
      ctx.redraw();
    });
    if (save.rover !== 'base' && !save.samples.includes(save.rover))
      tool(f, 'collect-sample', 'Collect sample', collect);
    back(f);
    return f;
  }
  return () => {
    switch (mode) {
      case 'earth':
        return launchpad();
      case 'outbound':
        return flight(true);
      case 'inbound':
        return flight(false);
      case 'moon':
        return overview();
      case 'orbit':
        return orbitBoard(save.orbit);
      case 'orbit-free':
        return orbitBoard(null);
      case 'garden':
      case 'garden-free':
        return planting();
      case 'energy':
      case 'energy-free':
        return energyBoard();
      case 'rover':
        return explore();
    }
  };
};
