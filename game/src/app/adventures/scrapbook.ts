import { newPlaces, placeNames, placeDetails, type Place as ProjectId } from '../../worlds/valley/contract';
import { playableWorld } from '@content/worldAccess';
import { catalogue, t } from '@content/strings';
import { linkedExample } from '@core/evidence/transfer';
import type { AudioPromptService } from '@core/ports';
import type { EvidenceRecord, Profile, WorldSave } from '@core/types';
import { button, h, iconLabel, svgIcon } from '@ui/overlays/dom';
import { adventures } from '../../worlds';
import type { Adventure, WorldId } from '../../worlds/contract';
import hero from '../shell/art/hero-wide.webp';
import { avatarChip } from '../shell/avatar';
import type { JourneySession } from './session';

type Place = WorldId | 'little-acres' | ProjectId;
interface Picture {
  id: Place;
  name: string;
  colour: string;
  notes: string[];
  world?: Adventure;
  project?: ProjectId;
}

/** Memories are a view over what happened. No counter, attendance target
 * or unvisited spaces to fill. Old farms need no migration. */
function farmNotes(farm: WorldSave): string[] {
  const notes = [];
  if (farm.careMornings?.count || farm.animals.some(a => a.careDays) ||
    farm.dayState?.chores.some(c => c.status === 'done')) notes.push('worlds.farm.care');
  if (farm.eggStall && (farm.eggStall.stage !== 'signed' || farm.eggStall.ordersCollected)) notes.push('worlds.farm.egg');
  if (farm.picnic?.served || (farm.picnic?.round ?? 0) > 1) notes.push('worlds.farm.food');
  if (farm.totalsHistory.length) notes.push('worlds.farm.gate');
  return notes;
}

export function pictures(session: Pick<JourneySession, 'farm' | 'region'> & Partial<Pick<JourneySession, 'workshop' | 'railway' | 'project'>>) {
  const entries: Picture[] = [];
  const farm = session.farm;
  if (farm?.dayState) entries.push({
    id: 'little-acres', name: t('common.game.title'), colour: '#466332', notes: farmNotes(farm),
  });
  for (const world of adventures) {
    const region = session.region(world);
    const notes = world.missions.filter(m => region.visits[m.id]).map(m => m.nameKey);
    for(const key of Object.keys(region.visits)){
      if(key.startsWith('order-') && catalogue['work.'+key.slice(6)]) notes.push('work.'+key.slice(6));
    }
    if (world.id === 'robot-factory') {
      const robot = session.workshop?.();
      const yard = robot?.yard;
      if (robot?.garage?.length) notes.push('trail.memory.garage');
      if (yard?.border && Object.keys(yard.border).length) notes.push('trail.memory.beds');
      if (yard?.projects?.band.installed) notes.push('trail.memory.band');
      if (yard?.projects?.parade.installed) notes.push('trail.memory.parade');
      if (yard?.trail?.trip || yard?.trail?.helped?.length) notes.push('trail.memory.trail');
    }
    if (world.id === 'railway-island' && session.railway) {
      const rail = session.railway();
      if (Object.values(rail.delivered).some(n => n > 0)) notes.push('village.railMemory');
      else if (rail.trips) notes.push('village.rideMemory');
    }
    if (!notes.length && !region.completed && !region.active && !region.playDays) continue;
    entries.push({ id: world.id, name: t(world.nameKey), colour: world.colour, notes, world });
  }
  for(const id of newPlaces){
    const work=session.project?.(id);
    if(!work?.gifts)continue;
    entries.push({id,project:id,name:placeNames[id],colour:placeDetails[id][1],notes:['play.memory.'+id]});
  }
  return entries;
}

/** A pair of real tasks can be read back without any test-like judgment
 * of how they were done. A missing source simply leaves the story out. */
export function sharedIdeas(records: readonly EvidenceRecord[], keeper: string) {
  const own = records.filter(r => r.profileId === keeper);
  const bySeq = new Map(own.map(row => [row.seq, row]));
  const names = new Map<string, string>([['little-acres', t('common.game.title')]]);
  for (const a of adventures) names.set(a.id, t(a.nameKey));
  const pairs = [];
  for (const row of [...own].sort((a, b) => b.seq - a.seq)) {
    if (!row.task.probeSource) continue;
    const link = linkedExample(row, bySeq);
    if (!link) continue;
    const [first, second] = [link.source, row].map(record => {
      const question = record.task.question;
      const name = names.get(record.task.worldId ?? '');
      if (!question || !name || !catalogue[question.key]) return null;
      return { name, key: question.key, slots: question.slots };
    });
    if (!first || !second) continue;
    const fact = row.task.question!;
    const equation = row.task.constructId === 'count' ? t('worlds.counted', { amount: fact.answer })
      : fact.expression.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−') + ' = ' + fact.answer;
    pairs.push({ first, second, equation });
    if (pairs.length >= 3) break;
  }
  return pairs;
}

