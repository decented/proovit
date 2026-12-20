import { newId } from '@app/ids';
import { t } from '@content/strings';
import {
  assignGroup, registerNameKey, registerNameLimit, removeGroup,
  type GroupFocus, type NamedPracticeGroup, type PracticeRegister,
} from '@core/scheduler/groupFocus';
import type { Profile } from '@core/types';
import { h } from '@ui/overlays/dom';
import { createKeeperProfile } from '../defaults';
import { practiceOptions } from './mathsMap';

export function focusChoices(): [GroupFocus, string][] {
  return [
    ['ten', t('parent.register.ten')],
    ['groups', t('parent.register.groups')],
    ...practiceOptions().map(([value, label]): [GroupFocus, string] =>
      [value.startsWith('bonds-') ? value as GroupFocus : Number(value), label]),
  ];
}

export function control(label: string, kind: 'secondary' | 'quiet' = 'secondary') {
  const button = h('button', 'la-btn la-btn--' + kind, t('parent.register.' + label));
  button.type = 'button';
  return button;
}

function checkedLabel(text: string, checked: boolean) {
  const label = h('label', 'la-group-check');
  const check = h('input');
  check.type = 'checkbox';
  check.checked = checked;
  label.append(check, h('span', undefined, text));
  return {check, label};
}

function nextGroupName(register: PracticeRegister) {
  let number = 1;
  const taken = new Set(register.groups.map(g => registerNameKey(g.name)));
  let name;
  do name = t('parent.register.default', {number: number++});
  while (taken.has(registerNameKey(name)));
  return name;
}

interface EditOptions {
  register: PracticeRegister;
  profiles: readonly Profile[];
  group?: NamedPracticeGroup;
  now(): number;
  cancel?(): void;
  save(next: PracticeRegister, created: Profile[], id?: string): Promise<void>;
}

