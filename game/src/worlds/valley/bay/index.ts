import {glasshouse} from './glasshouse';
import * as T from 'three';
import type { Skill } from '@core/session/practicalSkills';
import type { Action, Outcome, PlaceFrame, PlaceGame } from '../contract';
import {
  addSpan,
  addWeight,
  beginBay,
  boatFeedback,
  bridgeFeedback,
  bridgeLength,
  craneFeedback,
  craneWeight,
  collectCargo,
  finishBoat,
  finishBridge,
  finishCrane,
  paints,
  nextStop,
  removeSpan,
  removeWeight,
  restoreBay,
  toggleFloat,
  waitingCargo,
  type BaySave,
  type Job,
  type LoadSite,
  type Paint,
  type SailSite,
} from './save';
import { boatSite, bridgeSite, craneSite, bellSite } from './jobs';
import { boatX, bridgeX, craneX, group, harbour, quayCrate } from './scenery';
import { cargoNames, yardRound, type DeliveryRun } from './round';

const skills: Record<Job, Skill> = { bridge: 'length', crane: 'balance', boat: 'groups' };
const titles: Record<Job, string> = { bridge: 'Bridge works', crane: 'Harbour crane', boat: 'Boat slip' };
const focus: Record<Job, [number, number, number, number]> = {
  bridge: [bridgeX, -0.87, 8.4, 6.5],
  crane: [craneX, -1.15, 7.2, 7.0],
  boat: [boatX + 0.35, -1.0, 7.6, 6.7],
};
const unitWord = (n: number) => (n === 1 ? 'unit' : 'units');
const rowWord = (n: number) => (n === 1 ? 'row' : 'rows');
const workSpots: Record<Job, [number, number]> = {
  bridge: [-9.05, 1.95],
  crane: [-2.55, 1.65],
  boat: [4.25, 1.95],
};
const yardNeeds: Record<Job, string> = {
  bridge: 'Take timber across the bridge for a bench.',
  crane: 'Move stone to the builders’ pallet for paving.',
  boat: 'Sail canvas to the market landing for shade.',
};
const improvements: Record<Job, string> = {
  bridge: 'The work crew has timber for their bench.',
  crane: 'The little shelter has more stone paving.',
  boat: 'The canvas makes shade for the builders.',
};

