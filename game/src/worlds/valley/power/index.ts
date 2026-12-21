import { apiary, meadow, planting } from './meadow';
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

interface Save {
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
    meadow: meadow(saved.meadow),
    wiring: saved.wiring,
    town: { ...gridState(saved.town), free: false, need: undefined },
    park: { ...gridState(saved.park), free: true, need: undefined },
    free: saved.free === true,
    complete: saved.complete === true,
    visits: visits(saved.visits),
  };
  let tending = false,
    flight: number | null = null;
  let message = '',
    choosingLoads = false,
    editingBank = false,
    wiring = false;
  const activeVisit = () => (state.visits.active ? state.visits.jobs[state.visits.active] : undefined);
  const current = () => activeVisit()?.grid ?? (state.free ? state.park : state.town);
  function save(feedback = '', outcome?: Outcome) {
    message = feedback;
    ctx.change({ ...state }, outcome);
  }
  function commit(g: Grid, feedback = '', outcome?: Outcome) {
    if (state.visits.active) state.visits = updateVisit(state.visits, g);
    else if (state.free) state.park = g;
    else state.town = g;
    save(feedback, outcome);
  }
  return () => {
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
    } = plant(g, parkLights(state.wiring));
    const waiting = customers(scene, state.visits, state.town.deliveries > 0 && !visit);
    const ready = state.park.flowers > 0 || state.town.flowers > 0;
    const site = apiary(scene, state.meadow, ready, tending, ctx.reduced ? null : flight);
    flight = null;
    function animate(t: number) {
      runPark(t);
      site.move(t);
      waiting.animate(t);
    }
    if (tending) {
      const { actions, tools, prompt } = planting(
        state.meadow,
        site,
        ctx.challenge,
        (m, feedback, outcome) => {
          if (m.side !== state.meadow.side) flight = state.meadow.side ? 7 : -7;
          state.meadow = m;
          commit(g, feedback, outcome);
        },
      );
      tools.push({
        id: 'back-grid',
        label: 'Back to power',
        run: () => {
          tending = false;
          message = '';
          ctx.redraw();
        },
      });
      return {
        scene,
        actions,
        tools,
        animate,
        focus: [0, 5.5, 21, 10],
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
    const meter =
      'Making ' +
      f.generated +
      ' · need ' +
      f.demand +
      ' · stored ' +
      g.stored +
      '/' +
      capacity +
      ' (' +
      (capacity - g.stored) +
      ' free).';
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
          ? 'Bumble needs flowers. Tap the blue panels for 2 each.'
          : 'Tap a source to add one. Tap again after three to switch it off.';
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
      commit(change, count + ' × ' + rate + ' = ' + count * rate + '. ' + note);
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
        ['solar', 'Solar', w.sun, solar],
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
        tool('weather', 'Change weather', () => commit({ ...g, weather: (g.weather + 1) % weather.length }));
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
          const explain = !g.free && ctx.challenge(skill).help ? ' ' + hint() : '';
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
            { jobs: 1, gifts: 1, skill, result: 'success' },
          );
          return;
        }
        if (!g.free) state.complete = true;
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
          g.free ? undefined : { jobs: 1, gifts: 1, skill, result: 'success' },
        );
      });
      if (!g.free) tool('hint', 'A clue', () => commit(g, hint(), { skill, result: 'hint' }));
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
        save('');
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
              : ctx.challenge(skill).help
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
      commit(current(), state.free ? 'Run your own park. Tap the buildings to change demand.' : '');
    });
    function visitBee() {
      if (ready) {
        tending = true;
        message = '';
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
            save('');
          },
        });
      }
    }
    const intro = g.free ? 'Choose what to power.' : done ? 'Power delivered.' : goal;
    return {
      scene,
      actions,
      tools,
      animate,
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
      job: w.name,
      message:
        intro +
        ' ' +
        meter +
        ' ' +
        (message ||
          (done
            ? 'Next shift · ' +
              weather[(g.round + 1) % weather.length]!.name +
              '. ' +
              offer(next(g, 1)).label +
              '.'
            : !g.free && ctx.challenge(skill).help
              ? 'Count the lights on each machine. A clue shows how to combine them.'
              : guide)),
    };
  };
};
