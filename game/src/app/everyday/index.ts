import { everydayTopics, type EverydayTopic } from '@content/everydayTopics';
import { t } from '@content/strings';
import { LatencyRecorder } from '@ui/minigames/shared/latency';
import { h, svgIcon } from '@ui/overlays/dom';
import type { SpeechAudioPrompt } from '../audio/prompt';
import { mark } from './marks';
import { answerFor, openDesk, type DeskDeps, type Example } from './session';
import { draftDigits, type ExampleDraft } from './state';
import './styles.css';

interface DeskOptions extends DeskDeps {
  audio: Pick<SpeechAudioPrompt, 'speakText' | 'cancel'> & Partial<Pick<SpeechAudioPrompt, 'speechUnavailable'>>;
  onBack(): void;
}

/** Some browser voices skip mathematical signs and unit abbreviations,
 * especially the minus on a credit or deduction. Name them explicitly. */
function narration(parts: string[]) {
  return parts.map(text => /[.?!]$/.test(text) ? text : text + '.').join(' ')
    .replaceAll('−', ' ' + t('desk.spoken.minus') + ' ')
    .replaceAll('+', t('desk.spoken.plus')).replaceAll('×', t('desk.spoken.times'))
    .replaceAll('÷', t('desk.spoken.divide')).replaceAll('=', t('desk.spoken.equals'))
    .replace(/\bg\b/g, t('desk.spoken.grams')).replace(/\bh\b/g, t('desk.spoken.hours'))
    .replace(/\bmin\b/g, t('desk.spoken.minutes')).replace(/\s+/g, ' ');
}

function action(key: string, handler: (event: MouseEvent) => void, kind = '', icon?: string) {
  const btn = h('button', 'desk-action ' + kind);
  btn.type = 'button';
  if (icon) btn.append(svgIcon(icon, 20));
  btn.append(h('span', '', t(key)));
  btn.addEventListener('click', handler);
  return btn;
}

