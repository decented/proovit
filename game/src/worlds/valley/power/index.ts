import { parkProjects, type Projects } from './parkProjects';
import { apiary, meadow, planting, type Departure } from './meadow';
import { circuit, parkLights } from './circuit';
import type { Action, Outcome, PlaceGame } from '../contract';
import {
  buildings,
  capacity,
  check,
  flow,
  gridState,
  next,
  offer,
  run,
  watts,
  weather,
  type Grid,
  type Source,
} from './grid';
import { plant } from './plant';
import { customers, needs, openVisit, updateVisit, visits, type Visits } from './visits';

interface Save extends Projects {
  meadow: ReturnType<typeof meadow>;
  wiring?: unknown;
  town: Grid;
  park: Grid;
  free: boolean;
  complete: boolean;
  visits: Visits;
}
export const createPower: PlaceGame = (ctx) => {
  const saved = (ctx.saved ?? {}) as Partial<Save>;
  const state: Save = {
    works:saved.works,shared:saved.shared,
    meadow: meadow(saved.meadow),
    wiring: saved.wiring,
    town: { ...gridState(saved.town), free: false, need: undefined },
    park: { ...gridState(saved.park), free: true, need: undefined },
    free: saved.free === true,
    complete: saved.complete === true,
    visits: visits(saved.visits),
  };
  let showDelivery = false;
  let tending = false;
  let meadowView: number | null = null;
  // Stage time restarts on every redraw. Keep the live pose out of saved progress.
  let pose: Departure | null = null;
  let flight: Departure | null = null;
  let elapsed = 0;
  let beeTarget = '';
  let message = '',
    choosingLoads = false,
    editingBank = false,
    wiring = false;
  const projects=parkProjects(ctx,state,save);
  const activeVisit = () => (state.visits.active ? state.visits.jobs[state.visits.active] : undefined);
  const current = () => activeVisit()?.grid ?? (state.free ? state.park : state.town);
  function save(feedback = '', outcome?: Outcome) {
    message = feedback;
    ctx.change({ ...state }, outcome);
  }
  function commit(g: Grid, feedback = '', outcome?: Outcome) {
    const skill = offer(g).delta ? 'storage' : 'energy';
    const correcting = outcome?.skill === skill && (outcome.result === 'hint' || outcome.result === 'miss');
    const opening = !wiring && !tending && !feedback && ctx.challenge(skill).help;
    if (!g.free && (correcting || (opening && !(activeVisit()?.complete ?? state.complete))))
      g = { ...g, guided: true };
    if (state.visits.active) state.visits = updateVisit(state.visits, g);
    else if (state.free) state.park = g;
    else state.town = g;
    save(feedback, outcome);
  }
  return () => {
    const work=projects.work();
    if(work)return work;
    const g = current(),
      w = weather[g.weather]!,
      o = offer(g),
      f = flow(g);
    if (wiring)
      return circuit(
        state.wiring,
        ctx,
        (data, outcome) => {
          state.wiring = data;
          commit(g, '', outcome);
        },
        () => {
          wiring = false;
          message = parkLights(state.wiring).length
            ? 'Your new lights are on the wheel. Power it to see them turn.'
            : '';
          ctx.redraw();
        },
      );
    const visit = activeVisit();
    const done = visit ? visit.complete : !state.free && state.complete;
    const skill = o.delta ? 'storage' : 'energy';
    const {
      scene,
      animate: runPark,
      solar,
      wind,
      fusion,
      bank,
      cells,
      loads,
    } = plant(g, parkLights(state.wiring), state.town.deliveries);
    const waiting = customers(scene, state.visits, state.town.deliveries > 0 && !visit);
    const ready = state.park.flowers > 0 || state.town.flowers > 0;
    const m = state.meadow;
    const nearBeds = tending || m.beds.some(b => b.length);
    const target = nearBeds ? 'bed-' + m.side + '-' + m.beds[m.side]!.length : 'approach';
    if (target !== beeTarget) {
      flight = nearBeds && beeTarget.startsWith('bed-') ? pose : null;
      elapsed = 0;
      beeTarget = target;
    }
    const site = apiary(scene, m, ready, tending, ctx.reduced ? null : flight);
    const offset = elapsed;
    site.move(offset);
    pose = { position: site.bee.position, yaw: site.bee.rotation.y };
    const currentPose = pose;
    function animate(t: number) {
      runPark(t);
      elapsed = offset + t;
      site.move(elapsed);
      currentPose.yaw = site.bee.rotation.y;
      waiting.animate(t);
    }
    if (tending) {
      const { actions, tools, prompt } = planting(
        state.meadow,
        site,
        ctx.challenge,
        (m, feedback, outcome) => {
          if (meadowView !== null && m.side !== state.meadow.side) meadowView = m.side;
          state.meadow = m;
          commit(g, feedback, outcome);
        },
      );
      if (meadowView === null) {
        tools.push({
          id: 'watch-bee',
          label: 'Watch Bumble',
          run: () => {
            meadowView = state.meadow.side;
            ctx.redraw();
          },
        });
      } else {
        const other = 1 - meadowView;
        for (const action of actions) {
          if (action.id === 'bed-' + other) action.pin = false;
        }
        tools.push(
          {
            id: 'watch-other-bed',
            label: other ? 'Watch fair bed' : 'Watch glasshouse bed',
            run: () => {
              meadowView = other;
              state.meadow = { ...state.meadow, side: other };
              save(message);
            },
          },
          {
            id: 'both-beds',
            label: 'Both beds',
            run: () => {
              meadowView = null;
              ctx.redraw();
            },
          },
        );
      }
      tools.push({
        id: 'back-grid',
        label: 'Back to power',
        run: () => {
          tending = false;
          meadowView = null;
          message = '';
          ctx.redraw();
        },
      });
      return {
        scene,
        actions,
        tools,
        animate,
        focus: meadowView === null ? [0, 5.5, 21, 10] : [(meadowView ? 7 : -7) - 0.5, 7.2, 7.6, 5.2],
        workCamera: meadowView !== null,
        keeperAt: [-2, 3],
        job: 'Bumble’s meadow',
        message: message + ' ' + prompt,
      };
    }
    const actions: Action[] = [],
      tools: Action[] = [];
    function tool(id: string, label: string, run: () => void) {
      tools.push({ id, label, run });
    }
    const battery = visit ? (g.need === 'fair' ? 'Fair' : 'Path') : g.free ? 'Park' : 'Village';
    const other = g.free ? state.town : state.park;
    const otherCharge = visit || (!g.free && !other.stored && !done)
      ? ''
      : ` ${g.free ? 'Village' : 'Park'} keeps ${other.stored}/${capacity}.`;
    const meter = `Making ${f.generated} · need ${f.demand}. ${battery} stored ${g.stored}/${capacity} (${capacity - g.stored} free).${otherCharge}`;
    const goal =
      o.label +
      '. ' +
      (o.delta > 0
        ? 'Store ' + o.delta + ' extra.'
        : o.delta < 0
          ? 'Use ' + -o.delta + ' stored.'
          : 'Keep the same charge.');
    const guide =
      g.free && g.reserve
        ? 'Keeping ' + g.reserve + ' for later.'
        : g.round === 0 && !g.free
          ? 'Tap any panel. One switch cycles 0–1–2–3–off.'
          : 'Tap a source to add one. Tap again after three to switch it off.';
    const firstClue = !visit && !g.free && g.round === 0
      ? 'How much for the greenhouse and storage together? Count in twos.'
      : '';
    const hint = () => {
      const n = o.target + o.delta;
      if (visit)
        return (
          'The ' +
          (g.need === 'path'
            ? 'battery supplies ' + -o.delta + '. '
            : 'whole fair needs ' + o.target + '. ') +
          'Aim for ' +
          n +
          ' from the generators. Each panel makes ' +
          w.sun +
          ', each turbine ' +
          w.wind +
          ', each fusion ring 2.'
        );
      return (
        'Aim for ' +
        n +
        ' from the generators. ' +
        (g.weather === 0
          ? 'Two panels make four. One unit can go into storage.'
          : g.weather === 1
            ? 'Each turbine makes one. The battery can supply the last unit.'
            : g.weather === 2
              ? 'Count in twos with the fusion rings.'
              : 'Try counting the moving turbines first. Adjust with the other sources.')
      );
    };
    const choose = (source: Source, rate: number) => {
      if (!rate && !(g.free && g[source])) {
        message =
          source === 'wind'
            ? 'The air is still. The turbines cannot turn.'
            : 'The sun has set. Try wind, fusion or stored energy.';
        ctx.redraw();
        return;
      }
      const count = rate ? (g[source] + 1) % 4 : 0;
      const change = { ...g, [source]: count };
      const p = flow(change);
      const note = p.short
        ? 'Short by ' + p.short + '.'
        : p.spill
          ? 'Surplus ' + p.spill + ' cannot fit.'
          : p.change > 0
            ? 'Will store ' + p.change + '.'
            : p.change < 0
              ? 'Will draw ' + -p.change + '.'
              : 'Balanced.';
      const bankCue =
        source !== 'solar' ? '' : count === 3 ? 'Next tap turns all off.'
        : count === 0 ? 'All panels off.' : 'Tap any panel to add one.';
      commit(change, count + ' × ' + rate + ' = ' + count * rate + '. ' + note + (bankCue ? ' ' + bankCue : ''));
    };
    if (editingBank) {
      const available = Math.max(0, g.stored - g.reserve);
      cells.forEach((object, i) =>
        actions.push({
          id: 'cell-' + (i + 1),
          label: 'Keep ' + (i + 1) + ' in reserve',
          object,
          instant: true,
          selected: i < g.reserve,
          run: () => commit({ ...g, reserve: g.reserve === i + 1 ? 0 : i + 1 }),
        }),
      );
      tool('release', 'Use all cells', () => commit({ ...g, reserve: 0 }));
      tool('bank-back', 'Back to the park', () => {
        editingBank = false;
        message = '';
        ctx.redraw();
      });
      const budget = available + f.generated;
      return {
        scene,
        actions,
        tools,
        animate,
        job: 'Night reserve',
        focus: [0, -0.36, 7.4, 4],
        message:
          'Tap the last cell to keep for later. ' +
          g.stored +
          ' charged · ' +
          Math.min(g.stored, g.reserve) +
          ' saved · ' +
          available +
          ' to use. ' +
          budget +
          ' available for ' +
          f.demand +
          ' needed.',
      };
    }
    if (!done) {
      for (const [source, name, rate, obj] of [
        ['solar', 'Solar bank', w.sun, solar],
        ['wind', 'Wind', w.wind, wind],
        ['fusion', 'Fusion', 2, fusion],
      ] as const) {
        actions.push({
          id: source,
          label: rate
            ? name + ' ' + g[source] + ' × ' + rate
            : name + (source === 'wind' ? ' · still' : ' · dark'),
          object: obj,
          pin: !choosingLoads,
          run: () => choose(source, rate),
        });
      }
      actions.push({
        id: 'bank',
        label: g.connected ? 'Battery on' : 'Battery off',
        object: bank,
        pin: true,
        instant: true,
        run: () =>
          commit(
            { ...g, connected: !g.connected },
            g.connected
              ? 'Battery isolated. Its charge is safe.'
              : 'Surplus charges the battery. A shortage draws from it.',
          ),
      });
      if (g.free) {
        buildings.forEach((name, i) =>
          actions.push({
            id: 'load-' + i,
            label: name + ' ' + watts[i] + (g.lights & (1 << i) ? ' on' : ' off'),
            object: loads[i],
            pin: choosingLoads,
            instant: true,
            run: () => commit({ ...g, lights: g.lights ^ (1 << i) }, 'Send power to change what runs.'),
          }),
        );
        tool('reserve', 'Save for later', () => {
          editingBank = true;
          ctx.redraw();
        });
        tool('weather', 'Change weather', () => {
          const nextWeather = (g.weather + 1) % weather.length;
          const conditions = weather[nextWeather]!;
          const note = g.solar && !conditions.sun ? 'No sun. Panels make 0.'
            : g.wind && !conditions.wind ? 'Still air. Turbines make 0.'
            : 'Check the new output before running.';
          commit({ ...g, weather: nextWeather }, note);
        });
        tool('use', choosingLoads ? 'Generators' : 'Choose loads', () => {
          choosingLoads = !choosingLoads;
          message = choosingLoads
            ? 'Tap the greenhouse (3), wheel (2) or lamps (1) to switch demand on or off.'
            : '';
          ctx.redraw();
        });
      }
      tool('send', g.free ? 'Run the park' : 'Send power', () => {
        const issue = check(g);
        if (issue) {
          const explain = !g.free && ctx.challenge(skill).help ? ' ' + (firstClue || hint()) : '';
          commit(
            { ...g, lit: g.free ? 0 : g.lit },
            issue + explain,
            g.free ? undefined : { skill, result: 'miss' },
          );
          return;
        }
        const changed = run(g);
        const report =
          f.change > 0
            ? 'Stored ' + f.change + '.'
            : f.change < 0
              ? 'Used ' + -f.change + ' stored.'
              : 'Charge unchanged.';
        if (visit) {
          state.visits = updateVisit(state.visits, changed, true);
          save(
            report +
              (g.need === 'fair'
                ? ' The party hung another celebration flag.'
                : ' The walkers added a solar path lantern.'),
            { jobs: 1, gifts: 1, skill, result: g.guided ? 'supported' : 'success' },
          );
          return;
        }
        if (!g.free) {
          state.complete = true;
          showDelivery = changed.deliveries <= 3;
        }
        commit(
          changed,
          report +
            (changed.stored === capacity ? ' Battery full.' : changed.stored === 0 ? ' Battery empty.' : '') +
            (f.spill ? ' ' + f.spill + ' spare diverted safely.' : '') +
            (!g.free
              ? changed.deliveries <= 3
                ? ' A village lamp lights up.'
                : ' The village lamps stay lit.'
              : ''),
          g.free ? undefined : { jobs: 1, gifts: 1, skill, result: g.guided ? 'supported' : 'success' },
        );
      });
      if (!g.free) {
        const worked = !!firstClue && message === firstClue;
        tool('hint', worked ? 'Show me' : 'A clue', () =>
          commit(g, worked || !firstClue ? hint() : firstClue, { skill, result: 'hint' }));
      }
    } else if (!visit) {
      tool('next', 'Next shift', () => {
        state.complete = false;
        const nextSkill = (g.round + 1) % 3 === 2 ? 'energy' : 'storage';
        commit(next(g, ctx.challenge(nextSkill).level));
      });
    }
    if (visit) {
      tool('visit-back', done ? 'Back to the park' : 'Leave this job for later', () => {
        state.visits = { ...state.visits, active: null };
        commit(current());
      });
      const found = g.need === 'fair' ? state.visits.served.fair : state.visits.served.path;
      const guide =
        g.need === 'path'
          ? 'Their battery was charged earlier. Make enough new energy to supply the rest.'
          : 'Count the three energy units needed for each party.';
      return {
        scene,
        actions,
        tools,
        animate,
        invitation: done ? undefined : w.sun ? 'solar' : w.wind ? 'wind' : 'fusion',
        job: g.need === 'fair' ? 'Fairground party' : 'Evening walkers',
        message:
          (done ? 'Customer helped.' : goal) +
          ' ' +
          meter +
          ' ' +
          (message ||
            (done
              ? found + ' visits completed. Your improvements stay in the park.'
              : g.guided && ctx.challenge(skill).help
                ? hint()
                : guide)),
      };
    }
    const openCables = () => {
      wiring = true;
      ctx.redraw();
    };
    if (g.free && choosingLoads) tool('cables', 'Wire the fair', openCables);
    if (!g.free)
      actions.push({ id: 'cables', label: 'Wire the fair', object: loads[1], pin: true, run: openCables });
    tool('mode', g.free ? 'Village orders' : 'Free play', () => {
      state.free = !g.free;
      choosingLoads = false;
      commit(current(), state.free ? 'Park weather is separate. Tap buildings to change demand.' : '');
    });
    function visitBee() {
      if (ready) {
        tending = true;
        message = '';
        if (!state.meadow.free && !state.meadow.guided && ctx.challenge('sharing').help) {
          state.meadow = { ...state.meadow, guided: true };
          commit(g);
          return;
        }
      } else message = 'Bumble needs flowers. Power the greenhouse to grow the first blooms.';
      ctx.redraw();
    }
    if (ready || !g.free) {
      actions.push({ id: 'bee', object: site.bee, instant: true, label: 'Visit Bumble', run: visitBee });
      actions.push({
        id: 'hive',
        object: site.hive,
        pin: done && !choosingLoads,
        pinBelow: true,
        label: state.meadow.free ? 'Tend flowers' : 'Help Bumble',
        run: visitBee,
      });
      site.beds.forEach((object, i) =>
        actions.push({
          id: 'meadow-' + i,
          object,
          label: i ? 'Fair flowers' : 'Glasshouse flowers',
          run: visitBee,
        }),
      );
      if (!g.free)
        actions.push({
          id: 'warm',
          object: loads[0],
          instant: true,
          label: 'Visit the greenhouse',
          run: visitBee,
        });
    }
    if (state.town.deliveries > 0) {
      for (const need of needs) {
        const job = state.visits.jobs[need];
        actions.push({
          id: 'visit-' + need,
          label:
            (job && !job.complete ? 'Resume ' : 'Help ') + (need === 'fair' ? 'fair party' : 'path walkers'),
          object: waiting[need],
          pin: done && !choosingLoads,
          run: () => {
            choosingLoads = false;
            state.visits = openVisit(
              state.visits,
              need,
              ctx.challenge(need === 'fair' ? 'energy' : 'storage').level,
            );
            commit(current());
          },
        });
      }
    }
    const wave=projects.decorate(scene,actions,tools);
    const intro = g.free ? '' : done ? 'Power delivered. ' : goal + ' ';
    const walkTo: [number, number] | undefined = showDelivery ? [-3.9, 2.45] : undefined;
    showDelivery = false;
    return {
      scene,
      actions,
      tools,
      walkTo,
      animate(t){animate(t);wave(t)},
      invitation: done
        ? state.meadow.free
          ? state.visits.served.fair <= state.visits.served.path
            ? 'visit-fair'
            : 'visit-path'
          : 'hive'
        : choosingLoads
          ? 'load-0'
          : w.sun
            ? 'solar'
            : w.wind
              ? 'wind'
              : 'fusion',
      job: (g.free ? 'Park · ' : 'Village · ') + w.name,
      message: tools.some(a => a.id === 'swap')
        ? `Jobs ${(state.works?.page ?? 0) + 1} of 4. Choose a job or see the next three.`
        : intro +
        (!message && !g.free && g.round === 0 && !done && !g.stored && !state.park.stored
          ? `Making ${f.generated} · need ${f.demand}.`
          : meter) +
        ' ' +
        (message ||
          (done
            ? 'Next shift · ' +
              weather[(g.round + 1) % weather.length]!.name +
              '. ' +
              offer(next(g, 1)).label +
              '.'
            : !g.free && g.guided && ctx.challenge(skill).help
              ? 'Count the lights on each machine. A clue shows how to combine them.'
              : guide)),
    };
  };
};
