import type { AudioPromptService } from '@core/ports';
import type { Profile } from '@core/types';
import { t } from '@content/strings';
import { button, h, panel } from '@ui/overlays/dom';
import { canUseFiles, MAX_FILE_BYTES, seal, unseal, type KeeperFile } from './file';
import { keeperReport } from './report';
import { snapshot, parseSnapshot, restoreCopy, type KeeperSnapshot, type BackupStore } from './snapshot';
import './styles.css';

interface FileOptions {
  store: BackupStore;
  audio: AudioPromptService;
  selected: Profile | null;
  profiles: readonly Profile[];
  nowUtc(): number;
  close(id?: string): void;
}

/** Mounted only within the proven grown-ups area. No key or unencrypted
 * backup ever goes into a URL, a log, a printout or the game's stores. */
export function keeperFiles({ store, selected, profiles, audio, nowUtc, close }: FileOptions) {
  const el = h('section', 'keeper-files la-stack');
  const controls = h('div', 'la-row');
  const heading = h('h2', '', t('parent.files.title'));
  const body = h('div', 'la-stack');
  const status = h('p', 'keeper-files-status');
  status.setAttribute('role', 'status');
  const checkName = (name: string) => profiles.some(p => p.displayName.trim().toLowerCase() === name.trim().toLowerCase());
  let busy = false;
  function leave(id?: string) {
    if (busy) return;
    el.replaceChildren();
    close(id);
  }
  const action = (key: string, onPress: () => void, primary = false) => button({
    key: 'parent.files.' + key, kind: primary ? 'primary' : 'secondary', audio, onPress,
  });
  const back = button({ key: 'common.action.back', kind: 'quiet', audio, onPress: () => leave() });
  controls.append(heading, back);
  el.append(controls, body, status);
  function message(key: string) {
    status.textContent = t('parent.files.' + key);
    status.scrollIntoView?.({ block: 'nearest' });
  }
  const line = (key: string) => h('p', 'la-quiet-line', t('parent.files.' + key));
  function input(key: string, type: string) {
    const label = h('label', 'la-field', t('parent.files.' + key));
    const field = h('input', 'la-input');
    field.type = type;
    field.autocomplete = 'off';
    field.spellcheck = false;
    label.append(field);
    return { label, field };
  }
  function show(...parts: HTMLElement[]) {
    body.replaceChildren(...parts);
    status.textContent = '';
    el.querySelector('h2')!.tabIndex = -1;
    el.querySelector('h2')!.focus();
    el.scrollIntoView?.({ block: 'start' });
  }
  async function work(errorKey: string, task: () => Promise<void>) {
    if (busy) return;
    busy = true;
    body.inert = controls.inert = true;
    message('wait');
    try { await task(); }
    catch (e) { message(e instanceof RangeError ? 'large' : errorKey); }
    finally {
      body.inert = controls.inert = false;
      busy = false;
      if (!status.textContent) el.querySelector('h2')?.focus();
    }
  }
  function ready(keeper: Profile, file: KeeperFile) {
    const box = panel('la-stack');
    const label = h('label', 'la-field', t('parent.files.key'));
    const code = h('textarea', 'la-input');
    code.readOnly = true;
    code.autocomplete = 'off';
    code.spellcheck = false;
    code.rows = 2;
    code.value = file.code;
    code.addEventListener('focus', () => code.select());
    label.append(code);
    const download = action('download', () => {
      const link = h('a');
      const url = URL.createObjectURL(new Blob([file.data], { type: 'application/octet-stream' }));
      link.href = url;
      // Generic download name, without a child or school name.
      link.download = 'proovit-' + new Date(nowUtc()).toISOString().slice(0, 10) + '.proovit';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
    }, true);
    box.append(h('h3', '', t('parent.files.fileReady', { keeper: keeper.displayName })),
      line('protect'), label, download, action('done', () => leave()));
    show(box);
  }
  function preview(s: KeeperSnapshot) {
    const date = new Date(s.madeAt).toLocaleDateString('en-GB');
    const alias = input('alias', 'text');
    alias.field.maxLength = 24;
    if (!checkName(s.keeper.displayName)) alias.field.value = s.keeper.displayName;
    const box = panel('la-stack');
    const view = action('view', () => {
      if (!body.contains(box)) return;
      void work('cannotView', async () => {
        const report = await keeperReport(s, () => {
          if (busy || !body.contains(report)) return;
          controls.replaceChildren(heading, back);
          show(box);
          view.focus();
        });
        controls.replaceChildren();
        show(report);
      });
    });
    box.append(h('h3', '', t('parent.files.found', { keeper: s.keeper.displayName, date })),
      view, h('h4', '', t('parent.files.import')),
      line('nameHint'), alias.label, action('copy', () => {
        if (busy || !body.contains(box)) return;
        const name = alias.field.value.trim();
        if (!name || checkName(name)) {
          message(!name ? 'nameHint' : 'taken');
          alias.field.focus();
          return;
        }
        void work('cannotSave', async () => {
          const result = await restoreCopy(store, s, name);
          const done = panel('la-stack');
          done.append(h('h3', '', t('parent.files.restored', { keeper: result.displayName })),
            button({ key: 'common.action.back', audio, kind: 'primary', onPress: () => leave(result.profileId) }));
          controls.querySelector('button')?.remove();
          show(done);
        });
      }, true));
    show(box);
  }
  function start() {
    if (!canUseFiles() || store.isReadOnly) {
      show(line(store.isReadOnly ? 'readOnly' : 'disabled'));
      return;
    }
    const panels: HTMLElement[] = [line('local')];
    if (selected) {
      const box = panel('la-stack');
      box.append(h('h3', '', t('parent.files.name', { keeper: selected.displayName })), line('includes'), line('excludes'),
        action('make', () => void work('error', async () => {
          const s = await snapshot(store, selected.profileId, nowUtc());
          const file = await seal(JSON.stringify(s));
          ready(selected, file);
        }), true));
      panels.push(box);
    }
    const pick = input('file', 'file');
    pick.field.accept = '.proovit,application/octet-stream';
    const code = input('code', 'password');
    code.field.maxLength = 96;
    const box = panel('la-stack');
    box.append(h('h3', '', t('parent.files.inspect')), line('trust'), pick.label, code.label, action('preview', () => {
      const file = pick.field.files?.[0];
      if (!file || !code.field.value) { message('choose'); return; }
      if (file.size > MAX_FILE_BYTES) { message('large'); return; }
      void work('cannotOpen', async () => {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const json = await unseal(bytes, code.field.value);
        code.field.value = '';
        preview(parseSnapshot(json));
      });
    }, !selected));
    show(...panels, box);
  }
  start();
  return el;
}
