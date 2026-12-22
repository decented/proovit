import type { Stop } from '@core/session/railway';
import type { Brief } from './bay/glasshouse/types';
import { restoreWorks, workshop } from './bay/glasshouse/workshop';
import { projectNames, type PlaceGame } from './contract';

// The four established places already have their own navigation, saves and
// characters. Hand them back unchanged when the player leaves a station.
export function visitStation(
  place: Stop,
  briefs: Record<string, Brief>,
  back: () => void,
  station?: string,
): PlaceGame {
  return (ctx) => {
    const data = ctx.saved as { works?: unknown } | undefined;
    const works = restoreWorks(data?.works, briefs);
    const ids = Object.keys(briefs).sort();
    const first =
      station && briefs[station]
        ? station
        : (works.pinned ??
          ids.find((id) => works.drafts[id]) ??
          ids.find((id) => !works.finished[id]) ??
          ids[0]!);
    let starting = true;
    const shop = workshop(
      {
        ...ctx,
        redraw: () => {
          if (!starting) ctx.redraw();
        },
      },
      briefs,
      works,
      (works, outcome) => {
        if (!starting) ctx.change({ works }, outcome);
      },
      'Back to ' + projectNames[place],
    );
    shop.open(first);
    starting = false;
    let selecting = false;
    return () => {
      const f = shop.render(back)!;
      const tools = (f.tools ??= []);
      tools.push({
        id: 'today',
        label: selecting ? 'Close jobs' : 'Today’s jobs',
        run: () => {
          selecting = !selecting;
          ctx.redraw();
        },
      });
      if (selecting) {
        const w = shop.state;
        const choices = ids.slice(3 * w.page, 3 * w.page + 3).map((id) => ({
          id,
          label: (w.finished[id] ? 'Use ' : w.drafts[id] ? 'Resume ' : '') + briefs[id]!.title,
          run: () => {
            selecting = false;
            shop.open(id);
          },
        }));
        tools.unshift(...choices, { id: 'swap', label: 'Other jobs', run: shop.next });
      }
      return f;
    };
  };
}
