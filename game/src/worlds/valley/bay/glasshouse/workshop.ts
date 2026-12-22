import type { Action, Outcome, PlaceContext, PlaceFrame } from '../../contract';
import type { Bench, Brief, Plan } from './types';

type Build = {
  round: number;
  level: number;
  plan: Plan;
  use: number;
  plays: number;
  supplies?: Plan;
};
interface Draft extends Build {
  direct: boolean;
  modes: number;
  lastTool?: string;
  tools: string[];
  requested: boolean;
  automatic: boolean;
  tested: boolean;
  missed: boolean;
  undo: Plan[];
  revision: boolean;
}
export interface Works {
  version: 1;
  drafts: Record<string, Draft>;
  finished: Record<string, Build>;
  previous: Record<string, Build>;
  pinned?: string;
  page: number;
}
export const blankWorks = (): Works => ({
  version: 1,
  drafts: {},
  finished: {},
  previous: {},
  page: 0,
});
function safePlan(plan: Plan) {
  return (
    plan &&
    typeof plan === 'object' &&
    !Array.isArray(plan) &&
    Object.keys(plan).length <= 100 &&
    Object.values(plan).every((v) => Number.isSafeInteger(v) && Math.abs(v) <= 1440)
  );
}
function validSupplies(data: Plan) {
  return safePlan(data) && Object.values(data).every(n => n >= 0);
}
export function restoreWorks(data: unknown, briefs: Record<string, Brief>) {
  const w = blankWorks(),
    old = data as Works;
  if (old?.version !== 1) return w;
  for (const [id, brief] of Object.entries(briefs)) {
    for (const type of ['previous', 'finished', 'drafts'] as const) {
      const b = old[type]?.[id];
      if (
        !b ||
        !safePlan(b.plan) ||
        ![1, 2, 3].includes(b.level) ||
        ![b.round, b.use, b.plays].every((n) => Number.isSafeInteger(n) && n >= 0)
      )
        continue;
      const required = brief.initial(b.round, b.level);
      const keys = { ...required, ...brief.optionalFields };
      const valid = (plan: Plan) =>
        safePlan(plan) &&
        Object.keys(required).every((k) => Object.hasOwn(plan, k)) &&
        Object.keys(plan).every(
          (k) =>
            Object.hasOwn(keys, k) &&
            plan[k]! >= Math.min(keys[k]!, 0) &&
            plan[k]! <=
              (id.startsWith('BU')
                ? k === 'wide'
                  ? 7
                  : k === 'deep'
                    ? 6
                    : k === 'first' || k === 'later'
                      ? 40
                      : 32
                : 1440),
        );
      if (!valid(b.plan)) continue;
      if (type === 'drafts') {
        const d = old.drafts[id]!;
        if (
          Array.isArray(d.tools) &&
          d.tools.every((t) => typeof t === 'string') &&
          Array.isArray(d.undo) &&
          d.undo.length <= 30 &&
          d.undo.every(valid)
        )
          w.drafts[id] = d;
      } else if (brief.check(b.plan, b.round, b.level).ok) {
        // Preserve a completed job even if its optional free-play counters are damaged.
        const { supplies, ...build } = b;
        w[type][id] = supplies && validSupplies(supplies) ? b : build;
      }
    }
  }
  if (old.pinned && Object.hasOwn(briefs, old.pinned)) w.pinned = old.pinned;
  if (Number.isInteger(old.page) && old.page >= 0 && old.page < 4) w.page = old.page;
  return w;
}

