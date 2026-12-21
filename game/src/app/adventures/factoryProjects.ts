import type { AudioPromptService } from '@core/ports';
import type { Station, Yard } from '@core/session/factoryYard';
import { parts } from '@core/session/factoryYard';
import { paints } from '@core/session/factory';
import {
  advanceProject,
  bandBeats,
  bandInstruments,
  hasNewDesign,
  machineReady,
  paradeColours,
  paradeFrame,
  paradeFrames,
  paradeMotions,
  projectStation,
  projectsState,
  type BandInstrument,
  type FactoryProjects,
} from '@core/session/factoryProjects';
import { t } from '@content/strings';
import { h, svgIcon } from '@ui/overlays/dom';
import './factoryProjects.css';

type Slots = Record<string, string | number>;
const prefix = 'factory.projects.';
const instrumentIcons: Record<BandInstrument, string> = { drum: '🥁', bell: '🔔', chime: '♪' };

export function factoryProjects(
  host: HTMLElement,
  yard: Yard,
  save: (data: FactoryProjects) => void,
  visit: (station: Station) => void,
  reduced: boolean,
  audio: AudioPromptService,
  playNote?: (instrument: BandInstrument, robot: number) => void,
): () => void {
  const state = projectsState(yard.projects);
  const project = state.open;
  const root = h('div', 'rfp-projects');
  const tabs = h('div', 'rfp-tabs');
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', t(prefix + 'title'));
  const main = h('div', 'rfp-main');
  const editor = h('div', 'rfp-editor');
  const work = h('section', 'rfp-work');
  root.append(tabs, main, work);
  host.append(root);

  const name = (key: string, slots?: Slots) => t(prefix + key, slots);
  function paragraph(parent: HTMLElement, key: string, className = '', slots?: Slots) {
    const p = h('p', className, name(key, slots));
    audio.attachHoldToHear(p, prefix + key, slots);
    parent.append(p);
    return p;
  }
  function button(parent: HTMLElement, key: string, id: string, press: () => void, slots?: Slots) {
    const el = h('button', '', name(key, slots));
    el.type = 'button';
    el.dataset.projectFocus = id;
    el.onclick = press;
    audio.attachHoldToHear(el, prefix + key, slots);
    parent.append(el);
    return el;
  }
  function update(next: FactoryProjects, focus: string) {
    save(next);
    const target = host.querySelector<HTMLElement>(`[data-project-focus="${focus}"]`);
    const nextAction =
      focus === 'build' ? host.querySelector<HTMLElement>('[data-project-focus="visit"]') : null;
    (target ?? nextAction ?? host.querySelector<HTMLElement>('.rfp-tabs [aria-pressed="true"]'))?.focus({
      preventScroll: true,
    });
  }

  for (const tab of ['parade', 'band'] as const) {
    const el = button(tabs, tab, tab, () => {
      if (tab !== project) update({ ...state, open: tab }, tab);
    });
    el.setAttribute('aria-pressed', String(project === tab));
    el.prepend(svgIcon(tab === 'parade' ? 'lantern' : 'music'));
  }
  paragraph(main, `${project}.intro`, 'rfp-intro');
  paragraph(main, `${project}.hint`, 'rfp-hint');
  main.append(editor);

  const lamps: HTMLButtonElement[] = [];
  const robots: HTMLButtonElement[] = [];
  const beats: HTMLButtonElement[] = [];
  if (project === 'parade') {
    const draft = state.parade.draft;
    const strip = h('div', 'rfp-lanterns');
    editor.append(strip);
    draft.lamps.forEach((colour, i) => {
      const id = `lamp-${i}`;
      const slots = { n: i + 1, colour: t(`factory.paint${colour}`) };
      const el = button(
        strip,
        'parade.lamp',
        id,
        () => {
          const lamps = draft.lamps.map((current, j) =>
            i === j ? paradeColours[(current + 1) % paradeColours.length]! : current,
          );
          update({ ...state, parade: { ...state.parade, draft: { ...draft, lamps } } }, id);
        },
        slots,
      );
      el.setAttribute('aria-label', name('parade.lamp', slots));
      el.style.setProperty('--rfp-lamp', paints[colour]);
      const globe = h('span', 'rfp-globe');
      globe.setAttribute('aria-hidden', 'true');
      el.replaceChildren(
        globe,
        h('span', 'rfp-position', String(i + 1)),
        h('span', 'rfp-value', slots.colour),
      );
      lamps.push(el);
    });
    paragraph(editor, 'parade.motion', 'rfp-label');
    const choices = h('div', 'rfp-motions');
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', name('parade.motion'));
    editor.append(choices);
    for (const motion of paradeMotions) {
      const id = `motion-${motion}`;
      const el = button(choices, `parade.${motion}`, id, () => {
        if (motion !== draft.motion)
          update({ ...state, parade: { ...state.parade, draft: { ...draft, motion } } }, id);
      });
      el.setAttribute('aria-pressed', String(motion === draft.motion));
      const motif = h('span', 'rfp-motif');
      motif.setAttribute('aria-hidden', 'true');
      paradeFrame(motion, 0).forEach((lit) => motif.append(h('i', lit ? 'lit' : '')));
      el.prepend(motif);
    }
  } else {
    const draft = state.band.draft;
    const band = h('div', 'rfp-band');
    editor.append(band);
    draft.instruments.forEach((instrument, i) => {
      const id = `robot-${i}`;
      const slots = { n: i + 1, instrument: name(`band.${instrument}`) };
      const el = button(
        band,
        'band.instrument',
        id,
        () => {
          const instruments = draft.instruments.map((current, j) =>
            i === j
              ? bandInstruments[(bandInstruments.indexOf(current) + 1) % bandInstruments.length]!
              : current,
          );
          update({ ...state, band: { ...state.band, draft: { ...draft, instruments } } }, id);
        },
        slots,
      );
      el.setAttribute('aria-label', name('band.instrument', slots));
      el.style.setProperty('--rfp-robot', paints[i + 1]!);
      const robot = h('span', 'rfp-robot');
      robot.setAttribute('aria-hidden', 'true');
      robot.append(h('i', 'rfp-robot-head'), h('i', 'rfp-robot-body', instrumentIcons[instrument]));
      el.replaceChildren(
        robot,
        h('span', 'rfp-position', name('band.robot', { n: i + 1 })),
        h('span', 'rfp-value', slots.instrument),
      );
      robots.push(el);
    });
    paragraph(editor, 'band.beats', 'rfp-label');
    const sequence = h('div', 'rfp-beats');
    editor.append(sequence);
    draft.beats.forEach((beat, i) => {
      const id = `beat-${i}`;
      const rests = beat === 3;
      const instrument = draft.instruments[beat];
      const key = rests ? 'band.beatRest' : 'band.beatWho';
      const slots = { n: i + 1, robot: beat + 1, instrument: instrument ? name(`band.${instrument}`) : '' };
      const el = button(
        sequence,
        key,
        id,
        () => {
          const beats = draft.beats.map((current, j) =>
            i === j ? bandBeats[(current + 1) % bandBeats.length]! : current,
          );
          update({ ...state, band: { ...state.band, draft: { ...draft, beats } } }, id);
        },
        slots,
      );
      el.setAttribute('aria-label', name(key, slots));
      el.style.setProperty('--rfp-robot', rests ? '#e6e2d6' : paints[beat + 1]!);
      el.replaceChildren(
        h('span', 'rfp-position', name('band.beat', { n: i + 1 })),
        h('span', 'rfp-value', rests ? name('band.rest') : name('band.robot', { n: beat + 1 })),
        h('span', 'rfp-beat-icon', instrument ? instrumentIcons[instrument] : '–'),
      );
      beats.push(el);
    });
  }

  let frame = -1;
  let timer: number | undefined;
  let disposed = false;
  const playback = h('div', 'rfp-playback');
  main.append(playback);
  const previewKey = reduced ? 'preview.step' : 'preview';
  const preview = button(playback, previewKey, 'preview', () => {
    if (reduced) showFrame((frame + 1) % frameCount());
    else if (timer !== undefined) stop();
    else {
      preview.textContent = name('preview.stop');
      preview.setAttribute('aria-label', name('preview.stop'));
      preview.setAttribute('aria-pressed', 'true');
      live.textContent = name('preview.starting');
      advance(0);
    }
  });
  const frameCaption = h('p', 'rfp-frame');
  if (reduced) frameCaption.setAttribute('role', 'status');
  const live = h('p', 'rfp-live');
  live.setAttribute('role', 'status');
  playback.append(frameCaption, live);

  function frameCount() {
    return project === 'parade' ? paradeFrames(state.parade.draft.motion) : state.band.draft.beats.length;
  }
  function showFrame(index: number) {
    frame = index;
    if (project === 'parade') {
      const lights = paradeFrame(state.parade.draft.motion, frame);
      lamps.forEach((el, i) => {
        el.classList.toggle('rfp-dim', !lights[i]);
        el.classList.toggle('rfp-lit', !!lights[i]);
      });
      const list = lights.flatMap((lit, i) => (lit ? [String(i + 1)] : [])).join(', ');
      frameCaption.textContent = name(list ? 'parade.frame' : 'parade.dark', { list });
    } else {
      const beat = state.band.draft.beats[frame]!;
      robots.forEach((el, i) => el.classList.toggle('rfp-performing', i === beat));
      beats.forEach((el, i) => el.classList.toggle('rfp-performing', i === frame));
      const instrument = state.band.draft.instruments[beat];
      frameCaption.textContent = instrument
        ? name('band.beatWho', { n: frame + 1, robot: beat + 1, instrument: name(`band.${instrument}`) })
        : name('band.beatRest', { n: frame + 1 });
      if (instrument) playNote?.(instrument, beat);
    }
  }
  function advance(index: number) {
    showFrame(index);
    timer = window.setTimeout(() => {
      if (disposed) return;
      if (index + 1 < frameCount()) advance(index + 1);
      else stop(true);
    }, 620);
  }
  function stop(finished = false) {
    window.clearTimeout(timer);
    timer = undefined;
    frame = -1;
    [...lamps, ...robots, ...beats].forEach((el) =>
      el.classList.remove('rfp-lit', 'rfp-dim', 'rfp-performing'),
    );
    preview.textContent = name(previewKey);
    preview.setAttribute('aria-label', name(previewKey));
    preview.setAttribute('aria-pressed', 'false');
    frameCaption.textContent = '';
    live.textContent = finished ? name('preview.finished') : '';
  }

  const current = state[project];
  const changed = hasNewDesign(state, project);
  if (current.installed && changed) {
    const copy = button(playback, 'copy', 'copy', () => {
      if (project === 'parade' && state.parade.installed) {
        update({ ...state, parade: { ...state.parade, draft: state.parade.installed } }, project);
      } else if (project === 'band' && state.band.installed) {
        update({ ...state, band: { ...state.band, draft: state.band.installed } }, project);
      }
    });
    copy.classList.add('rfp-copy');
  }

  if (current.installed && !changed && current.stage === 0) {
    work.classList.add('rfp-completed');
    const installed = paragraph(work, `${project}.done`, 'rfp-done');
    installed.prepend(svgIcon('tick-circle'));
    installed.setAttribute('role', 'status');
    installed.tabIndex = -1;
    installed.dataset.projectFocus = 'build';
    paragraph(work, 'installed');
  } else {
    const station = projectStation(state, project);
    const stageKey = `${project}.${current.stage === 0 ? 'first' : 'second'}`;
    const place = t('yard.' + station);
    const running = machineReady(yard, station);
    paragraph(work, `${stageKey}.hint`, 'rfp-work-hint');
    if (yard.at === station && running) {
      const ready = paragraph(work, 'ready', 'rfp-ready', { place });
      ready.prepend(svgIcon('gear'));
      const action = button(work, stageKey, 'build', () =>
        update(advanceProject(yard, state, project), 'build'),
      );
      action.classList.add('rfp-primary');
    } else {
      const missing = !parts.every((part) => yard.installed[station].includes(part));
      paragraph(work, missing ? 'fix' : running ? 'take' : 'start', 'rfp-ready', { place });
      const go = button(work, 'visit', 'visit', () => visit(station), { place });
      go.classList.add('rfp-primary');
    }
    paragraph(work, 'saved', 'rfp-saved');
  }

  return () => {
    disposed = true;
    window.clearTimeout(timer);
    root.remove();
  };
}
