import type { Group } from 'three';
import type { Action, PlaceContext, Outcome } from '../../contract';
import { box, group, teal, brass, red, quayCrate, darkWood } from '../scenery';
import { nursery, wagon, pennant } from './measure-art';
import { measure } from './measure';
import { mass } from './mass';
import { arrays } from './arrays';
import { plans } from './plans';
import { restoreWorks, workshop, type Works } from './workshop';

export const briefs = { ...measure, ...mass, ...arrays, ...plans };
const invitations = [
  ['BU01', 'BU04', 'BU09'],
  ['BU02', 'BU05', 'BU07'],
  ['BU03', 'BU06', 'BU08'],
  ['BU10', 'BU11', 'BU12'],
];
export function glasshouse(ctx: PlaceContext, prior: unknown, write: (w: Works, o?: Outcome) => void) {
  const shop = workshop(ctx, briefs, restoreWorks(prior, briefs), write);
  let choosing = false;
  function quay(scene: Group, actions: Action[], tools: Action[]) {
    const state = shop.state;
    const ids = [...invitations[state.page]!];
    if (state.pinned && !ids.includes(state.pinned)) {
      const id=state.pinned;
      tools.push({id,label:'Pinned · '+briefs[id]!.title,run:()=>{choosing=false;shop.open(id)}});
    }
    const cart = wagon(scene, state.finished.BU01?.use === 2 ? teal : red);
    cart.position.set(-4.45, 0, 2.4);
    const stack = group(scene, 0.9, 0, 2.8);
    for (let i = 0; i < 3; i++)
      quayCrate(stack, (i - 1) * 0.44, i === 1 ? 0.4 : 0, 0, 0.62, i === 1 ? teal : darkWood);
    const house = nursery(scene, 5.3, 3.45, 2.7, 1.78);
    if (state.finished.BU09)
      for (const z of [-0.84, 0.84])
        box(house, state.finished.BU09.use === 2 ? '#e3af68' : '#82bac4', 0, 1.1, z, 2.55, 0.65, 0.06);
    if (state.finished.BU05)
      for (let i = 0; i < 6; i++) box(scene, '#c9b79d', 1.8 + i * 0.51, 0.032, 3.02, 0.48, 0.09, 0.8);
    for (const [i, id] of ids.entries()) {
      const object = [cart, stack, house][i]!;
      if (state.finished[id]) pennant(object, -0.36, 0, brass);
      const label = (state.drafts[id] ? 'Resume ' : state.finished[id] ? 'Use ' : '') + briefs[id]!.title;
      const action: Action = {
        id,
        label,
        object,
        pin: true,
        run: () => {
          choosing = false;
          shop.open(id);
        },
      };
      actions.push(action);
      if (choosing) tools.push({ ...action, object: undefined });
    }
    tools.push({
      id: 'today-yard',
      label: choosing ? 'Close jobs' : 'Today’s jobs',
      run: () => {
        choosing = !choosing;
        ctx.redraw();
      },
    });
    if (choosing) tools.push({ id: 'swap-yard', label: 'Other jobs', run: shop.next });
  }
  return {
    quay,
    render: () => shop.render(() => ctx.redraw()),
    get first() {
      return shop.state.pinned ?? invitations[shop.state.page]![0]!;
    },
  };
}
