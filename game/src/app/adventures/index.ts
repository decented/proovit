import { playableWorld } from '@content/worldAccess';
import { coop } from './coop';
import { workshop } from './workshop';
import { t } from '@content/strings/index';
import type { AudioPromptService } from '@core/ports';
import type { StringKey } from '@core/types';
import { button, h, iconLabel, svgIcon } from '@ui/overlays/dom';
import { adventures } from '../../worlds';
import type { Adventure, Mission } from '../../worlds/contract';
import { farmDayForVisit } from '../farmDay';
import hero from '../shell/art/hero-wide.webp';
import { scrapbook } from './scrapbook';
import { playMission } from './play';
import type { Question } from './questions';
import { createJourneySession, type JourneyDeps } from './session';
import './styles.css';

interface MapOptions extends Omit<JourneyDeps, 'worlds'> {
  audio: AudioPromptService;
  initialWorld?: string;
  onBack(): void;
  onFarm(): void;
  onSettings(): void;
  onParent(): void;
}

export async function adventureMap(options: MapOptions) {
  const { profile, audio, clock } = options;
  const prefs = profile.settings;
  const session = await createJourneySession({ ...options, worlds: adventures });
  const root = h('section', 'journey');
  let dispose: (() => void) | undefined;
  let moving = false;
  let showing: Adventure | undefined;
  const visibility = () => session.visible(document.hidden ? undefined : showing);
  const hide = () => session.visible();
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', hide);
  window.addEventListener('pageshow', visibility);
  const title = (key: StringKey) => h('h1', '', t(key));
  const quiet = (key: StringKey, onPress: () => void) => button({ key, kind: 'quiet', audio, onPress });

  function mount(el: HTMLElement, world?: Adventure) {
    dispose?.();
    dispose = undefined;
    audio.cancel();
    showing = world;
    visibility();
    root.replaceChildren(el);
    root.dataset.world = world?.id ?? 'map';
    root.style.setProperty('--destination', world?.colour ?? '#205952');
    root.style.setProperty('--sky', world?.background ?? '#eff9f4');
    root.scrollTop = 0;
    const heading = el.querySelector('h1');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    moving = false;
  }

  async function exit(destination: () => void) {
    if (moving) return;
    moving = true;
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('pagehide', hide);
    window.removeEventListener('pageshow', visibility);
    hide();
    await session.flush();
    dispose?.();
    audio.cancel();
    destination();
  }

  function postcard(key: string, nameKey: StringKey, subtitle: string, open: () => void) {
    const tile = h('button', 'journey-postcard');
    tile.type = 'button';
    tile.dataset.destination = key;
    tile.setAttribute('aria-label', t('worlds.open', { world: t(nameKey) }));
    const art = h('span', 'journey-landscape');
    art.setAttribute('aria-hidden', 'true');
    const caption = h('span', 'journey-caption');
    const words = h('span');
    words.append(h('strong', '', t(nameKey)), h('span', '', subtitle));
    caption.append(words, svgIcon('arrow-right', 26));
    tile.append(art, caption);
    tile.addEventListener('click', open);
    audio.attachHoldToHear(tile, nameKey);
    return { tile, art };
  }

  function map() {
    const page = h('div', 'journey-page journey-atlas');
    const head = h('header', 'journey-heading');
    const brand = h('div', 'journey-brand');
    const compass = svgIcon('compass', 42);
    const text = h('div');
    text.append(title('worlds.choose'), h('p', '', t('worlds.keeper', { keeper: profile.displayName })));
    brand.append(compass, text);
    head.append(brand, quiet('worlds.keepers', () => void exit(options.onBack)));
    const cards = h('div', 'journey-cards' + (prefs.textScale > 1 ? ' is-large' : ''));
    const { farm } = session;
    const local = postcard('little-acres', 'common.game.title', t(farm ? 'worlds.farmDay' : 'worlds.farm',
      { farm: profile.farmName, day: farm ? farmDayForVisit(farm, clock.nowUtcMs()) : 1 }),
      () => void exit(options.onFarm));
    const picture = h('img');
    picture.src = hero;
    picture.alt = '';
    local.art.append(picture);
    cards.append(local.tile);
    for (const world of adventures) {
      if (!playableWorld(world.id)) {
        const tile = h('article', 'journey-postcard journey-soon');
        tile.dataset.upcoming = world.id;
        tile.style.setProperty('--ink', world.colour);
        const art = h('div', 'journey-landscape');
        art.setAttribute('aria-hidden', 'true');
        art.innerHTML = world.postcard(0, false, {});
        art.querySelector('svg')?.setAttribute('preserveAspectRatio', 'xMidYMid slice');
        const caption = h('div', 'journey-caption');
        caption.append(h('strong', '', t(world.nameKey)), h('small', 'journey-badge', t('worlds.soon')));
        tile.append(art, caption);
        cards.append(tile);
        continue;
      }
      const progress = session.region(world);
      const pending = world.missions.find(m => m.id === progress.active?.missionId);
      const copy = pending ? t('worlds.next', { place: t(pending.nameKey) })
        : t('worlds.card.' + world.id);
      const card = postcard(world.id, world.nameKey, copy, () => overview(world));
      card.tile.style.setProperty('--ink', world.colour);
      // Only locally authored landscape markup. Profile strings are inserted
      // above as text nodes, never interpreted as SVG or HTML.
      card.art.innerHTML = world.postcard(progress.completed, false, progress.visits);
      card.art.querySelector('svg')?.setAttribute('preserveAspectRatio', 'xMidYMid slice');
      if (pending) {
        const resume = h('span', 'journey-continue');
        resume.append(svgIcon('play', 19));
        resume.setAttribute('aria-hidden', 'true');
        card.art.append(resume);
        card.tile.setAttribute('aria-label', t('worlds.open', { world: t(world.nameKey) }) + '. ' + copy);
      }
      cards.append(card.tile);
    }
    const favourite = session.cover();
    if (favourite) {
      const card = Array.from(cards.children).find(card => (card as HTMLElement).dataset.destination === favourite);
      const flag = h('span', 'journey-favourite');
      flag.append(svgIcon('heart', 22));
      flag.setAttribute('aria-hidden', 'true');
      card?.querySelector('.journey-landscape')?.append(flag);
      card?.setAttribute('aria-description', t('worlds.favourite'));
    }
    const toolbar = h('nav', 'journey-toolbar');
    toolbar.append(
      quiet('worlds.book', () => mount(scrapbook(profile, session, audio, map, world => {
        if (world) overview(world);
        else void exit(options.onFarm);
      }))),
      quiet('shell.lobby.settings', () => void exit(options.onSettings)),
      quiet('shell.lobby.parentArea', () => void exit(options.onParent)),
    );
    page.append(head, cards);
    if (session.group?.shelf) page.append(coop(session, options.saveStore, profile.profileId, audio));
    page.append(toolbar);
    mount(page);
  }

  function overview(world: Adventure, success?: Mission) {
    if (!playableWorld(world.id)) return map();
    const page = h('div', 'journey-page journey-overview');
    const progress = session.region(world);
    const head = h('header', 'journey-heading');
    const welcome = h('div');
    const line = h('p', success ? 'journey-success' : '', t(success?.successKey ?? world.introKey));
    line.setAttribute('role', 'status');
    welcome.append(title(world.nameKey), line);
    head.append(welcome, quiet('worlds.map', map));
    const error = h('div', 'journey-problem');
    error.setAttribute('role', 'alert');
    const pending = session.resume(world);
    const probe = session.invitation(world);
    const open = async (question: Question | null, resume = false) => {
      if (moving) return;
      if (!question) { error.textContent = t('worlds.loadFailed'); return; }
      moving = true;
      try {
        if (!resume) await session.draft(world, question.draft);
        const job = playMission({
          world, question, session, clock, audio, prefs, resumed: resume,
          onBack: () => overview(world), onDone: () => overview(world, question.mission),
        });
        mount(job.el, world);
        dispose = job.destroy;
      } catch (cause) {
        moving = false;
        console.error('[little-acres] opening mission', cause);
        error.replaceChildren(h('p', '', t('worlds.loadFailed')), quiet('common.action.back', () => overview(world)));
        error.scrollIntoView({ block: 'nearest' });
      }
    };
    const choose = (id: string) => {
      if (moving) return;
      const picked = world.missions.find(m => m.id === id);
      if (!picked) return;
      if (pending) { void open(pending, true); return; }
      if (!progress.active) void open(session.create(world, picked));
    };
    const scene = world.scene({ progress, prefs, audio, open: choose });
    const view = h('div', 'journey-scene');
    view.append(scene);
    page.append(head, error);
    const invitation = h('div', 'journey-invite');
    if (pending) {
      invitation.append(button({ key: 'worlds.next', slots: { place: t(pending.mission.nameKey) },
        kind: 'primary', audio, onPress: () => void open(pending, true) }));
    } else if (progress.active) {
      invitation.append(h('p', '', t('worlds.changed')), button({ key: 'worlds.clear', audio,
        onPress: () => void session.clear(world).then(() => overview(world)).catch(() => { error.textContent = t('worlds.failed'); }) }));
    } else if (probe?.draft.source) {
      const source = probe.draft.source;
      const sourceKey = adventures.find(w => w.id === source.worldId)?.nameKey ?? 'common.game.title';
      invitation.append(
        iconLabel({ key: 'worlds.invite', slots: { world: t(sourceKey), place: t(probe.mission.nameKey) }, audio, tag: 'p' }),
        button({ key: 'worlds.accept', kind: 'primary', audio, onPress: () => void open(probe) }),
        quiet('worlds.dismiss', () => {
          void session.dismiss(world, source.seq).then(() => invitation.remove()).catch(() => { error.textContent = t('worlds.failed'); });
        }),
      );
    }
    if (invitation.children.length) page.append(invitation);
    page.append(view);
    if (progress.active) {
      // Free building never touches the saved maths question.
      scene.inert = world.id !== 'robot-factory';
    } else {
      const choices = h('div', 'journey-missions');
      for (const mission of world.missions) {
        const choice = h('button', 'journey-mission');
        choice.type = 'button';
        choice.dataset.mission = mission.id;
        const description = h('span');
        description.append(h('strong', '', t(mission.nameKey)), h('span', '', t(mission.summaryKey)));
        const visited = (progress.visits[mission.id] ?? 0) > 0;
        const marker = h('span', 'journey-symbol');
        marker.append(svgIcon(mission.iconId ?? 'star', 26));
        if (visited) {
          marker.append(svgIcon('tick-circle', 19));
          choice.classList.add('is-visited');
          choice.setAttribute('aria-description', t('worlds.finished'));
        }
        choice.append(marker, description);
        choice.addEventListener('click', () => choose(mission.id));
        audio.attachHoldToHear(choice, mission.summaryKey);
        choices.append(choice);
      }
      page.append(choices);
    }
    mount(page, world);
    if (world.id === 'robot-factory') {
      const reduced = prefs.reducedMotion || prefs.lowStressMode || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      dispose = workshop(scene, session, reduced, progress.completed, audio);
    }
  }

  const destination = adventures.find(w => w.id === options.initialWorld);
  if (destination) overview(destination);
  else map();
  return root;
}
