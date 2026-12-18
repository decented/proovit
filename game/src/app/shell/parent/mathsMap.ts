import { atoms, multAtomId } from '@content/atoms';
import { t } from '@content/strings';
import { bondPairs, isPracticeSet, practiceTableOrder, type PracticeSet } from '@core/scheduler/tablePractice';
import { parseFactOperands } from '@core/generator/authoring';
import { deliveredFact, matchesRequestedFact } from '@core/generator/deliveredFact';
import { isRetiredAtom } from '@core/curriculum/tableLadder';
import type { EvidenceRecord, Profile } from '@core/types';
import { h } from '@ui/overlays/dom';
import { renderPracticeReference, renderCurriculumReference, referencesForAtom } from './curriculumReference';
import { activityWorld } from './worldPractice';
import { describeOutcome, isDerivation, observedOutcome, observedQuestion, printNote } from './weeklyNote';

const byId = new Map(atoms.map(atom => [atom.id, atom]));
const years = [...new Set(atoms.map(atom => atom.curriculumTags?.englandYear)
  .filter((year): year is number => year !== undefined))].sort((a, b) => a - b);
const domains = [...new Set(atoms.map(atom => atom.domain))];
const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

interface Observation {
  world?: string;
  question: string;
  description: string;
  timestamp: number;
  seq: number;
}

type Stamp = Pick<Observation, 'timestamp' | 'seq'>;
interface Exposure extends Stamp {
  instance: string;
  completed: boolean;
  independent: boolean;
}

function newer(next: Stamp, last?: Stamp): boolean {
  return !last || next.timestamp > last.timestamp || (next.timestamp === last.timestamp && next.seq > last.seq);
}

export async function readMathsMap(
  records: AsyncIterable<EvidenceRecord> | Iterable<EvidenceRecord>, profileId: string, now: number,
): Promise<Map<string, Observation>> {
  const latest = new Map<string, Observation>();
  // Only the last two presentations of each fact are needed. Interrupted
  // and declined questions count as exposures when checking the gap.
  const exposures = new Map<string, {last: Exposure; previous?: Exposure}>();
  for await (const record of records) {
    if (record.profileId !== profileId || record.timestamp > now) continue;
    const question = observedQuestion(record);
    if (!question) continue;
    const outcome = observedOutcome(record, question.answer);
    const completed = record.response.completionState === 'completed';
    const observation = {
      question: question.text,
      world: activityWorld(record),
      description: describeOutcome(record, outcome, question.label),
      timestamp: record.timestamp, seq: record.seq,
    };
    const asked = {
      canonicalExpression: question.expression, canonicalAnswer: question.answer,
      unknownSlot: record.task.unknownSlot, divisionSemantics: record.task.divisionSemantics,
    };
    const strategy = isDerivation(record);
    const actual = strategy ? null : deliveredFact(asked, record.task.atomIds[0] ?? '');
    const ids = new Set<string>();
    if (actual) ids.add(actual);
    // A farm addition or missing-part question can also exhibit a registered
    // bond, regardless of which skill the scheduler had requested.
    const bond = strategy ? null : deliveredFact(asked, 'bonds.');
    if (bond?.startsWith('bonds.')) ids.add(bond);
    for (const id of record.task.atomIds) {
      // A historical task can name a scheduled fact that the selected question never asked.
      if (matchesRequestedFact(asked, id)) ids.add(id);
    }
    for (const id of ids) {
      // The unit facts are not the farm's maths (N-60): an old record of one
      // is never shown as that fact's example.
      if (!byId.has(id) || isRetiredAtom(id)) continue;
      if (completed && newer(observation, latest.get(id))) latest.set(id, observation);
      if (!parseFactOperands(id)) continue;
      const seen: Exposure = {timestamp: record.timestamp, seq: record.seq, instance:record.task.instanceId,
        completed, independent:outcome === 'pieces' || outcome === 'direct'};
      const pair = exposures.get(id);
      if (!pair || newer(seen, pair.last)) exposures.set(id, {last:seen, previous:pair?.last});
      else if (seen.seq !== pair.last.seq && newer(seen, pair.previous)) pair.previous = seen;
    }
  }
  for (const [id, {last, previous}] of exposures) {
    if (!previous?.completed || !last.completed || !last.independent || previous.seq >= last.seq ||
        previous.instance === last.instance) continue;
    const days = Math.floor((last.timestamp - previous.timestamp) / 86_400_000);
    const entry = latest.get(id);
    if (entry && days >= 7) latest.set(id, {...entry, description:entry.description +
      ' The previous recorded question on this fact was ' + days + ' days earlier.'});
  }
  return latest;
}

