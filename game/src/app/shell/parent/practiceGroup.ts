import { t } from '@content/strings';
import type { PracticeRegister } from '@core/scheduler/groupFocus';
import type { EvidenceRecord, Profile } from '@core/types';
import { h } from '@ui/overlays/dom';
import { control, focusChoices, groupEditor } from './groupEditor';
import { groupNote } from './groupNote';

export { activeFocus, type GroupFocus, type PracticeGroup } from '@core/scheduler/groupFocus';

export interface RegisterPort {
  read(): Promise<PracticeRegister>;
  write(register: PracticeRegister, keepers: Profile[]): Promise<void>;
}

interface RegisterDeps extends RegisterPort {
  profiles(): Promise<readonly Profile[]>;
  records(id: string): Promise<EvidenceRecord[]>;
  openKeeper(id: string): void;
  selectedKeeper(): string | undefined;
  now(): number;
}

const style = `
.la-register { overflow-wrap:anywhere; }
.la-register summary { min-height:48px; }
.la-register .la-group-fields { min-width:0; border:0; padding:0; margin:0; }
.la-register .la-group-roster { min-width:0; padding:.6em; }
.la-register .la-group-checks { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(13em,100%),1fr)); gap:.35em; }
.la-register .la-group-check:not([hidden]) { display:flex; align-items:center; min-height:48px; cursor:pointer; padding:0 .25em; }
.la-register .la-group-check input { flex:none; }
.la-register .la-group-check:has(:checked), .la-register .la-register-count { background:color-mix(in srgb,currentColor 7%,transparent); border-radius:.6em; }
.la-register .la-register-count { padding:.55em; }
.la-register .la-group-note > :is(h3,p) { margin:.45em 0; }
.la-register .la-group-field { display:grid; gap:.3em; font-weight:650; grid-template-columns:minmax(0,1fr); }
.la-register .la-input { min-width:0; width:100%; max-width:100%; min-height:48px; font-weight:400; }
.la-register textarea { resize:vertical; }
.la-register .la-row { gap:.4em; }
.la-register .la-btn { max-width:100%; min-height:48px; padding:.5em .85em; margin:0; }
.la-register .la-group-note table { width:100%; table-layout:fixed; border-collapse:collapse; }
.la-register .la-group-note :is(th,td) { vertical-align:top; text-align:left; padding:.55em .3em; border-bottom:1px solid currentColor; }
.la-register .la-group-note th:first-child { width:34%; }
.la-register :is(small,strong,.la-register-count span) { display:block; }
.la-register small { font-size:.86em; font-weight:400; }
.la-register .la-keeper-note { background:none; text-align:left; color:inherit; min-height:48px;
  min-width:min(48px,100%); max-width:100%; overflow-wrap:anywhere; cursor:pointer; padding:0; border:none;
  font:inherit; text-decoration:underline; text-underline-offset:.15em; }
.la-register a { color:inherit; }
.la-register :is(summary,.la-keeper-note,input):focus-visible { outline:3px solid currentColor; outline-offset:2px; }
.la-register :is([role=status],.la-stack):empty { display:none; }
`;

/** Constructed only inside the parent gate. Read a register only when expanded.
 * A closed or changed selection must never receive a late report. */
export function createPracticeGroup(deps: RegisterDeps) {
  const el = h('details', 'la-register la-panel');
  const summary = h('summary', undefined, t('parent.register.title'));
  const body = h('div', 'la-stack');
  el.append(summary, h('style', undefined, style), body);
  let selected: string | undefined;
  let version = 0;

  async function render(focus = false) {
    if (!el.open) return;
    const current = ++version;
    body.replaceChildren();
    try {
      const [register, profiles] = await Promise.all([deps.read(), deps.profiles()]);
      if (current !== version || !el.open) return;
      const keeper = deps.selectedKeeper();
      const group = register.groups.find(g => g.id === selected)
        ?? register.groups.find(g => keeper && g.keeperIds.includes(keeper)) ?? register.groups[0];
      selected = group?.id;
      const local = h('p', 'la-quiet-line', t('parent.register.local'));
      const edit = (newGroup: boolean) => {
        const form = groupEditor({
          register, profiles, group: newGroup ? undefined : group, now: deps.now,
          cancel: group ? () => void render(true) : undefined,
          async save(value, keepers, id) {
            await deps.write(value, keepers);
            if (version !== current || !el.open) return;
            selected = id;
            await render(true);
          },
        });
        body.replaceChildren(local, form);
        if (focus || group) form.querySelector('input')?.focus();
      };
      if (!group) {
        edit(true);
        return;
      }
      const label = h('label', 'la-group-field', t('shell.lobby.group'));
      const select = h('select', 'la-input');
      for (const item of register.groups) select.add(new Option(item.name, item.id));
      select.value = group.id;
      select.onchange = () => {
        selected = select.value;
        void render(true);
      };
      label.append(select);
      const actions = h('div', 'la-row');
      const update = control('edit');
      update.onclick = () => edit(false);
      const add = control('new');
      add.onclick = () => edit(true);
      actions.append(update, add);
      const report = h('div', undefined, t('parent.register.loading'));
      report.setAttribute('aria-busy', 'true');
      body.append(label, actions, report, local);
      if (focus) select.focus();
      const focusLabel = focusChoices().find(([value]) => value === group.focus)![1];
      const note = await groupNote(group, focusLabel, profiles, deps.now(), deps.records, deps.openKeeper,
        () => current === version && el.open && report.parentNode === body);
      if (current === version && el.open) {
        report.replaceChildren(note);
        report.setAttribute('aria-busy', 'false');
      }
    } catch {
      if (current === version) body.textContent = t('parent.register.errorRead');
    }
  }

  function clear() {
    version++;
    body.replaceChildren();
  }
  el.ontoggle = () => el.open ? void render() : clear();
  return {
    el,
    refresh() { void render(); },
    destroy() { el.ontoggle = null; clear(); },
  };
}