export function scrapbook(
  profile: Profile, session: JourneySession, audio: AudioPromptService, back: () => void, visit: (world?: Adventure | ProjectId) => void,
) {
  const page = h('div', 'journey-page journey-book');
  const head = h('header', 'journey-heading');
  const entries = pictures(session);
  const introduction = h('div', 'journey-brand');
  const words = h('div');
  words.append(h('h1', '', t('worlds.album', { keeper: profile.displayName })),
    h('p', '', t(entries.length ? 'worlds.pages' : 'worlds.blank')));
  introduction.append(avatarChip(profile.avatarSeed, 56, profile.keeperLook), words);
  head.append(introduction, button({ key: 'worlds.map', audio, kind: 'quiet', onPress: back }));
  const album = h('div', 'journey-album');
  const alert = h('p', 'journey-problem');
  alert.setAttribute('role', 'alert');
  page.append(head, alert);
  const toggles = new Map<Place, HTMLButtonElement>();
  const refresh = () => {
    for (const [key, btn] of toggles) btn.setAttribute('aria-pressed', String(session.cover() === key));
  };
  let saving = false;
  async function choose(id: Place) {
    if (saving) return;
    saving = true;
    alert.textContent = '';
    try {
      await session.favourite(session.cover() === id ? undefined : id);
      refresh();
    } catch { alert.textContent = t('worlds.failed'); }
    finally { saving = false; }
  }
  if (!entries.length) {
    const start = h('section', 'journey-empty');
    start.append(svgIcon('book', 76),
      button({ key: 'worlds.choose', audio, kind: 'primary', onPress: back }));
    page.append(start);
  }
  for (const { id, name, colour, notes, world, project } of entries) {
    const sheet = h('article', 'journey-print');
    sheet.dataset.picture = id;
    sheet.style.setProperty('--ink', colour);
    const art = h('div', 'journey-landscape');
    art.setAttribute('aria-hidden', 'true');
    if(project){
      art.classList.add('journey-emblem');
      art.append(svgIcon(placeDetails[project][0],62));
    } else if (world) {
      const region = session.region(world);
      art.innerHTML = world.postcard(region.completed, false, region.visits);
      art.querySelector('svg')?.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    } else {
      const img = h('img');
      img.src = hero;
      img.alt = '';
      art.append(img);
    }
    const list = h('ul', 'journey-cuttings');
    if (!notes.length) list.append(h('li', '', t('worlds.visit', { place: name })));
    for (const key of notes) {
      const item = h('li', '', t(key));
      audio.attachHoldToHear(item, key);
      list.append(item);
    }
    const actions = h('div', 'journey-book-actions');
    const heart = button({ key: 'worlds.favourite', audio, kind: 'quiet', onPress: () => void choose(id) });
    heart.setAttribute('aria-label', t('worlds.heart', { world: name }));
    toggles.set(id, heart);
    const go = button({ key: 'worlds.view', audio, kind: 'secondary', onPress: () => visit(project ?? world) });
    go.setAttribute('aria-label', t('worlds.open', { world: name }));
    if (playableWorld(id)) actions.append(heart, go);
    else actions.append(h('small', 'journey-badge', t('worlds.soon')));
    sheet.append(art, h('h2', '', name), list, actions);
    album.append(sheet);
  }
  page.append(album);
  refresh();
  const ideas = sharedIdeas(session.recent(), profile.profileId);
  if (ideas.length) {
    const section = h('section', 'journey-echoes');
    section.append(h('h2', '', t('worlds.echo')));
    for (const { first, second, equation } of ideas) {
      const pair = h('details', 'journey-echo');
      pair.append(h('summary', '', t('worlds.pair', { from: first.name, to: second.name })));
      for (const item of [first, second]) pair.append(h('h3', '', item.name),
        iconLabel({ key: item.key, slots: item.slots, audio, tag: 'p' }));
      pair.append(h('strong', '', equation));
      section.append(pair);
    }
    page.append(section);
  }
  return page;
}