function selector(label: string, options: [string, string][]) {
  const container = h('label', 'la-map-select', label);
  const select = h('select');
  for (const [value, name] of options) select.add(new Option(name, value));
  container.append(select);
  return { container, select };
}

function renderFactTable(set: PracticeSet, latest: ReadonlyMap<string, Observation>) {
  const section = h('section', 'la-stack');
  const facts = h('table');
  const isTable = typeof set === 'number';
  const caption = isTable ? 'Practice with the ' + set + ' times table' : 'Number bonds to ' + set.slice(6);
  facts.append(h('caption', undefined, caption));
  const header = facts.createTHead().insertRow();
  for (const title of isTable ? ['Multiplication', 'Division'] : ['Number pair', 'Latest question']) {
    const th = h('th', undefined, title);
    th.scope = 'col';
    header.append(th);
  }
  const rows = facts.createTBody();
  const unseen = 'No question recorded yet.';
  const outcome = (r: Observation) => date.format(r.timestamp) + ' · ' + (r.world ? r.world + ' · ' : '') + r.description;
  if (isTable) {
    section.append(h('p', 'la-quiet-line', 'Multiplication includes either order of the factors. Division has its own record. The table covers all years.'));
    for (let i = 2; i <= 12; i++) { // no 1× row: never practised
      const row = rows.insertRow();
      const product = i * set;
      for (const [id, expression] of [[multAtomId(i, set), i + ' × ' + set], ['div.fact.' + product + 'by' + set, product + ' ÷ ' + set]] as const) {
        const record = latest.get(id);
        row.insertCell().append(h('strong', undefined, expression), h('small', undefined, record ? outcome(record) : unseen));
      }
    }
  } else {
    section.append(h('p', 'la-quiet-line', 'Each pair shows the question your keeper met, including jobs where they found the missing part.'));
    for (const pair of bondPairs(set)) {
      const row = rows.insertRow();
      row.insertCell().append(h('strong', undefined, pair.a + ' + ' + pair.b));
      const record = latest.get(pair.id);
      const example = row.insertCell();
      if (record) example.append(h('span', undefined, record.question), h('small', undefined, outcome(record)));
      else example.textContent = unseen;
    }
  }
  section.append(facts, renderPracticeReference(set));
  return section;
}

export function practiceOptions(): [string, string][] {
  // In the order the tables open, and no 1 times table (progression slice 1).
  const options = practiceTableOrder.map((n): [string, string] => [String(n), n + ' times table']);
  for (const total of [5, 10, 20]) options.push(['bonds-' + total, 'Number bonds to ' + total]);
  return options;
}

export interface TablePracticeSetting {
  read(profileId: string): Promise<PracticeSet | null>;
  write(profileId: string, table: PracticeSet | null): Promise<void>;
}

