import type { Group } from 'three';
import type { Action, Outcome, PlaceContext } from './contract';
import { restoreWorks, workshop, type Works } from './bay/glasshouse/workshop';
import type { Brief } from './bay/glasshouse/types';

// World-specific landmarks remain live while browsing today's suggestions.
// Pinning adds a shortcut, never replaces another station.
export function invitations(
  ctx: PlaceContext,
  briefs: Record<string, Brief>,
  prior: unknown,
  write: (w: Works, o?: Outcome) => void,
  pages: string[][],
  backLabel: string,
) {
  const shop = workshop(ctx, briefs, restoreWorks(prior, briefs), write, backLabel);
  let selecting = false;
  function label(id: string) {
    return (shop.state.drafts[id] ? 'Resume ' : shop.state.finished[id] ? 'Use ' : '') + briefs[id]!.title;
  }
  function open(id: string) {
    selecting = false;
    shop.open(id);
  }
  return {
    get state() {
      return shop.state;
    },
    render: () => shop.render(ctx.redraw),
    landmark(id: string, object: Group): Action {
      return { id, label: label(id), object, run: () => open(id), pin: true };
    },
    add(actions: Action[], tools: Action[], objects: (id: string, i: number) => Group) {
      const ids = pages[shop.state.page]!;
      for (const [i, id] of ids.entries()) {
        const a = { id, label: label(id), run: () => open(id), instant: true };
        actions.push({ ...a, object: objects(id, i), instant: false, pin: selecting });
        if (selecting) tools.push(a);
      }
      const pinned = shop.state.pinned;
      if (pinned && !ids.includes(pinned))
        tools.push({ id: pinned, label: label(pinned), run: () => open(pinned) });
      tools.push({
        id: 'today',
        label: selecting ? 'Close jobs' : 'Today’s jobs',
        run: () => {
          selecting = !selecting;
          ctx.redraw();
        },
      });
      if (selecting) tools.push({ id: 'swap', label: 'Other jobs', run: shop.next });
    },
  };
}
