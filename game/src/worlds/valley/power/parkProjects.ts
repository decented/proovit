import type { Group } from 'three';
import type { Action, PlaceContext, Outcome } from '../contract';
import type { Works } from '../bay/glasshouse/workshop';
import { group, box, brass, red, teal, cream, navy, cylinder } from '../bay/scenery';
import { plaque } from '../bay/glasshouse/measure-art';
import { invitations } from '../invitations';
import { sources } from './sources';
import { night, nightBankResult } from './night';
import { line, linkedPark, operate, restoreDay, type PromiseDay } from './promise';

export type Projects = { works?: Works; shared?: PromiseDay };
const pages = [
  ['PO01', 'PO04', 'PO07'],
  ['PO02', 'PO05', 'PO08'],
  ['PO03', 'PO06', 'PO09'],
  ['PO10', 'PO11', 'PO12'],
];
export function parkProjects(
  ctx: PlaceContext,
  state: Projects,
  save: (note?: string, outcome?: Outcome) => void,
) {
  let linked = false,
    note = '';
  state.shared = restoreDay(state.shared);
  // Animation belongs to a purchase, never to the persisted trip count.
  let shownRides = state.shared.rides;
  const jobs = invitations(
    ctx,
    { ...sources, ...night },
    state.works,
    (works, outcome) => {
      state.works = works;
      save('', outcome);
    },
    pages,
    'Back to park',
  );
  function work() {
    if (linked) {
      const d = state.shared!;
      const f = linkedPark(
        d,
        (event) => {
          const [next, caption] = operate(state.shared!, event);
          state.shared = next;
          note = caption;
          save();
        },
        () => {
          linked = false;
          ctx.redraw();
        },
        note,
        Math.max(0, d.rides - shownRides),
      );
      shownRides = d.rides;
      const id = d.phase === 'sun' ? 'PO07' : 'PO08';
      const accepted = jobs.state.finished[id];
      if (accepted && accepted.round === 0 && accepted.level === 1) {
        const result = nightBankResult(id, accepted.plan, accepted.round, accepted.level);
        if (
          result &&
          result.start === d.stored &&
          (id === 'PO07' ? d.phase === 'sun' && d.day % 2 === 0 : d.phase === 'dusk' && !d.rides)
        ) {
          f.tools!.unshift({
            id: 'apply-promise',
            label: id === 'PO07' ? 'Use my fountain plan' : 'Run my rides and walk',
            run: () => {
              if (state.shared !== d) return;
              if (id === 'PO07') {
                [state.shared, note] = operate(d, 'fountain');
              } else {
                const [one] = operate(d, 'ride'),
                  [two] = operate(one, 'ride');
                [state.shared, note] = operate(two, 'walk');
              }
              save();
            },
          });
        }
      }
      return f;
    }
    return jobs.render();
  }
  function decorate(scene: Group, actions: Action[], tools: Action[]) {
    const flags = jobs.state.finished.PO01;
    const { rope, wave } = line(scene, flags?.plays ?? 0, !!flags);
    rope.position.set(-4.45, 0, -1.58);
    const trough = group(scene, -6.79, 0, 0.57);
    trough.scale.setScalar(1.35);
    box(trough, teal, 0, 0.36, 0, 1.94, 0.72, 0.83);
    box(trough, jobs.state.finished.PO04 ? '#7bddf2' : navy, 0, 0.74, 0, 1.76, 0.04, 0.68);
    cylinder(trough, brass, -0.86, 1, 0, 0.086, 0.96);
    box(trough, brass, -0.56, 1.41, 0, 0.72, 0.12, 0.12);
    const handle = group(trough, -.86, 1.45, 0);
    box(handle, red, -.28, .08, 0, .76, .09, .1);
    cylinder(handle, brass, 0, .06, 0, .11, .14);
    // The greenhouse roof hides the near wall from the village lamp.
    // Lift the sign on posts towards the path so a tap hits the pump.
    for (const x of [-.13, 1.05]) box(trough, brass, x, .88, .46, .08, .87, .08);
    const sign = group(trough, .46, 1.25, .49);
    sign.rotation.x = 1.02;
    plaque(sign, 'Pump', 0, 0, 0, 1.58, 260, .58);
    const kiosk = group(scene, -2.45, 0, 2.48);
    box(kiosk, navy, 0, 0.62, 0, 1.35, 1.24, 0.61);
    const d = state.shared!;
    for (let i = 0; i < 6; i++)
      box(
        kiosk,
        i < d.stored ? brass : teal,
        ((i % 3) - 1) * 0.38,
        0.39 + Math.floor(i / 3) * 0.39,
        0.33,
        0.31,
        0.28,
        0.08,
      );
    box(kiosk, cream, 0, 1.32, 0, 1.64, 0.14, 0.88);
    const ticket = group(scene, 4.66, 0, 2.52);
    cylinder(ticket, red, 0, 0.6, 0, 0.45, 1.2);
    cylinder(ticket, cream, 0, 1.29, 0, 0.62, 0.18);
    actions.push({
      id: 'linked-park',
      object: ticket,
      label: 'Run our night fair',
      run: () => {
        linked = true;
        note = '';
        ctx.redraw();
      },
    });
    // Other suggestions use the wind station. The labelled pump always
    // opens the same saved trough, even after changing the suggestion page.
    const station = group(scene, 3.55, 0, -2.42);
    box(station, teal, 0, .49, 0, 1.45, .98, .73);
    cylinder(station, brass, 0, 1.12, 0, .43, .3);
    const suggestions: Action[] = [];
    jobs.add(actions, suggestions, (id, i) => id === 'PO04' ? trough : [rope, station, kiosk][i]!);
    const swap = suggestions.find(a => a.id === 'swap');
    if (swap) {
      // Keep paging visible above the three choices, even on a narrow phone.
      // Closing restores the regular park controls and the current plan.
      const close = suggestions.find(a => a.id === 'today')!;
      tools.splice(0, tools.length, swap, close, ...suggestions.filter(a => a !== swap && a !== close));
    } else tools.push(...suggestions);
    if (!swap) tools.push({
      id: 'night-day',
      label: 'Our night fair · ' + d.stored + '/6',
      run: () => {
        linked = true;
        note = '';
        ctx.redraw();
      },
    });
    // The pump remains a real landmark even when the suggestion page changes.
    const pump = actions.find(a => a.id === 'PO04');
    if (pump) pump.pin = true;
    else actions.push(jobs.landmark('PO04', trough));
    return (t: number) => {
      wave(t);
      handle.rotation.z = .17 * Math.sin(t * 2.7) - .18;
    };
  }
  return { work, decorate };
}