export function createMathsMap(
  child: Profile, records: (profileId: string) => AsyncIterable<EvidenceRecord>, now: () => number,
  practice?: TablePracticeSetting,
): HTMLDetailsElement {
  const details = h('details', 'la-panel la-maths-map');
  const summary = h('summary', undefined, 'Maths coverage');
  const body = h('div', 'la-stack');
  details.append(summary, body);
  let loading = false;
  let loaded = false;

  async function openMap() {
    if (loaded || loading || !details.open) return;
    loading = true;
    const status = h('p', undefined, 'Reading this keeper’s practice…');
    status.setAttribute('role', 'status');
    body.replaceChildren(status);
    try {
      const [latest, saved] = await Promise.all([
        readMathsMap(records(child.profileId), child.profileId, now()), practice?.read(child.profileId),
      ]);
      let activeTable = isPracticeSet(saved) ? saved : null;
      const year = selector('Curriculum reference', [['all', 'All years'], ...years.map((y): [string, string] => [String(y), 'England Year ' + y])]);
      const table = selector('Times table or number bonds', practiceOptions());
      function selection(): PracticeSet {
        const value = table.select.value;
        return isPracticeSet(value) ? value : Number(value);
      }
      table.select.value = String(activeTable ?? 2);
      const controls = h('div', 'la-map-controls');
      controls.append(year.container, table.container);
      const settings = h('div', 'la-stack');
      if (practice) {
        const active = h('p');
        active.setAttribute('role', 'status');
        const choose = h('button', 'la-btn la-btn--secondary');
        const updateChoice = () => { choose.textContent = typeof selection() === 'number' ? 'Practise this table on the farm' : 'Practise these number bonds on the farm'; };
        table.select.addEventListener('change', updateChoice);
        updateChoice();
        const stop = h('button', 'la-btn la-btn--quiet', 'Clear table practice');
        choose.type = stop.type = 'button';
        function showSetting() {
          active.textContent = activeTable === null
            ? child.displayName + ' follows the farm’s usual practice.'
            : child.displayName + ' is practising ' + (typeof activeTable === 'number'
              ? 'the ' + activeTable + ' times table.' : 'number bonds to ' + activeTable.slice(6) + '.');
          stop.textContent = typeof activeTable === 'number' ? 'Clear table practice' : 'Clear number bond practice';
          stop.hidden = activeTable === null;
        }
        async function saveSetting(value: PracticeSet | null) {
          choose.disabled = stop.disabled = true;
          try {
            await practice!.write(child.profileId, value);
            activeTable = value;
            showSetting();
          } catch {
            active.textContent = 'Could not save this choice. Try again in the main game tab.';
          } finally {
            choose.disabled = stop.disabled = false;
          }
        }
        choose.onclick = () => void saveSetting(selection());
        stop.onclick = () => void saveSetting(null);
        showSetting();
        const actions = h('div','la-row');
        actions.append(choose, stop);
        settings.append(active, actions, h('p', 'la-quiet-line', 'Up to three morning jobs and suitable activities in other worlds use this choice, with ordinary jobs in between. Choose “Not today” on a focused job to rest this practice for the farm day.'));
      }
      const article = h('article', 'la-stack');
      const print = h('button', 'la-btn la-btn--secondary', 'Print this maths map');
      print.type = 'button';
      print.onclick = () => printNote(article);
      function render() {
        const selectedYear = year.select.value;
        article.replaceChildren(h('h3', undefined, child.displayName + '’s maths map'));
        article.append(h('h4', undefined, selectedYear === 'all' ? 'Maths across worlds' : 'England Year ' + selectedYear + ' across worlds'));
        article.append(h('p', 'la-quiet-line', 'Year labels group the activities across all worlds. Each example shows the latest completed question saved on this device for that area.'));
        const areas = h('dl', 'la-map-areas');
        const mapped = atoms.filter(atom => referencesForAtom(atom.id)
          .some(ref => selectedYear === 'all' || ref.year === Number(selectedYear)));
        for (const domain of domains) {
          const group = mapped.filter(atom => atom.domain === domain);
          if (!group.length) continue;
          let last: Observation | undefined;
          for (const atom of group) {
            const entry = latest.get(atom.id);
            if (entry && newer(entry, last)) last = entry;
          }
          areas.append(h('dt', undefined, t('parent.domain.' + domain)),
            h('dd', undefined, last ? date.format(last.timestamp) + ' · ' + (last.world ? last.world + ' · ' : '') + last.question + ' ' + last.description : 'No question recorded yet.'));
        }
        article.append(areas, renderFactTable(selection(), latest), renderCurriculumReference(selectedYear));

      }
      year.select.onchange = table.select.onchange = render;
      render();
      body.replaceChildren(controls, settings, article, print);
      loaded = true;
    } catch {
      const retry = h('button', 'la-btn la-btn--secondary', 'Try loading the maths map again');
      retry.type = 'button';
      retry.onclick = () => void openMap();
      status.textContent = 'The practice record could not be read.';
      body.append(retry);
    } finally {
      loading = false;
    }
  }
  details.ontoggle = () => void openMap();
  return details;
}