export function workshop(
  ctx: PlaceContext,
  briefs: Record<string, Brief>,
  initial: Works,
  persist: (w: Works, o?: Outcome) => void,
  backLabel = 'Back to quay',
) {
  let freshBuild: Build | undefined;
  let w = initial,
    active = '',
    using = false,
    feedback = '';
  function update(patch: Partial<Works>, outcome?: Outcome) {
    w = { ...w, ...patch };
    persist(w, outcome);
  }
  function change(id: string, d: Draft, outcome?: Outcome) {
    update({ drafts: { ...w.drafts, [id]: d } }, outcome);
  }
  function begin(id: string, revise = false, sameRange = false) {
    const brief = briefs[id]!,
      last = w.finished[id];
    const challenge = ctx.challenge(brief.skill, id);
    let round = revise && last ? last.round : Math.max(last?.round ?? -1, w.previous[id]?.round ?? -1) + 1;
    const level = (revise || sameRange) && last ? last.level : challenge.level;
    if (brief.varyOnPromotion && last && level > last.level && brief.check(last.plan, round, level).ok)
      round++;
    feedback = '';
    using = false;
    change(id, {
      plan: revise && last ? { ...last.plan } : brief.initial(round, level),
      round,
      level,
      plays: 0,
      use: 0,
      direct: false,
      modes: 0,
      requested: false,
      automatic: !revise && challenge.help,
      tools: [],
      undo: [],
      tested: false,
      missed: false,
      revision: revise,
    });
  }
  // Direct mode can expose the exact same physical controls. Only credit
  // a verified quantity edit and only against its own mathematical strand.
  const quantityTools: Record<string, string> = {
    VI01: 'seeds per bed',
    VI03: 'complementary shares',
    FA04: 'target tank level',
    BU04: 'direct quantities',
    BU07: 'number',
    BU08: 'number',
    BU09: 'number',
    WI07: 'number',
    WI08: 'number',
  };
  function open(id: string) {
    active = id;
    feedback = '';
    using = !w.drafts[id] && !!w.finished[id];
    if (!using && !w.drafts[id]) begin(id);
    else ctx.redraw();
  }
  function render(back: () => void): PlaceFrame | undefined {
    if (!active) return;
    const id = active,
      brief = briefs[id]!,
      d = w.drafts[id],
      saved = w.finished[id];
    const b = using ? saved! : d!;
    function revise(patch: Partial<Draft>) {
      feedback = '';
      change(id, { ...d!, ...patch });
    }
    const bench: Bench = {
      ...b,
      complete: using,
      direct: !using && d!.direct,
      tested: !using && d!.tested,
      helped: !using && (d!.automatic || d!.requested),
      edit(patch, tool) {
        if (using) return;
        const plan = { ...b.plan, ...patch };
        if (Object.keys(patch).every((key) => b.plan[key] === patch[key])) return;
        revise({
          plan,
          undo: [...d!.undo.slice(-29), b.plan],
          tested: false,
          lastTool: tool,
          modes: d!.modes | (d!.direct ? 2 : 1),
          tools: tool ? [...new Set([...d!.tools, tool])] : d!.tools,
        });
      },
      play(use, supplies) {
        if (!using || active !== id || !saved || w.finished[id] !== saved) return;
        feedback = '';
        const build = {
          ...saved, use, plays: saved.plays + 1,
          ...(supplies && validSupplies(supplies) ? { supplies: { ...supplies } } : {}),
        };
        freshBuild = build;
        update({ finished: { ...w.finished, [id]: build } });
      },
    };
    const f = brief.frame(bench);
    // Inventory scenes construct their settled pose first. Only animate the
    // action that just happened, never a saved delivery on a return visit.
    if (using && saved?.supplies && freshBuild !== saved) f.animate = undefined;
    freshBuild = undefined;
    f.job = brief.title;
    const tool = (key: string, label: string, run: () => void, disabled = false): Action => ({
      id: 'works-' + key,
      label,
      run,
      disabled,
      instant: true,
    });
    const tools = (f.tools ??= []);
    // Keep repair and free-play controls in view on narrow screens. Pin and
    // plan management remain available through the same accessible action list.
    const secondary = f.actions;
    if (!using) {
      tools.unshift(
        tool('test', 'Try it', () => {
          const check = brief.check(b.plan, b.round, b.level);
          const outcome: Outcome = d!.revision
            ? {}
            : {
                check: {
                  completed: check.ok,
                  ...(check.decisions ? { decisions: check.decisions } : {}),
                  ...(check.reasoning !== undefined ? { reasoning: check.reasoning } : {}),
                  problem: String(b.round),
                  context: id,
                  primary: brief.skill,
                  subskill: brief.title,
                  version: 1,
                  level: b.level,
                  fields: Object.keys(b.plan).sort(),
                  disclosed: (d!.automatic || d!.requested) && brief.discloses === true,
                  method: d!.modes === 3 ? 'mixed' : d!.modes === 2 ? 'direct' : 'objects',
                  ...(d!.modes === 2 &&
                  d!.lastTool &&
                  quantityTools[id] === d!.lastTool &&
                  check.skills[brief.skill] !== undefined
                    ? {
                        numericalUse: {
                          [brief.skill]: check.skills[brief.skill],
                        },
                      }
                    : {}),
                  tools: d!.tools,
                  automatic: d!.automatic,
                  requested: d!.requested,
                  response: Object.keys(b.plan)
                    .sort()
                    .map((k) => b.plan[k]!),
                  results: check.skills,
                },
              };
          feedback = check.feedback;
          if (!check.ok) {
            change(id, { ...d!, tested: true, missed: true, automatic: true }, outcome);
            return;
          }
          const drafts = { ...w.drafts };
          delete drafts[id];
          using = true;
          const finished = {
            round: b.round,
            level: b.level,
            plan: b.plan,
            use: 0,
            plays: 0,
          };
          update(
            {
              drafts,
              finished: { ...w.finished, [id]: finished },
              previous: saved ? { ...w.previous, [id]: saved } : w.previous,
            },
            d!.revision ? undefined : { ...outcome, jobs: 1, gifts: 1 },
          );
        }),
      );
      tools.push(
        tool('mode', d!.direct ? 'Work it out' : 'I know it', () => revise({ direct: !d!.direct })),
        tool(
          'undo',
          'Undo',
          () =>
            revise({
              lastTool: undefined,
              plan: d!.undo.at(-1)!,
              undo: d!.undo.slice(0, -1),
              tested: false,
            }),
          !d!.undo.length,
        ),
        tool('hint', 'Show a clue', () => revise({ requested: true })),
      );
      if (saved)
        tools.push(
          tool('use', 'Use last build', () => {
            using = true;
            feedback = '';
            ctx.redraw();
          }),
        );
      if (bench.helped) f.message = (feedback || f.message) + ' ' + brief.hint(bench);
      else if (feedback) f.message = feedback;
    } else {
      if (feedback) f.message = feedback + ' ' + f.message;
      if (d) tools.push(tool('resume', 'Resume plan', () => open(id)));
      else
        tools.push(
          tool('revise', 'Revise a copy', () => begin(id, true)),
          tool('new', 'New challenge', () => begin(id)),
        );
      if (!d && saved && saved.level < ctx.challenge(brief.skill, id).level)
        tools.push(tool('range', 'Another at this size', () => begin(id, false, true)));
      const previous = w.previous[id];
      if (previous && !d)
        tools.push(
          tool('swap', 'Swap builds', () => {
            feedback = '';
            update({
              finished: { ...w.finished, [id]: previous },
              previous: { ...w.previous, [id]: saved! },
            });
          }),
        );
    }
    secondary.push(
      tool('pin', w.pinned === id ? 'Unpin plan' : 'Pin plan', () =>
        update({ pinned: w.pinned === id ? undefined : id }),
      ),
    );
    tools.splice(
      Math.min(2, tools.length),
      0,
      tool('back', backLabel, () => {
        active = '';
        feedback = '';
        back();
      }),
    );
    return f;
  }
  return {
    open,
    render,
    get state() {
      return w;
    },
    pin: (id: string) => update({ pinned: w.pinned === id ? undefined : id }),
    next: () => update({ page: (w.page + 1) % 4 }),
  };
}