export const createBay: PlaceGame = (ctx) => {
  let save = restoreBay(ctx.saved);
  const works=glasshouse(ctx,save.works,(works,outcome)=>update({...save,works},'',outcome));
  let active: Job | undefined;
  let selection = {
    bridge: save.bridges.length - 1,
    crane: save.loads.length - 1,
    boat: save.boats.length - 1,
  };
  let motion: Job | 'bell' | undefined;
  let round: DeliveryRun | undefined;
  let feedback = '';

  function guided(next: BaySave, job: Job): BaySave {
    const draft = next[job];
    return draft && !draft.guided ? { ...next, [job]: { ...draft, guided: true } } : next;
  }
  function update(next: BaySave, note = '', outcome?: Outcome, animate?: Job | 'bell') {
    round = undefined;
    // Persist exposure on this draft. A new problem can earn independent credit.
    save = active && (outcome?.result === 'miss' || outcome?.result === 'hint' ||
      (!note && ctx.challenge(skills[active]).help)) ? guided(next, active) : next;
    feedback = note;
    motion = animate;
    ctx.change(save, outcome);
  }
  function open(job: Job) {
    round = undefined;
    active = job;
    motion = undefined;
    feedback = '';
    const built = job === 'bridge' ? save.bridges : job === 'crane' ? save.loads : save.boats;
    selection[job] = built.length - 1;
    if (!save[job] && !built.length) start(job);
    else if (save[job] && !save[job]?.guided && ctx.challenge(skills[job]).help) update(guided(save, job));
    else ctx.redraw();
  }
  function start(job: Job) {
    const next = beginBay(save, job, ctx.challenge(skills[job]).level);
    update(next);
  }
  function returnToYard() {
    active = undefined;
    motion = undefined;
    feedback = '';
    ctx.redraw();
  }
  function pickPrevious(job: Job) {
    const count =
      job === 'bridge' ? save.bridges.length : job === 'crane' ? save.loads.length : save.boats.length;
    selection[job] = (selection[job] - 1 + count) % count;
    feedback = '';
    motion = undefined;
    ctx.redraw();
  }
  function check(job: Job) {
    const next =
      job === 'bridge' ? finishBridge(save) : job === 'crane' ? finishCrane(save) : finishBoat(save);
    const note =
      job === 'bridge'
        ? bridgeFeedback(save.bridge!)
        : job === 'crane'
          ? craneFeedback(save.crane!)
          : boatFeedback(save.boat!);
    if (next === save) {
      update(next, note, { skill: skills[job], result: 'miss' });
      return;
    }
    selection[job] =
      (job === 'bridge' ? next.bridges.length : job === 'crane' ? next.loads.length : next.boats.length) - 1;
    update(next, note + ' Building supplies are ready for the village.', {
      skill: skills[job],
      result: save[job]?.guided ? 'supported' : 'success',
      jobs: 1,
      gifts: 1,
    });
  }
  function clue(job: Job) {
    const note =
      job === 'bridge'
        ? `Count the ${save.bridge!.target} pairs of floating markers. Each nail on a plank covers one marker. ${bridgeFeedback(save.bridge!)}`
        : job === 'crane'
          ? `Each gold dot on a weight stands for one stone. Count one stone for every dot. ${craneFeedback(save.crane!)}`
          : `Make ${save.boat!.rows} matching ${rowWord(save.boat!.rows)}, with ${save.boat!.columns} squares in each. ${boatFeedback(save.boat!)}`;
    update(save, note, { skill: skills[job], result: 'hint' });
  }

  function bridgeCart() {
    const i = selection.bridge,
      built = save.bridges[i];
    if (!built) return;
    const bridges = save.bridges.map((bridge, index) =>
      index === i ? { ...bridge, trips: bridge.trips + 1 } : bridge,
    );
    update(
      { ...save, bridges },
      built.trips % 2
        ? 'The little cart travels safely across. Tap it to go the other way.'
        : 'The little cart carries its supplies safely across. Timber is waiting for Milo’s delivery cart.',
      undefined,
      'bridge',
    );
  }
  function paintBridge(colour: Paint) {
    const bridges = save.bridges.map((bridge, i) =>
      i === selection.bridge ? { ...bridge, colour } : bridge,
    );
    update({ ...save, bridges }, `Your ${colour} bridge is ready for another crossing.`);
  }
  function craneMove(site: LoadSite) {
    const built = save.loads[selection.crane];
    if (!built) return;
    if (built.site === site) {
      feedback = 'The stones are already on that pallet. Choose the other pallet to swing the crane across.';
      ctx.redraw();
      return;
    }
    const loads = save.loads.map((load, i) =>
      i === selection.crane ? { ...load, site, moves: load.moves + 1 } : load,
    );
    update(
      { ...save, loads },
      site === 'village'
        ? 'The stone tray has reached the village delivery pallet.'
        : 'The stone tray has reached the builders’ pallet. Milo can collect the stone.',
      undefined,
      'crane',
    );
  }
  function sail(site: SailSite) {
    const built = save.boats[selection.boat];
    if (!built) return;
    if (built.site === site) {
      feedback = 'Your boat is moored here. Tap the other landing to sail across the harbour.';
      ctx.redraw();
      return;
    }
    const boats = save.boats.map((boat, i) =>
      i === selection.boat ? { ...boat, site, trips: boat.trips + 1 } : boat,
    );
    update(
      { ...save, boats },
      site === 'market'
        ? 'Your raft floats beside the market landing. Canvas is waiting for Milo’s delivery cart!'
        : 'Your raft reaches the red buoy. Its joined deck stays level.',
      undefined,
      'boat',
    );
  }
  function paintBoat(colour: Paint) {
    const boats = save.boats.map((boat, i) => (i === selection.boat ? { ...boat, colour } : boat));
    update({ ...save, boats }, `You painted the floats ${colour}. Take the raft out for a sail.`);
  }

  function runRound() {
    if (save.carrying) {
      const job = save.carrying;
      update(
        { ...collectCargo(save, job), carrying: undefined },
        'You brought the ' + cargoNames[job] + ' to Milo. ' + improvements[job],
      );
      return;
    }
    const job = nextStop(save);
    const cargo = waitingCargo(save, job) > 0;
    const next = collectCargo(save, job);
    save = next;
    round = { job, cargo };
    motion = undefined;
    feedback = cargo
      ? `Milo collects the ${cargoNames[job]} and brings it to the shelter. ${
          next.deliveries[job] <= 3
            ? improvements[job]
            : `${next.deliveries[job] - 3} spare ${cargoNames[job]} ${next.deliveries[job] === 4 ? 'delivery is' : 'deliveries are'} stored for another day.`
        }`
      : `Milo checks the ${titles[job].toLowerCase()}. ${yardNeeds[job]} You can help or keep exploring.`;
    ctx.change(save);
  }

  function frame(): PlaceFrame {
    const bench=works.render();
    if(bench)return bench;
    const scene = new T.Group();
    scene.name = 'Builder’s Yard and harbour';
    const actions: Action[] = [];
    const tools: Action[] = [];
    const bridge = save.bridges[selection.bridge];
    const crane = save.loads[selection.crane];
    const boat = save.boats[selection.boat];
    const target = save.bridge?.target ?? (bridge ? bridgeLength(bridge) : 4);
    const spanSizes = target <= 5 ? [1, 2, 3] : [1, 2, 3, 4];
    const weightSizes = (save.crane?.load ?? crane?.load ?? 3) <= 4 ? [1, 2, 3] : [1, 2, 3, 4];
    const landscape = harbour(scene, target, ctx.reduced);
    const crossing = bridgeSite(
      scene,
      save.bridge,
      bridge,
      active === 'bridge',
      spanSizes,
      motion === 'bridge',
      ctx.reduced,
    );
    const hoist = craneSite(
      scene,
      save.crane,
      crane,
      active === 'crane',
      weightSizes,
      motion === 'crane',
      ctx.reduced,
    );
    const slip = boatSite(scene, save.boat, boat, active === 'boat', motion === 'boat', ctx.reduced);
    const bell = bellSite(scene, motion === 'bell', ctx.reduced);
    const delivery = yardRound(scene, save, round, ctx.reduced);
    // Finished building materials gather beside the exit. A returning player sees the yard grow.
    const supplies = group(scene, -2.28, 0, 3.75);
    const gifts = Math.min(8, save.bridges.length + save.loads.length + save.boats.length);
    for (let i = 0; i < gifts; i++) {
      quayCrate(supplies, ((i % 4) - 1.5) * 0.4, Math.floor(i / 4) * 0.35, 0, 0.34, '#c9a76d');
    }
    let message = '';

    if (!active) {
      actions.push(
        {
          id: 'bay-bridge',
          label: 'Bridge works',
          object: crossing.root,
          pin: true,
          run: () => open('bridge'),
        },
        { id: 'bay-crane', label: 'Harbour crane', object: hoist.root, pin: true, run: () => open('crane') },
        { id: 'bay-boat', label: 'Boat slip', object: slip.root, pin: true, run: () => open('boat') },
        {
          id: 'bay-bell',
          label: 'Ring the harbour bell',
          object: bell.root,
          run: () =>
            update(
              { ...save, bellRings: save.bellRings + 1 },
              `Ding-dong! Time for a yard round. ${yardNeeds[nextStop(save)]}`,
              undefined,
              'bell',
            ),
        },
        {
          id: 'bay-round',
          label: save.carrying ? 'Give ' + cargoNames[save.carrying] + ' to Milo' : 'Run delivery cart',
          object: delivery.stand,
          pin: true,
          instant: !save.carrying,
          run: runRound,
        },
      );
      // Finished equipment is playable directly on the main yard. The pinned workstations
      // still open for measuring, designing, painting and making another creation.
      if (bridge && !save.bridge) {
        actions.push({
          id: 'bay-cart',
          label: 'Drive the cart across',
          object: crossing.wagon,
          instant: true,
          run: bridgeCart,
        });
      }
      if (crane && !save.crane && hoist.targets) {
        for (const site of ['village', 'yard'] as const) {
          actions.push({
            id: `bay-hoist-${site}`,
            label: site === 'village' ? 'Village pallet' : 'Builders’ pallet',
            object: hoist.targets[site],
            instant: true,
            selected: crane.site === site,
            run: () => craneMove(site),
          });
        }
      }
      if (boat && !save.boat) {
        actions.push({
          id: 'bay-sail',
          label: 'Sail the raft',
          object: slip.boat,
          instant: true,
          run: () => sail(boat.site === 'buoy' ? 'market' : 'buoy'),
        });
      }
      if (!save.carrying) {
        for (const [site, object] of delivery.posts) {
          if (!waitingCargo(save, site)) continue;
          actions.push({
            id: 'carry-' + site,
            object,
            pin: true,
            label: 'Carry ' + cargoNames[site],
            run: () => {
              update({ ...save, carrying: site }, 'Take the ' + cargoNames[site] + ' to Milo’s green cart.');
            },
          });
        }
      }
      for(const action of actions)if(action.id!=='bay-round')action.pin=false;
      works.quay(scene,actions,tools);
      const complete = save.bridges.length + save.loads.length + save.boats.length;
      const requested = nextStop(save);
      message = waitingCargo(save, requested)
        ? `${cargoNames[requested][0]!.toUpperCase() + cargoNames[requested].slice(1)} is waiting at the ${titles[requested].toLowerCase()}. Carry it to Milo or tap his green cart to collect it.`
        : complete || save.rounds
          ? `The builders are pottering about. ${yardNeeds[requested]} Drive your creations or explore the yard.`
          : 'Can we get Milo’s plants under cover? Tap the seedling cart, stone crates or glasshouse. You can also explore the harbour.';
      return {
        scene,
        actions,
        tools,
        carried: delivery.carried,
        invitation: save.carrying
          ? 'bay-round'
          : waitingCargo(save, requested)
            ? 'carry-' + requested
            : works.first,
        message:
          feedback ||
          (save.carrying
            ? 'You have ' + cargoNames[save.carrying] + '. Walk to Milo’s green cart.'
            : message),
        animate,
        keeperAt: complete || feedback ? undefined : [-3.9, 3.7],
      };
    }

    const job = active;
    const help = ctx.challenge(skills[job]).help;
    const back: Action = { id: 'bay-back', label: 'Back to yard', run: returnToYard };
    const hint: Action = { id: `bay-${job}-help`, label: 'Show a clue', run: () => clue(job) };

    if (job === 'bridge') {
      const draft = save.bridge;
      if (draft) {
        const length = bridgeLength(draft);
        message = `Cross the ${draft.target}-unit gap. ${length} of ${draft.target} units laid. Tap a timber from the workbench; tap a laid timber to lift it out.`;
        if (help) message += ' Each pair of floating marks needs one nail on the bridge.';
        crossing.stocks.forEach((object, i) => {
          const units = spanSizes[i]!;
          actions.push({
            id: `bay-span-${units}`,
            label: `Lay ${units}-unit timber`,
            object,
            instant: true,
            disabled: length >= draft.target + 3 || draft.pieces.length >= 12,
            run: () => update({ ...save, bridge: addSpan(draft, units) }),
          });
        });
        crossing.spans.forEach((object, i) =>
          actions.push({
            id: `bay-lift-span-${i}`,
            label: `Lift timber ${i + 1} (${draft.pieces[i]} ${unitWord(draft.pieces[i]!)})`,
            object,
            instant: true,
            run: () => update({ ...save, bridge: removeSpan(draft, i) }),
          }),
        );
        actions.push({
          id: 'bay-cross-test',
          label: 'Try the crossing',
          object: crossing.wagon,
          pin: true,
          instant: true,
          run: () => check('bridge'),
        });
        tools.push(
          {
            id: 'bay-bridge-undo',
            label: 'Lift last timber',
            disabled: !draft.pieces.length,
            run: () => update({ ...save, bridge: removeSpan(draft, draft.pieces.length - 1) }),
          },
          hint,
          back,
        );
      } else if (bridge) {
        message = `The ${bridgeLength(bridge)}-unit bridge is open. Drive the cart to bring timber for Milo, paint the bridge, or choose spare timber for another build.`;
        actions.push({
          id: 'bay-cart',
          label: 'Drive the cart across',
          object: crossing.wagon,
          pin: true,
          instant: true,
          run: bridgeCart,
        });
        if (crossing.newStock)
          actions.push({
            id: 'bay-new-bridge',
            label: 'Build another bridge',
            object: crossing.newStock,
            pinBelow: true,
            pin: true,
            instant: true,
            run: () => start('bridge'),
          });
        crossing.palette.forEach((object, i) => {
          const colour = paints[i]!;
          actions.push({
            id: `bay-bridge-paint-${colour}`,
            label: `Paint bridge ${colour}`,
            object,
            instant: true,
            selected: bridge.colour === colour,
            run: () => paintBridge(colour),
          });
        });
        if (save.bridges.length > 1)
          tools.push({
            id: 'bay-other-bridge',
            label: `Choose earlier bridge (${selection.bridge + 1}/${save.bridges.length})`,
            run: () => pickPrevious('bridge'),
          });
        tools.push(back);
      }
    } else if (job === 'crane') {
      const draft = save.crane;
      if (draft) {
        const total = craneWeight(draft);
        message = `Balance ${draft.load} stones with ${draft.load} units of weight. The other pan has ${total}. Tap the gold-dotted weights to add; tap a weight in the pan to remove it.`;
        if (help) message += ' Each gold dot counts as one stone.';
        hoist.stocks.forEach((object, i) => {
          const units = weightSizes[i]!;
          actions.push({
            id: `bay-weight-${units}`,
            label: `Add ${units}-unit weight`,
            object,
            instant: true,
            disabled: total >= draft.load + 4 || draft.weights.length >= 16,
            run: () => update({ ...save, crane: addWeight(draft, units) }),
          });
        });
        hoist.weights.forEach((object, i) =>
          actions.push({
            id: `bay-remove-weight-${i}`,
            label: `Remove weight ${i + 1} (${draft.weights[i]} ${unitWord(draft.weights[i]!)})`,
            object,
            instant: true,
            run: () => update({ ...save, crane: removeWeight(draft, i) }),
          }),
        );
        actions.push({
          id: 'bay-crane-test',
          label: 'Try the lift',
          object: hoist.controls,
          pin: true,
          instant: true,
          run: () => check('crane'),
        });
        tools.push(
          {
            id: 'bay-crane-undo',
            label: 'Remove last weight',
            disabled: !draft.weights.length,
            run: () => update({ ...save, crane: removeWeight(draft, draft.weights.length - 1) }),
          },
          hint,
          back,
        );
      } else if (crane && hoist.targets) {
        message = `The crane is ready to move its ${crane.load} stones. Swing the load to the builders’ pallet for Milo, or to the village. Take new stones for another lift.`;
        const targets = hoist.targets;
        for (const site of ['village', 'yard'] as const)
          actions.push({
            id: `bay-hoist-${site}`,
            label: site === 'village' ? 'Village pallet' : 'Builders’ pallet',
            object: targets[site],
            pin: true,
            instant: true,
            selected: crane.site === site,
            run: () => craneMove(site),
          });
        if (hoist.newStock)
          actions.push({
            id: 'bay-new-crane',
            label: 'Lift a different load',
            object: hoist.newStock,
            pin: true,
            instant: true,
            run: () => start('crane'),
          });
        if (save.loads.length > 1)
          tools.push({
            id: 'bay-other-crane',
            label: `Choose earlier load (${selection.crane + 1}/${save.loads.length})`,
            run: () => pickPrevious('crane'),
          });
        tools.push(back);
      }
    } else {
      const draft = save.boat;
      if (draft) {
        const total = draft.rows * draft.columns;
        message = `Make a floating deck for ${total} crates: ${draft.rows} ${rowWord(draft.rows)} of ${draft.columns}. ${draft.tiles.length} spaces placed. Tap the water squares to add or remove floats.`;
        if (help) message += ' Join the squares in matching rows, without gaps.';
        slip.cells.forEach((object, i) => {
          const selected = draft.tiles.includes(i);
          actions.push({
            id: `bay-cell-${i}`,
            label: `${selected ? 'Lift' : 'Lay'} float, row ${Math.floor(i / 4) + 1}, space ${(i % 4) + 1}`,
            object,
            instant: true,
            selected,
            run: () => update({ ...save, boat: toggleFloat(draft, i) }),
          });
        });
        actions.push({
          id: 'bay-launch',
          label: 'Try to launch',
          object: slip.launchLever,
          pin: true,
          instant: true,
          run: () => check('boat'),
        });
        tools.push(
          {
            id: 'bay-boat-clear',
            label: 'Lift all floats',
            disabled: !draft.tiles.length,
            run: () => update({ ...save, boat: { ...draft, tiles: [] } }),
          },
          hint,
          back,
        );
      } else if (boat) {
        message = `Your raft carries ${boat.tiles.length} canvas crates. Sail to the market landing for Milo or out to the red buoy. Paint your raft or build another.`;
        actions.push(
          {
            id: 'bay-sail-buoy',
            label: 'Red buoy',
            object: slip.buoyMark,
            pin: true,
            instant: true,
            selected: boat.site === 'buoy',
            run: () => sail('buoy'),
          },
          {
            id: 'bay-sail-market',
            label: 'Market landing',
            object: slip.market,
            pin: true,
            instant: true,
            selected: boat.site === 'market',
            run: () => sail('market'),
          },
          {
            id: 'bay-new-boat',
            label: 'Build another raft',
            object: slip.newStock,
            pin: true,
            instant: true,
            run: () => start('boat'),
          },
        );
        if (slip.boat)
          actions.push({
            id: 'bay-sail',
            label: 'Sail the raft',
            object: slip.boat,
            instant: true,
            run: () => sail(boat.site === 'buoy' ? 'market' : 'buoy'),
          });
        slip.palette.forEach((object, i) => {
          const colour = paints[i]!;
          actions.push({
            id: `bay-boat-paint-${colour}`,
            label: `Paint floats ${colour}`,
            object,
            instant: true,
            selected: boat.colour === colour,
            run: () => paintBoat(colour),
          });
        });
        if (save.boats.length > 1)
          tools.push({
            id: 'bay-other-boat',
            label: `Choose earlier raft (${selection.boat + 1}/${save.boats.length})`,
            run: () => pickPrevious('boat'),
          });
        tools.push(back);
      }
    }

    function animate(seconds: number) {
      landscape(seconds);
      crossing.animate(seconds);
      hoist.animate(seconds);
      slip.animate(seconds);
      bell.animate(seconds);
      delivery.animate(seconds);
    }
    return {
      scene,
      actions,
      tools,
      focus: focus[job],
      keeperAt: workSpots[job],
      job: titles[job],
      message: feedback || message,
      animate,
    };
  }
  return frame;
};
