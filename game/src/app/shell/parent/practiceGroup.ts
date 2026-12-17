import type { EvidenceRecord, Profile } from '@core/types';
import { createKeeperProfile } from '../defaults';
import { h } from '@ui/overlays/dom';
import { renderPracticeReference } from './curriculumReference';
import { practiceOptions, readMathsMap } from './mathsMap';
import { isPracticeSet, practiceFacts, type PracticeSet } from '@core/scheduler/tablePractice';
import { weeklyObservations, printNote, weekStart } from './weeklyNote';

export type GroupFocus = 'ten' | 'groups' | PracticeSet;
export interface PracticeGroup {
  keeperIds: string[];
  focus: GroupFocus;
  until: number;
}

export function activeFocus(group: PracticeGroup | null, id: string, now: number): GroupFocus | null {
  return group && group.until > now && group.keeperIds.includes(id) ? group.focus : null;
}

export function createPracticeGroup(deps: {
  profiles(): Promise<readonly Profile[]>;
  read(): Promise<PracticeGroup | null>;
  write(group: PracticeGroup, keepers: Profile[]): Promise<void>;
  records(id: string): Promise<EvidenceRecord[]>;
  now(): number;
}): HTMLElement {
  const details = h('details', 'la-panel');
  const body = h('div', 'la-stack');
  details.append(h('summary', undefined, 'Co-op and school group on this device'), body);
  let version = 0;
  async function render() {
    const current = ++version;
    body.replaceChildren();
    const [profiles, group] = await Promise.all([deps.profiles(), deps.read()]);
    if (version !== current || !details.open) return;
    const form = h('form', 'la-stack');
    const roster = h('fieldset', 'la-stack');
    roster.append(h('legend', undefined, 'Keepers in this group'));
    const chosen = new Set<string>();
    for (const profile of profiles) {
      const label = h('label', 'la-row');
      const check = h('input');
      check.type = 'checkbox';
      check.checked = group?.keeperIds.includes(profile.profileId) ?? false;
      if (check.checked) chosen.add(profile.profileId);
      check.onchange = () => {
        if (check.checked) chosen.add(profile.profileId);
        else chosen.delete(profile.profileId);
      };
      label.append(check, document.createTextNode(profile.displayName));
      roster.append(label);
    }
    const addKeepers = h('label', 'la-stack', 'New keeper aliases, one per line');
    const aliases = h('textarea', 'la-input');
    aliases.rows = 2;
    addKeepers.append(aliases);
    const focusLabel = h('label', 'la-stack', 'Seven-day practice focus');
    const select = h('select', 'la-input');
    const focusOptions: [string,string][] = [
      ['ten', 'Making ten'],
      ['groups', 'Equal groups of four'], ...practiceOptions(),
    ];
    for (const [value, label] of focusOptions) {
      const option = h('option', undefined, label);
      option.value = value!;
      select.append(option);
    }
    select.value = String(group?.focus ?? 'ten');
    focusLabel.append(select);
    const submit = h('button', 'la-btn la-btn--secondary', 'Save group and focus');
    submit.type = 'submit';
    const status = h('p');
    status.setAttribute('role', 'status');
    form.append(
      roster,
      addKeepers,
      focusLabel,
      h(
        'p',
        'la-quiet-line',
        'The first suitable job in each new farm morning uses this focus for seven days. Clear a keeper’s tick to remove them from the group and keep their farm.',
      ),
      submit,
      status,
    );
    body.append(form);
    form.onsubmit = async (e) => {
      e.preventDefault();
      submit.disabled = true;
      try {
        const until = new Date(deps.now());
        until.setDate(until.getDate() + 7);
        const names = aliases.value
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);
        const taken = new Set(profiles.map((p) => p.displayName.toLocaleLowerCase('en-GB')));
        const keepers: Profile[] = [];
        for (const name of names) {
          const key = name.toLocaleLowerCase('en-GB');
          if (name.length > 24 || taken.has(key)) {
            status.textContent =
              'Use a distinct alias of up to 24 characters for each new keeper. Tick existing keepers above.';
            submit.disabled = false;
            return;
          }
          taken.add(key);
          keepers.push(createKeeperProfile(name, name + '’s farm', deps.now()));
        }
        await deps.write(
          {
            keeperIds: [...chosen, ...keepers.map((p) => p.profileId)],
            focus: isPracticeSet(Number(select.value)) ? Number(select.value) : select.value as GroupFocus,
            until: until.getTime(),
          },
          keepers,
        );
        await render();
      } catch {
        status.textContent = 'Could not save the group. Please try once more.';
        submit.disabled = false;
      }
    };
    const members = profiles.filter((p) => group?.keeperIds.includes(p.profileId));
    if (!group || !members.length) return;
    const now = deps.now();
    const report = h('article', 'la-stack');
    report.append(
      h('h3', undefined, 'Group practice note'),
      h(
        'p',
        undefined,
        new Date(now).toLocaleDateString('en-GB') +
          ' · Focus: ' +
          (focusOptions.find(([id]) => id === String(group.focus))?.[1] ?? '') +
          ' · Through ' +
          new Date(group.until).toLocaleDateString('en-GB'),
      ),
    );
    const list = h('ul');
    for (const p of members) {
      const rows = await deps.records(p.profileId);
      const observations = weeklyObservations(rows, p.profileId, now);
      let focusExample;
      if (isPracticeSet(group.focus)) {
        const since = weekStart(now);
        const mapped = await readMathsMap(rows.filter(r => r.timestamp >= since), p.profileId, now);
        const facts = new Set(practiceFacts(group.focus));
        const matching = [...mapped].filter(([id]) => facts.has(id));
        matching.sort(([,a], [,b]) => b.timestamp - a.timestamp || b.seq - a.seq);
        focusExample = matching[0]?.[1];
      } else focusExample = observations.focusExamples.get(group.focus);
      const observation = focusExample ?? observations.examples[0];
      const familySeen = !!focusExample;
      const finish =
        typeof group.focus === 'number' ? 'Draw three rows of ' + group.focus + ' seats. Ask how many people can sit down.'
          : group.focus.startsWith('bonds-') ? 'Set out ' + group.focus.slice(6) + ' counters. Hide some and ask how many are missing.'
          : group.focus === 'ten' ? 'Lay eight spoons in ten places and ask how many are missing.'
          : 'Share twelve counters between tables of four and ask how many tables are full.';
      list.append(
        h(
          'li',
          undefined,
          p.displayName +
            ' · ' +
            (!familySeen && observation ? 'No completed example of this focus this week. In another job, ' : '') +
            (observation
              ? observation.question + ' ' + observation.description
              : 'No readable completed job this week.') +
            (familySeen ? ' Next activity: ' : ' Try the focus together: ') +
            finish,
        ),
      );
    }
    const practiceSet = group.focus === 'ten' ? 'bonds-10' : group.focus === 'groups' ? 4 : group.focus;
    report.append(list, renderPracticeReference(practiceSet));
    const print = h('button', 'la-btn la-btn--secondary', 'Print group note');
    print.onclick = () => printNote(report);
    if (version === current && details.open) body.append(report, print);
  }
  details.ontoggle = () => {
    if (!details.open) {
      version++;
      body.replaceChildren();
      return;
    }
    void render().catch(() => {
      body.textContent = 'Could not load this group. Reopen it to retry.';
    });
  };
  return details;
}