export function groupEditor({register, profiles, group, now, cancel, save}: EditOptions) {
  const form = h('form', 'la-stack');
  const fields = h('fieldset', 'la-stack la-group-fields');
  const nameLabel = h('label', 'la-group-field', t('parent.register.name'));
  const name = h('input', 'la-input');
  name.type = 'text';
  name.maxLength = registerNameLimit;
  name.value = group?.name ?? nextGroupName(register);
  nameLabel.append(name);
  fields.append(nameLabel);

  const chosen = new Set(group?.keeperIds);
  const membership = new Map<string, string>();
  for (const g of register.groups) if (g.id !== group?.id) {
    for (const id of g.keeperIds) membership.set(id, g.name);
  }
  if (profiles.length) {
    const roster = h('fieldset', 'la-group-roster');
    roster.append(h('legend', undefined, t('parent.register.roster')));
    const members = h('div', 'la-group-checks');
    for (const keeper of profiles) {
      const id = keeper.profileId;
      const owner = membership.get(id);
      const alias = profiles.some(other => other !== keeper && other.displayName === keeper.displayName)
        ? keeper.displayName + ' · ' + keeper.farmName : keeper.displayName;
      const {check, label} = checkedLabel(alias, chosen.has(id));
      if (owner) label.lastElementChild!.append(h('small', undefined, owner));
      check.onchange = () => {
        if (check.checked) chosen.add(id);
        else chosen.delete(id);
      };
      members.append(label);
    }
    roster.append(members, h('p', 'la-quiet-line', t('parent.register.release')));
    fields.append(roster);
  }
  const aliasesLabel = h('label', 'la-group-field', t('parent.register.aliases'));
  const aliases = h('textarea', 'la-input');
  aliases.rows = 3;
  aliases.spellcheck = false;
  aliasesLabel.append(aliases);
  const focusLabel = h('label', 'la-group-field', t('parent.register.focus'));
  const select = h('select', 'la-input');
  const choices = focusChoices();
  for (const [value, label] of choices) select.add(new Option(label, String(value)));
  select.value = String(group?.focus ?? 'ten');
  focusLabel.append(select);
  fields.append(aliasesLabel, focusLabel, h('p', 'la-quiet-line', t('parent.register.week')));
  const sharing = checkedLabel(t('factory.group'), !!group?.shelf);
  const individual = checkedLabel(t('factory.personal'), !!group?.individualPlans);
  fields.append(sharing.label, individual.label);
  const updateFocus = () => { select.disabled = individual.check.checked; };
  individual.check.onchange = updateFocus;
  sharing.check.onchange = () => {
    if (!group && sharing.check.checked) individual.check.checked = true;
    updateFocus();
  };
  updateFocus();
  const renew = checkedLabel(t('parent.register.renew'), !!group && group.until <= now());
  if (group) {
    fields.append(renew.label);
    select.onchange = () => { renew.label.hidden = select.value !== String(group.focus); };
  }

  const actions = h('div', 'la-row');
  const submit = control('save');
  submit.type = 'submit';
  actions.append(submit);
  if (cancel) {
    const back = control('cancel', 'quiet');
    back.onclick = cancel;
    actions.append(back);
  }
  fields.append(actions);
  const status = h('p');
  status.setAttribute('role', 'status');
  const review = h('div', 'la-stack');
  form.append(fields, status, review);

  const persist = async (next: PracticeRegister, created: Profile[], id?: string) => {
    fields.disabled = true;
    review.replaceChildren();
    try {
      await save(next, created, id);
    } catch {
      fields.disabled = false;
      status.textContent = t('parent.register.error');
    }
  };

  function confirmChange(message: string, label: string, source: HTMLButtonElement,
    onYes: () => void, changes: string[] = []) {
    fields.disabled = true;
    status.textContent = '';
    const heading = h('p', undefined, t('parent.register.' + message));
    heading.tabIndex = -1;
    review.append(heading);
    if (changes.length) {
      const list = h('ul');
      for (const change of changes) list.append(h('li', undefined, change));
      review.append(list);
    }
    const approve = control(label);
    const keep = control('cancel', 'quiet');
    approve.onclick = onYes;
    keep.onclick = () => {
      fields.disabled = false;
      review.replaceChildren();
      source.focus();
    };
    review.append(approve, keep);
    heading.focus();
  }

  if (group) {
    const remove = control('close', 'quiet');
    remove.onclick = () => confirmChange('confirm', 'remove', remove,
      () => void persist(removeGroup(register, group.id), []));
    fields.append(remove);
  }

  form.onsubmit = event => {
    event.preventDefault();
    if (fields.disabled) return;
    const title = name.value.trim();
    if (!title || title.length > registerNameLimit ||
        register.groups.some(g => g.id !== group?.id && registerNameKey(g.name) === registerNameKey(title))) {
      status.textContent = t('parent.register.invalidName', {max: registerNameLimit});
      name.focus();
      return;
    }
    const time = now();
    const existing = new Set(profiles.map(p => registerNameKey(p.displayName)));
    const created: Profile[] = [];
    for (const alias of aliases.value.split(/\r?\n/).map(v => v.trim()).filter(Boolean)) {
      const key = registerNameKey(alias);
      if (alias.length > 24 || existing.has(key)) {
        status.textContent = t('parent.register.duplicates');
        aliases.focus();
        return;
      }
      existing.add(key);
      created.push(createKeeperProfile(alias, t('parent.register.farm', {alias}), time));
    }
    const keeperIds = [...chosen, ...created.map(p => p.profileId)];
    if (!group && !keeperIds.length) {
      status.textContent = t('parent.register.needMember');
      aliases.focus();
      return;
    }

    const focus = choices[select.selectedIndex]![0];
    const restart = !group || !!group.individualPlans !== individual.check.checked || renew.check.checked || group.focus !== focus;
    const end = new Date(time);
    end.setDate(end.getDate() + 7);
    const replacement: NamedPracticeGroup = {
      id: group?.id ?? newId(), name: title, focus, keeperIds,
      ...(individual.check.checked ? {individualPlans: true} : {}),
      ...(sharing.check.checked ? {shelf: group?.shelf ?? []} : {}),
      startedAt: restart ? time : group.startedAt, until: restart ? end.getTime() : group.until,
    };
    if (!restart) {
      const arrivals = keeperIds.filter(id => !group.keeperIds.includes(id) || group.joinedAt?.[id] !== undefined);
      if (arrivals.length) {
        replacement.joinedAt = Object.fromEntries(arrivals.map(id => [id, group.joinedAt?.[id] ?? time]));
      }
    }

    const move = profiles.filter(p => chosen.has(p.profileId) && membership.has(p.profileId));
    const commit = () => void persist(assignGroup(register, replacement), created, replacement.id);
    if (move.length) {
      confirmChange('moving', 'move', submit, commit,
        move.map(p => p.displayName + ' · ' + membership.get(p.profileId) + ' → ' + title));
    } else commit();
  };
  return form;
}
