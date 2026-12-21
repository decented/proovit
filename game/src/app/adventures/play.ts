import { t } from '@content/strings/index';
import type { AudioPromptService } from '@core/ports';
import type { AccessibilityPreferences, Clock, StringKey } from '@core/types';
import { learning } from '@tuning/index';
import { LatencyRecorder } from '@ui/minigames/shared/latency';
import { button, h, iconLabel, svgIcon } from '@ui/overlays/dom';
import type { Adventure, PlacementMode } from '../../worlds/contract';
import type { Question } from './questions';
import { missionResult, type AnswerRoute } from './result';
import type { JourneySession } from './session';

type Effect = NonNullable<Parameters<JourneySession['finish']>[3]>;
interface PlayOptions {
  world: Adventure;
  question: Question;
  session: JourneySession;
  clock: Clock;
  audio: AudioPromptService;
  prefs: AccessibilityPreferences;
  resumed: boolean;
  order?: { freight: boolean; effect(pieces?: readonly number[]): Effect; applied(result: Effect): void };
  onBack(): void;
  onDone(): void;
}

/** No timer, score or failure penalty. The physical action and number
 * entry both finish the same validated task and the same local project. */
export function playMission({ world, question, session, clock, audio, prefs, resumed, onBack, onDone, order }: PlayOptions) {
  const { task, mission } = question;
  let state = question.draft;
  let busy = false;
  let disposed = false;
  let write = 0;
  let mostRecent = 0;
  const latency = new LatencyRecorder(() => clock.monotonicMs(), task.interactionDemand);
  const visibility = () => document.hidden ? latency.onHidden() : latency.onVisible();
  document.addEventListener('visibilitychange', visibility);
  const root = h('section', 'journey-job');
  const heading = h('h1', '', t(mission.nameKey));
  const top = h('header', 'journey-heading');
  const action = (key: StringKey, onPress: () => void) => button({ key, kind: 'quiet', audio, onPress });
  const pause = action('worlds.pause', () => void leave());
  top.append(heading, pause);
  const prompt = h('div', 'journey-prompt');
  const words = iconLabel({ key: task.promptTextKey, slots: task.promptSlots, audio, tag: 'p' });
  const read = action('common.action.hear', () => {
    if (busy || disposed) return;
    state = { ...state, replays: state.replays + 1 };
    checkpoint();
    narrate(task.promptTextKey);
  });
  prompt.append(words, read);
  const stage = h('div', 'journey-stage');
  const tools = h('div', 'journey-tools');
  const feedback = h('p', 'journey-feedback');
  feedback.setAttribute('role', 'status');
  const help = h('p', 'journey-clue');
  help.setAttribute('role', 'status');
  const hintKey = mission.hints?.[state.relation] ?? 'worlds.hintDefault';
  const clue = action('worlds.hint', () => {
    if (busy || disposed) return;
    if (!state.hints.length) {
      state = { ...state, hints: [{ stage: 3, atMs: clock.monotonicMs(), requested: true, kind: 'concept' }] };
      checkpoint();
    }
    help.textContent = t(hintKey, task.promptSlots);
    updateHelp();
    narrate(hintKey);
  });
  if (state.hints.length) help.textContent = t(hintKey, task.promptSlots);
  const showLoad = () => { help.textContent = t('freight.show', { n: task.canonicalAnswer }); };
  if (order?.freight && state.demonstrated) showLoad();
  const worked = action('worlds.show', () => {
    if (!order?.freight) return void resolve('worked');
    state = { ...state, demonstrated: true };
    showLoad();
    checkpoint();
  });
  const decline = action('worlds.decline', () => void resolve('declined'));
  const footer = h('footer', 'journey-options');
  const form = h('form', 'journey-typed');
  const label = h('label');
  const input = h('input', 'la-input');
  input.value = state.draft ?? '';
  input.type = 'text';
  input.autocomplete = 'off';
  input.inputMode = 'numeric';
  input.maxLength = 4;
  input.setAttribute('aria-label', t('worlds.direct'));
  label.append(iconLabel({ key: order?'work.total':'worlds.direct', audio }), input);
  const check = button({ key: 'worlds.check', kind: 'secondary', audio, onPress: () => {} });
  check.type = 'submit';
  if(order){
    const adjust=(by:number)=>action(by>0?'work.more':'work.less',()=>{
      input.value=String(Math.min(9999,Math.max(0,Number(input.value)+by)));
      input.dispatchEvent(new Event('input'));
    });
    const less=adjust(-1),more=adjust(1);
    for(const [b,key] of [[less,'work.less'],[more,'work.more']] as const){
      b.setAttribute('aria-label',t(key));
      b.querySelector('span')?.remove();
    }
    input.setAttribute('aria-label',t('work.total'));
    form.append(less,label,more,check);
  } else form.append(label,check);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!/^\d{1,4}$/.test(input.value)) {
      feedback.textContent = t('worlds.empty');
      input.focus();
      return;
    }
    mode('keyboard');
    checkValue(Number(input.value), 'number');
  });
  input.addEventListener('input', () => {
    if (busy || disposed) return;
    input.value = input.value.replace(/\D/g, '').slice(0, 4);
    latency.markFirstAction();
    mode('keyboard');
    state = { ...state, draft: input.value };
    checkpoint();
  });
  const problem = h('div', 'journey-problem');
  problem.setAttribute('role', 'alert');
  const bench = world.bench({
    progress: session.region(world), prefs, audio, mission,
    relation: state.relation, values: state.variables, saved: state.pieces,
    change(next, how = 'tapToPlace') {
      if (busy || disposed) return;
      latency.markFirstAction();
      mode(how);
      state = { ...state, pieces: [...next], usedManipulative: true,
        undoCount: state.undoCount + (how === 'undo' ? 1 : 0) };
      feedback.textContent = '';
      checkpoint();
    },
    answer: value => checkValue(value, 'physical'),
  });
  if (!order?.freight) tools.append(form);
  tools.append(feedback, help);
  stage.append(bench.el, tools);
  footer.append(clue, worked, decline);
  root.append(top, prompt, stage, footer, problem);
  updateHelp();
  latency.markRenderReady();

  function mode(input: PlacementMode) {
    if (input !== 'undo' && !state.modes.includes(input)) state = { ...state, modes: [...state.modes, input] };
  }

  function updateHelp() {
    worked.hidden = state.misses < learning.adventures.revealAfterMisses && !state.hints.length &&
      !task.intent.selectionReasonCodes.includes('TEACHING_MODE');
  }

  function narrate(key: StringKey) {
    const start = clock.monotonicMs();
    void audio.speak(key, task.promptSlots).catch(() => {}).finally(() => {
      latency.addExcluded(clock.monotonicMs() - start);
    });
  }

  function checkpoint() {
    const revision = ++write;
    void session.draft(world, state).then(() => {
      mostRecent = Math.max(mostRecent, revision);
      if (revision === write && !busy) problem.replaceChildren();
    }).catch(() => {
      if (!busy && revision === write && mostRecent < revision) failed(checkpoint);
    });
  }

  function failed(retry: () => void) {
    if (disposed) return;
    const again = button({ key: 'worlds.retry', kind: 'secondary', audio, onPress: retry });
    problem.replaceChildren(h('span', '', t('worlds.failed')), again);
    again.focus({ preventScroll: true });
    problem.scrollIntoView({ block: 'nearest' });
  }

  function setBusy(on: boolean) {
    busy = on;
    root.inert = on;
    root.setAttribute('aria-busy', String(on));
    if (on) problem.replaceChildren();
  }

  async function leave() {
    if (disposed || busy) return;
    setBusy(true);
    try {
      await session.draft(world, state);
    } catch {
      setBusy(false);
      failed(() => void leave());
      return;
    }
    if (!disposed) onBack();
  }

  function checkValue(value: number | null, route: 'physical' | 'number') {
    if (busy || disposed) return;
    latency.markFirstAction();
    if (value === task.canonicalAnswer) {
      void resolve(order?.freight && state.demonstrated ? 'worked' : route);
      return;
    }
    state = { ...state, firstResponse: state.misses ? state.firstResponse : value, misses: state.misses + 1 };
    feedback.textContent = t(value === null ? 'worlds.unequal' : 'worlds.again');
    if(order&&value!==null){
      const v=state.variables;
      const bundles = state.relation === 'equal-groups' && value === v.groups;
      const short = value < task.canonicalAnswer;
      const slots = { n: value, hint: t(hintKey, task.promptSlots) };
      if (order.freight) {
        feedback.textContent = bundles
          ? t('freight.bundles', { n: v.perGroup! })
          : t(short ? 'freight.short' : 'freight.over', slots);
        feedback.scrollIntoView({ block: 'nearest' });
      } else {
        feedback.textContent = bundles
          ? t('orderPieces.' + mission.itemKind + '.marked', { perGroup: v.perGroup! })
          : t(short ? 'work.tooFew' : 'work.tooMany', slots);
      }
      if(!state.hints.length)state={...state,hints:[{stage:3,atMs:clock.monotonicMs(),requested:false,kind:'concept'}]};
    }
    if (state.misses === 2 && !state.hints.length) {
      state = { ...state, hints: [{ stage: 3, atMs: clock.monotonicMs(), requested: false, kind: 'concept' }] };
      help.textContent = t(hintKey, task.promptSlots);
    }
    updateHelp();
    if (route === 'number') { input.focus(); input.select(); }
    checkpoint();
  }

  async function resolve(route: AnswerRoute) {
    if (busy || disposed) return;
    setBusy(true);
    const timing = latency.build();
    const result = missionResult(task, state, route, timing, resumed);
    const effect = route === 'declined' ? undefined : order?.effect(state.pieces);
    try {
      await session.finish(world, question, result, effect);
    } catch {
      setBusy(false);
      failed(() => void resolve(route));
      return;
    }
    if (disposed) return;
    if (route === 'declined') { onBack(); return; }
    bench.solve();
    const equation = task.canonicalExpression.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−');
    const summary = h('div', 'journey-answer');
    summary.setAttribute('role', 'status');
    summary.append(svgIcon('tick-circle', 32), h('strong', '', t(state.relation === 'count' ? 'worlds.counted' : 'worlds.result',
      { sum: equation, amount: task.canonicalAnswer })));
    const next = button({ key: order ? 'work.continue' : 'worlds.see', slots: { world: t(world.nameKey) }, kind: 'primary', audio, onPress: onDone });
    tools.replaceChildren(summary, next);
    if (effect) order?.applied(effect);
    if (route === 'worked') tools.prepend(h('p', '', t('worlds.worked')));
    footer.remove();
    pause.remove();
    read.remove();
    bench.el.inert = true;
    // The player dismisses the equation at their own pace. The result of
    // the action is already saved, even if the page is closed here.
    root.inert = false;
    root.setAttribute('aria-busy', 'false');
    next.focus({ preventScroll: true });
    summary.scrollIntoView({ block: 'nearest' });
  }

  return { el: root, pause: leave, destroy() {
    disposed = true;
    audio.cancel();
    document.removeEventListener('visibilitychange', visibility);
    bench.destroy();
  } };
}