export async function everydayDesk(options: DeskOptions) {
  const { clock, audio } = options;
  let session = await openDesk(options);
  const root = h('main', 'desk');
  const page = h('div', 'desk-page');
  const header = h('header', 'desk-header');
  const content = h('div', 'desk-content');
  const error = h('p', 'desk-alert');
  error.setAttribute('role', 'alert');
  const nav = h('div', 'desk-navigation');
  const tools = h('div', 'desk-controls');
  const larger = action('desk.large', () => toggle('large'), '', 'expand');
  const contrast = action('desk.contrast', () => toggle('contrast'), '', 'moon');
  tools.append(larger, contrast);
  header.append(nav, tools);
  page.append(header, error, content);
  root.append(page);
  let busy = false;
  let stopListening: (() => void) | undefined;
  const apply = () => {
    const { large, contrast: more } = session.log();
    root.classList.toggle('desk-large', large);
    root.classList.toggle('desk-contrast', more);
    larger.setAttribute('aria-pressed', String(large));
    contrast.setAttribute('aria-pressed', String(more));
  };
  apply();
  function toggle(pref: 'large' | 'contrast') {
    if (busy) return;
    void session.display(pref).catch(showError);
    apply();
  }
  function showError() {
    error.textContent = t('desk.saveError');
    error.scrollIntoView({ block: 'nearest' });
  }
  async function lock(work: () => Promise<void>) {
    if (busy) return;
    busy = true;
    error.textContent = '';
    page.inert = true;
    try {
      await work();
    } catch {
      showError();
    } finally {
      busy = false;
      page.inert = false;
      if (root.isConnected) content.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
    }
  }
  function cleanup() {
    stopListening?.();
    stopListening = undefined;
    audio.cancel();
  }
  function change(back: HTMLButtonElement, ...items: HTMLElement[]) {
    cleanup();
    nav.replaceChildren(back);
    content.replaceChildren(...items);
    const title = content.querySelector<HTMLElement>('h1');
    if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
    root.scrollTop = 0;
  }
  const goBack = () => action('desk.topics', () => choose(), '', 'arrow-left');

  function choose(cleared = false) {
    const back = action('desk.back', () => void lock(async () => {
      cleanup();
      await session.flush();
      options.onBack();
    }), '', 'arrow-left');
    const intro = h('div', 'desk-intro');
    intro.append(h('p', 'desk-eyebrow', t('desk.brand')), h('h1', '', t('desk.title')),
      h('p', 'desk-lead', t('desk.tagline')));
    const list = h('div', 'desk-list');
    const suggested = session.suggestion();
    const log = session.log();
    for (const topic of everydayTopics) {
      const card = h('button', 'desk-topic');
      card.type = 'button';
      card.dataset.topic = topic.id;
      const top = h('span', 'desk-card-top');
      const flag = log.drafts[topic.id] ? 'desk.resume' : topic.id === suggested ? 'desk.suggest'
        : log.explored[topic.id] ? 'desk.explored' : null;
      top.append(mark(topic.id));
      if (flag) {
        const status = h('span', 'desk-flag', t(flag));
        if (flag === 'desk.explored') status.classList.add('desk-flag-quiet');
        top.append(status);
      }
      const name = h('span', 'desk-name');
      name.append(h('strong', '', t(topic.nameKey)), svgIcon('arrow-right', 20));
      card.append(top, name, h('span', 'desk-description', t('desk.' + topic.id)));
      card.addEventListener('click', () => begin(topic.id));
      list.append(card);
    }
    const foot = h('footer', 'desk-footer');
    foot.append(h('p', '', t('desk.privacy')));
    if (log.last || log.large || log.contrast) foot.append(action('desk.clear', confirmClear));
    if (cleared) {
      const notice = h('p', 'desk-notice', t('desk.cleared'));
      notice.setAttribute('role', 'status');
      intro.append(notice);
    }
    change(back, intro, list, foot);
  }

  function confirmClear() {
    const box = h('section', 'desk-confirm');
    box.append(h('h1', '', t('desk.confirm')), h('p', '', t('desk.warning')));
    const row = h('div', 'desk-row');
    row.append(action('desk.cancel', () => choose(), 'desk-primary'),
      action('desk.remove', () => void lock(async () => {
        await session.clear();
        session = await openDesk(options);
        apply();
        choose(true);
      }), 'desk-remove'));
    box.append(row);
    change(goBack(), box);
  }

  function begin(id: EverydayTopic) {
    if (busy) return;
    const example = session.open(id);
    void session.save(example).catch(showError);
    render(example);
  }

  function render(example: Example, outcome?: 'worked' | 'solved') {
    const { question: q, topic } = example;
    const { promptSlots: given } = q.task;
    const heading = t(q.headingKey, given);
    const prompt = t(q.task.promptTextKey, given);
    const title = h('div', 'desk-title');
    title.append(h('p', 'desk-eyebrow', t('desk.title')),
      h('h1', '', t(outcome === 'worked' ? 'desk.review' : outcome ? 'desk.success' : topic + '.name')));
    const work = h('div', 'desk-work');
    const sheet = h('article', 'desk-sheet');
    const line = h('div', 'desk-document');
    line.append(mark(topic), h('span', 'desk-eyebrow', t(q.documentKey, given)));
    const rows = h('dl', 'desk-rows');
    for (const { label, value } of q.rows) {
      const row = h('div');
      row.append(h('dt', '', label), h('dd', '', value));
      rows.append(row);
    }
    sheet.append(line, h('h2', '', heading), rows, h('p', 'desk-origin', t('desk.example')));
    const panel = h('section', 'desk-panel');
    const note = h('p', 'desk-note', t('desk.note'));
    const status = h('p', 'desk-status');
    status.id = 'desk-feedback';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-atomic', 'true');
    const retry = t('desk.retry.' + topic, given);
    const soundStatus = h('p', 'desk-status');
    soundStatus.id = 'desk-audio';
    soundStatus.setAttribute('role', 'status');
    const query = h('h2', 'desk-query', prompt);
    query.id = 'desk-prompt';
    const explanation = t(q.workedKey, q.solvedSlots);
    const result = t(q.resultKey, q.solvedSlots);
    const hint = h('p', 'desk-hint', t(q.hintKey, given));
    const watch = new LatencyRecorder(() => clock.monotonicMs(), 'number-entry');
    function update(changes: Partial<ExampleDraft>) {
      if (busy || outcome) return;
      example = { ...example, draft: { ...example.draft, ...changes } };
      void session.save(example).catch(showError);
    }

    let speaking: { since: number } | undefined;
    function excludeSpeech() {
      if (!speaking) return;
      const now = clock.monotonicMs();
      watch.addExcluded(now - speaking.since);
      speaking.since = now;
    }
    function stopReading() {
      if (!speaking) return;
      excludeSpeech();
      speaking = undefined;
      read.replaceChildren(svgIcon('sound', 20), h('span', '', t('desk.read')));
      audio.cancel();
    }
    function firstAction() {
      excludeSpeech();
      watch.markFirstAction();
    }
    const read = action('desk.read', () => {
      if (speaking) { stopReading(); return; }
      if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') {
        soundStatus.textContent = t('desk.noAudio');
        return;
      }
      soundStatus.textContent = '';
      const text = [heading, ...q.rows.map(row => row.label + ', ' + row.value), prompt];
      if (outcome) text.push(result, explanation);
      else {
        if (status.textContent) text.push(status.textContent);
        if (!hint.hidden) text.push(hint.textContent!);
        update({ replays: example.draft.replays + 1 });
      }
      const run = { since: clock.monotonicMs() };
      speaking = run;
      read.replaceChildren(svgIcon('sound-off', 20), h('span', '', t('desk.stop')));
      void play();
      async function play() {
        let failed = false;
        try {
          await audio.speakText(narration(text));
          failed = !!audio.speechUnavailable;
        } catch { failed = true; }
        if (run !== speaking) return;
        excludeSpeech();
        speaking = undefined;
        if (failed) soundStatus.textContent = t('desk.noAudio');
        read.replaceChildren(svgIcon('sound', 20), h('span', '', t('desk.read')));
      }
    }, 'desk-listen', 'sound');
    read.setAttribute('aria-describedby', soundStatus.id);

    if (outcome) {
      const row = h('div', 'desk-row');
      row.append(action('desk.another', () => begin(topic), 'desk-primary', 'arrow-right'),
        action('desk.topics', () => choose()));
      panel.append(h('p', 'desk-summary', prompt), h('h2', 'desk-query', result),
        h('h3', '', t('desk.method')), h('p', 'desk-working', explanation), read, soundStatus, row);
    } else {
      const form = h('form', 'desk-form');
      const label = h('label', '', t(q.unitKey));
      const entry = h('input', 'desk-entry');
      entry.id = 'desk-figure';
      label.htmlFor = entry.id;
      entry.type = 'text';
      entry.inputMode = q.entry === 'gbp' ? 'decimal' : 'numeric';
      entry.value = example.draft.entry;
      entry.autocomplete = 'off';
      entry.spellcheck = false;
      hint.id = 'desk-hint';
      hint.hidden = example.draft.hintAt === undefined;
      const describe = () => entry.setAttribute('aria-describedby', 'desk-prompt desk-feedback' + (hint.hidden ? '' : ' desk-hint'));
      describe();
      entry.addEventListener('input', () => {
        firstAction();
        status.textContent = '';
        entry.removeAttribute('aria-invalid');
        const value = draftDigits(entry.value);
        update({ entry: q.entry === 'whole' && entry.value.includes('£') ? '' : value });
      });
      const inputRow = h('div', 'desk-amount');
      const check = h('button', 'desk-action desk-primary', t('desk.check'));
      check.type = 'submit';
      inputRow.append(entry, check);
      form.append(label, inputRow, status);
      function complete(worked: boolean, action: 'tapToPlace' | 'keyboard' = 'keyboard') {
        stopReading();
        watch.markCommitted();
        void lock(async () => {
          await session.finish(example, worked, watch.build(), action);
          render(example, worked ? 'worked' : 'solved');
        });
      }
      form.addEventListener('submit', event => {
        event.preventDefault();
        if (busy) return;
        firstAction();
        const n = answerFor(q, entry.value);
        if (n == null || n !== q.task.canonicalAnswer) {
          if (n != null) {
            update({ misses: example.draft.misses + 1, first: example.draft.first ?? n, lastMiss: n, entry: draftDigits(entry.value) });
          }
          status.textContent = n != null ? retry : t(q.entry === 'gbp' ? 'desk.invalidMoney' : 'desk.invalidWhole');
          entry.setAttribute('aria-invalid', 'true');
          entry.focus();
          entry.select();
          return;
        }
        if (example.draft.entry !== draftDigits(entry.value)) update({ entry: draftDigits(entry.value) });
        complete(false);
      });
      const rejected = example.draft.lastMiss ?? example.draft.first;
      if (rejected !== undefined && rejected === answerFor(q, entry.value)) {
        status.textContent = retry;
        entry.setAttribute('aria-invalid', 'true');
      }
      const controls = h('div', 'desk-row');
      hint.setAttribute('role', 'status');
      const ask = action('desk.hint', () => {
        firstAction();
        update({ hintAt: clock.monotonicMs() });
        ask.hidden = true;
        hint.hidden = false;
        describe();
        hint.tabIndex = -1;
        hint.focus();
      });
      ask.hidden = !hint.hidden;
      controls.append(ask, action('desk.show', event => complete(true, event.detail ? 'tapToPlace' : 'keyboard')));
      panel.append(query, read, soundStatus, form, controls, hint);
    }
    work.append(sheet, panel);
    change(goBack(), title, work, note);
    if (outcome) stopListening = () => { speaking = undefined; };
    else {
      const visible = () => {
        if (document.hidden) { stopReading(); watch.onHidden(); }
        else watch.onVisible();
      };
      document.addEventListener('visibilitychange', visible);
      stopListening = () => { speaking = undefined; document.removeEventListener('visibilitychange', visible); };
      watch.markRenderReady();
      if (document.hidden) watch.onHidden();
    }
  }
  choose();
  return root;
}
