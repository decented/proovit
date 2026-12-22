import {cameraKeeper} from '../../worlds/playCamera';
import { newPlaces, placeDetails, type Place, type PlaceGame } from '../../worlds/valley/contract';
import { supplies, villageBunting, villagePattern, villageView } from '@core/session/village';
import { workOrders } from './workOrders';
import { trainPlay } from './trainPlay';
import { drivePlay } from './drivePlay';
import type { PlayControls } from './scenePlay';
import { square } from './village';
import { railway } from './railway';
import type { Stop } from '@core/session/railway';
import { WebAudioCues } from '../audio/cues';
import { countryside, playableWorld } from '@content/worldAccess';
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
import { activityCollection } from './activityCollection';
import type { ActivityCardId } from './activityCards';
import './styles.css';

interface MapOptions extends Omit<JourneyDeps, 'worlds'> {
  audio: AudioPromptService;
  initialWorld?: string;
  homeFrom?: Stop | Place;
  prepareKeeper?: () => Promise<void>;
  pickKeeper?: (destination?: string) => void;
  onBack(): void;
  onFarm(): void;
  onSettings(): void;
  onParent(): void;
}

export async function adventureMap(options: MapOptions) {
  const { profile, audio, clock } = options;
  const prefs = profile.settings;
  const reduced = prefs.reducedMotion || prefs.lowStressMode || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const session = await createJourneySession({ ...options, worlds: adventures });
  const root = h('section', 'journey');
  cameraKeeper(root,profile.profileId);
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

  let prepareKeeper = options.prepareKeeper;
  const guestCards = new Set<ActivityCardId>();
  const newCards = new Set<ActivityCardId>();
  const hasKeeper = () => !prepareKeeper && !options.pickKeeper;

  async function awardActivities() {
    if (!hasKeeper()) return;
    await session.flush();
    const collected = session.collectedActivities();
    const earned = session.activityMilestones().filter(id => !collected.includes(id));
    if (!earned.length) return;
    try {
      await session.collectActivities(earned);
      for (const id of earned) newCards.add(id);
    } catch { /* The next visit can recover an unsaved discovery. */ }
  }

  function activitiesButton() {
    const awards = awardActivities();
    const trigger = button({ key: 'activities.open', audio, kind: 'quiet', className: 'activity-trigger', onPress: () => {
      if (moving) return;
      moving = true;
      void awards.then(() => {
        const keeper = hasKeeper();
        const page = activityCollection({
          audio, keeper: keeper ? profile.displayName : undefined,
          collected: () => keeper ? session.collectedActivities() : [...guestCards],
          newCards: new Set(newCards),
          discover: async id => {
            if (keeper) await session.collectActivities([id]);
            else guestCards.add(id);
          },
          back: map,
        });
        newCards.clear();
        mount(page);
      });
    }});
    void awards.then(() => {
      if (newCards.size && root.contains(trigger)) {
        trigger.classList.add('is-new');
        trigger.querySelector('.la-btn__label')!.textContent = t('activities.new');
      }
    });
    return trigger;
  }

  function start(destination: string | undefined, open: () => void) {
    if (moving) return;
    if (options.pickKeeper) return void exit(() => options.pickKeeper!(destination));
    if (!prepareKeeper) return open();
    moving = true;
    void prepareKeeper().then(() => {
      prepareKeeper = undefined;
      moving = false;
      open();
    }, () => {
      moving = false;
      list();
      const error = h('p', 'journey-problem', t('worlds.failed'));
      error.setAttribute('role', 'alert');
      root.prepend(error);
    });
  }

  function travel(stop: Stop) {
    if (moving) return;
    if (stop === 'farm') return void exit(options.onFarm);
    if (stop === 'village') return village();
    overview(adventures.find(world => world.id === (stop === 'factory' ? 'robot-factory' : 'railway-island'))!);
  }

  function writer<T extends unknown[]>(error:HTMLElement, persist:(...values:T)=>Promise<void>) {
    let revision = 0;
    function save(...next:T) {
      const current = ++revision;
      void persist(...next).then(() => {
        if (revision === current) error.replaceChildren();
      }, () => {
        if (revision === current) error.replaceChildren(t('worlds.failed'), quiet('worlds.retry', () => save(...next)));
      });
    }
    return save;
  }

  function village() {
    if (!playableWorld('village')) return map();
    const page = h('div','potter vs-page');
    const header = h('header','valley-bar vs-header');
    const back = quiet('play.zoomOut', () => zoomOut('village'));
    header.append(title('village.name'), back,quiet('station.village',()=>void openStation('village')));
    const error = h('div','journey-problem');
    error.setAttribute('role','alert');
    page.append(header,error);
    mount(page);
    dispose = square(page,session,audio,reduced,travel,writer(error,session.saveVillage), () => {
      back.replaceWith(quiet('worlds.map', list));
    });
  }

  let useList = options.initialWorld === 'catalogue';
  let homeFrom = options.homeFrom;
  function zoomOut(stop: Stop | Place) {
    if (moving) return;
    moving = true;
    // A project can return through the original railway or village before
    // the last queued change is durable. Finish it before showing the map.
    root.inert = true;
    void session.flush().finally(() => {
      root.inert = false;
      moving = false;
      useList = false;
      homeFrom = stop;
      map();
    });
  }
  async function openStation(place:Stop, station?:string) {
    const page = h('section');
    mount(page);
    let gone = false;
    dispose=()=>{gone=true};
    const back=()=>travel(place);
    try {
      const [{playPlace},{visitStation},{stationBriefs}] = await Promise.all([
        import('../../worlds/valley/player'),import('../../worlds/valley/visiting'),import('./stationBriefs')
      ]);
      const briefs=await stationBriefs(place);
      if(gone)return;
      dispose=playPlace(page,place,visitStation(place,briefs,back,station),session,profile.keeperLook,reduced,()=>zoomOut(place));
    } catch(e) {
      console.error(e);
      if(!gone)page.replaceChildren(h('p','journey-problem',t('worlds.failed')),quiet('common.action.back',back));
    }
  }
  async function openProject(id: Place) {
    const games: Record<Place, () => Promise<PlaceGame>> = {
      'builders-yard': async () => (await import('../../worlds/valley/bay')).createBay,
      wildwood: async () => (await import('../../worlds/valley/wood')).createWood,
      'power-planet': async () => (await import('../../worlds/valley/power')).createPower,
      'moon-base': async () => (await import('../../worlds/valley/moon')).createMoon,
    };
    const page = h('section');
    mount(page);
    let gone = false;
    dispose = () => { gone = true; };
    try {
      const [{playPlace}, game] = await Promise.all([import('../../worlds/valley/player'), games[id]()]);
      if (!gone) dispose = playPlace(page,id,game,session,profile.keeperLook,reduced,()=>zoomOut(id));
    } catch (error) {
      console.error(error);
      if (!gone) page.replaceChildren(h('p','journey-problem',t('worlds.failed')),quiet('play.zoomOut',map));
    }
  }
  function map() {
    if (useList || !playableWorld('village')) return list();
    const page=h('section','potter');
    const land=h('div','potter-land');
    const header=h('header','valley-bar');
    header.append(quiet('worlds.keepers',()=>void exit(options.onBack)),title('play.home'),
      activitiesButton(), quiet('worlds.choose',()=>{useList=true;list();}));
    const hint = h('p', 'valley-hint', t('play.visit'));
    if (!prepareKeeper && !options.pickKeeper) {
      hint.prepend(h('strong', 'valley-keeper', t('worlds.keeper', { keeper: profile.displayName }) + ' · '));
    }
    page.append(land,header,hint);
    mount(page);
    const train=session.railway();
    const delivered=villageView(session.village(),supplies(session.farm,session.workshop(),train.delivered,session.group?.shelf));
    let gone=false, view:ReturnType<typeof import('../../worlds/countryside/land').openLand>|undefined;
    dispose=()=>{gone=true;view?.destroy();};
    void import('../../worlds/countryside/land').then(({openLand})=>{
      if(gone)return;
      const gifts=Object.fromEntries(newPlaces.map(id=>[id,session.project(id).gifts]));
      const home={home:true,gifts,homeFrom,bunting:villageBunting(session.village()),pattern:villagePattern(session.village()),focus:'map' as const,at:train.at,heading:train.heading,delivered,colour:train.colour,green:train.green,cargo:train.cargo?.kind};
      homeFrom = undefined;
      const ids: Record<Stop, string> = { farm: 'little-acres', depot: 'railway-island', factory: 'robot-factory', village: 'village' };
      view=openLand(land,home,reduced,stop => {
        if (!gone) start(ids[stop], () => travel(stop));
      },()=>{},undefined,undefined,undefined,countryside ? id => {
        if(!gone) start(id,()=>void openProject(id));
      } : undefined);
    }).catch(()=>{if(!gone){useList=true;list();}});
  }

  function list() {
    const page = h('div', 'journey-page journey-atlas');
    const head = h('header', 'journey-heading');
    const brand = h('div', 'journey-brand');
    const compass = svgIcon('compass', 42);
    const text = h('div');
    text.append(title('worlds.choose'), h('p', '', t('worlds.keeper', { keeper: profile.displayName })));
    brand.append(compass, text);
    if (playableWorld('village')) {
      const hub = quiet('village.name', () => start('village', village));
      hub.dataset.hub = 'village';
      head.append(brand,hub,quiet('play.home',()=>{useList=false;map();}));
    } else head.append(brand);
    head.append(quiet('worlds.keepers', () => void exit(options.onBack)), activitiesButton());
    const cards = h('div', 'journey-cards' + (prefs.textScale > 1 ? ' is-large' : ''));
    const { farm } = session;
    const local = postcard('little-acres', 'common.game.title', t(farm ? 'worlds.farmDay' : 'worlds.farm',
      { farm: profile.farmName, day: farm ? farmDayForVisit(farm, clock.nowUtcMs()) : 1 }),
      () => start('little-acres', () => void exit(options.onFarm)));
    const picture = h('img');
    picture.src = hero;
    picture.alt = '';
    local.art.append(picture);
    cards.append(local.tile);
    if (countryside) for (const id of newPlaces) {
      const [symbol,colour,description] = placeDetails[id];
      const card = postcard(id, 'play.' + id,description,() => start(id, () => void openProject(id)));
      card.tile.dataset.place = id;
      card.tile.style.setProperty('--ink',colour);
      card.art.classList.add('journey-emblem');
      card.art.append(svgIcon(symbol,62));
      cards.append(card.tile);
    }
    for (const world of adventures) {
      if (world.id === 'monster-hotel') continue;
      if (!playableWorld(world.id)) {
        if (countryside) continue;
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
      const card = postcard(world.id, world.nameKey, copy, () => start(world.id, () => overview(world)));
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
      quiet('worlds.book', () => start(undefined, () => mount(scrapbook(profile, session, audio, map, world => {
        if (typeof world==='string') void openProject(world);
        else if (world) overview(world);
        else void exit(options.onFarm);
      })))),
      quiet('shell.lobby.settings', () => start(undefined, () => void exit(options.onSettings))),
      quiet('shell.lobby.parentArea', () => void exit(options.onParent)),
    );
    page.append(head, cards);
    if (session.group?.shelf) page.append(coop(session, options.saveStore, profile.profileId, audio));
    page.append(toolbar);
    mount(page);
  }

  function overview(world: Adventure, success?: Mission, tools = false) {
    if (!playableWorld(world.id)) return map();
    const page = h('div', 'journey-page journey-overview');
    const progress = session.region(world);
    const head = h('header', 'journey-heading');
    const welcome = h('div');
    const line = h('p', success ? 'journey-success' : '', t(success?.successKey ?? world.introKey));
    line.setAttribute('role', 'status');
    welcome.append(title(world.nameKey), line);
    head.append(welcome);
    if (tools) head.append(quiet(world.id === 'robot-factory' ? 'play.drive' : 'play.rail',()=>overview(world)));
    if (world.id === 'robot-factory' || world.id === 'railway-island') head.append(quiet('village.name',village));
    head.append(quiet('worlds.map', map));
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
          onBack: () => overview(world, undefined, tools), onDone: () => overview(world, question.mission, tools),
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
    if (!tools && (world.id === 'robot-factory' || world.id === 'railway-island')) {
      const stage=h('div','journey-scene potter');
      stage.setAttribute('aria-label',t(world.nameKey));
      stage.setAttribute('role','region');
      stage.tabIndex=-1;
      stage.append(error);
      mount(stage,world);
      stage.focus({preventScroll:true});
      const orders = workOrders(stage,world,{audio,clock,prefs,session});
      const opts:PlayControls={audio,reduced,choose,order:orders.open,
        projects:station=>void openStation(world.id==='robot-factory'?'factory':'depot',station),
        tools:()=>overview(world,undefined,true),map:countryside ? () => zoomOut(world.id === 'robot-factory' ? 'factory' : 'depot') : map,village,
        farm:()=>travel('farm'),factory:()=>travel('factory')};
      if(world.id==='railway-island'){
        const leave = trainPlay(stage,opts,session.railway(),writer(error,session.saveRailway));
        dispose=()=>{orders.close();leave();};
        return;
      }
      const cues=new WebAudioCues();
      cues.setPreferences(prefs);
      cues.attachUnlock(stage);
      const leave=drivePlay(stage,opts,session.workshop(),writer(error,session.saveWorkshop),()=>cues.animal('bot.chime'));
      dispose=()=>{orders.close();leave();cues.dispose();};
      return;
    }
    const scene = world.id === 'railway-island' ? h('section', 'rail-play') : world.scene({ progress, prefs, audio, open: choose });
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
      scene.inert = world.id !== 'robot-factory' && world.id !== 'railway-island';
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
    if (world.id === 'railway-island') {
      const orders = workOrders(page, world, { audio, clock, prefs, session });
      const leave = railway(scene, session.railway(), writer(error, session.saveRailway), reduced, audio, travel, orders.open);
      dispose = () => { orders.close(); leave(); };
    }
    if (world.id === 'robot-factory') {
      const cues = new WebAudioCues();
      cues.setPreferences(prefs);
      cues.attachUnlock(scene);
      const leave=workshop(scene,session,reduced,progress.completed,audio,choose,
        { railwayParts: session.railway().delivered.parts > 0, pending: pending?.mission.nameKey, blocked: !!progress.active && !pending,
          sound: instrument => cues.animal('bot.' + instrument) });
      dispose=()=>{leave();cues.dispose();};
    }
  }

  const destination = adventures.find(w => w.id === options.initialWorld);
  if (countryside && options.initialWorld==='farm-projects') void openStation('farm');
  else if (countryside && newPlaces.some(id=>id===options.initialWorld)) void openProject(options.initialWorld as Place);
  else if (options.initialWorld === 'village') village();
  else if (destination) overview(destination);
  else map();
  return root;
}
