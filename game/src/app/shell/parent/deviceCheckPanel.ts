import type { AudioPromptService, SaveStore, StorageHealth } from '@core/ports';
import { t } from '@content/strings';
import { feel } from '@tuning/index';
import { button, h, iconLabel } from '@ui/overlays/dom';
import type { DeviceCheck } from '../../deviceCheck';
import { checkOfflineFiles } from '../../pwa/swRegistration';

type StorageCheck = Pick<SaveStore, 'storageHealth' | 'requestPersistence'>;

/** Keep the site's estimated allowance local, rounded, and out of
 * optional text-to-speech. It cannot tell us how full the device is. */
function allowance({ estimateBytes: usage, quotaBytes: quota }: StorageHealth): string {
  if (quota === null) return '';
  if (quota === 0 || (usage !== null && usage >= quota)) return t('app.storage.full');
  if (usage === null) return '';
  const percent = Math.floor(usage / quota * 100);
  const amount = percent < 1 ? t('app.storage.underOne') : t('app.storage.usage', { percent });
  return percent >= 90 ? amount + ' ' + t('app.storage.lowSpace') : amount;
}

/** Opening this panel only reads storage status. A permission request
 *  always starts in the adult's button handler, before any await. */
function storagePanel(pane: HTMLDetailsElement, store: StorageCheck, audio: AudioPromptService): HTMLElement {
  const section = h('section', 'la-stack');
  const status = h('div');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-atomic', 'true');
  const controls = h('div', 'la-row');
  const ask = button({ key: 'app.storage.ask', audio, onPress: () => void update(true) });
  const retry = button({ key: 'app.storage.check', kind: 'quiet', audio, onPress: () => void update(false) });
  let health: StorageHealth | undefined;
  let busy = false;

  async function update(request: boolean) {
    if (busy || (request && !controls.contains(ask))) return;
    busy = true;
    for (const button of [ask, retry]) button.setAttribute('aria-disabled', 'true');
    status.textContent = t(request ? 'app.storage.asking' : 'app.storage.checking');
    if (request && health) {
      const granted = await store.requestPersistence().catch(() => false);
      if (granted) health = { ...health, persistent: true };
    } else {
      health = await store.storageHealth().catch(() => undefined);
    }
    const lines = [t('app.storage.' + (health?.local ?? 'unavailable'))];
    if (health && health.local !== 'unavailable') {
      if (request && !health.persistent) lines.push(t('app.storage.declined'));
      lines.push(t(health.persistent === null ? 'app.storage.unknown' :
        health.persistent ? 'app.storage.persistent' : 'app.storage.notPersistent'));
      if (health.local === 'available' && !health.canRequest && !health.persistent) {
        lines.push(t('app.storage.noRequest'));
      }
    }
    status.replaceChildren(h('p', undefined, lines.join(' ')));
    const space = health && health.local !== 'unavailable' && allowance(health);
    if (space) status.append(h('p', 'la-quiet-line', space));
    const offer = !request && health?.local === 'available' && health.canRequest && !health.persistent;
    const moveFocus = document.activeElement === ask && !offer;
    if (offer) retry.before(ask);
    else ask.remove();
    for (const button of [ask, retry]) button.removeAttribute('aria-disabled');
    busy = false;
    if (moveFocus) retry.focus();
  }

  controls.append(retry);
  section.append(
    iconLabel({ key: 'app.storage.title', tag: 'h3', audio }),
    status, controls,
    iconLabel({ key: 'app.storage.backup', tag: 'p', audio, className: 'la-quiet-line' }),
  );
  pane.addEventListener('toggle', () => { if (pane.open) void update(false); });
  return section;
}

/** Device information is independent of the selected keeper. */
export function deviceCheckPanel(check: DeviceCheck, audio: AudioPromptService, store?: StorageCheck): HTMLElement {
  const pane = h('details', 'la-panel');
  const title = h('summary');
  title.append(iconLabel({ key: 'parent.device.title', audio }));
  const body = h('div', 'la-stack');
  const build = document.querySelector<HTMLMetaElement>('meta[name="little-acres-build"]')?.content;
  const status = h('p');
  status.setAttribute('role', 'status');
  const results = h('div', 'la-stack');
  const controls = h('div', 'la-row');

  function render() {
    const rows = check.results;
    status.textContent = t(check.pending ? 'parent.device.pending' : !rows ? 'parent.device.off'
      : rows.length ? 'parent.device.done' : 'parent.device.empty');
    results.replaceChildren();
    for (const row of rows ?? []) {
      const scene = t('parent.device.' + row.scene);
      const tier = t(row.tier === 'low' ? 'settings.visuals.simple' : 'settings.visuals.full');
      // The browser's optional speech service can be remote. Leave the
      // timing figures as readable text without handing them to a voice.
      results.append(iconLabel({
        key: 'parent.device.result', tag: 'p', slots: {
          scene, tier, count: row.count, average: (row.totalMs / row.count).toFixed(1),
          longest: Math.round(row.longestMs), long: row.longGaps, threshold: feel.quality.longFrameMs,
        },
      }));
    }
    const action = (key: string, run: () => void) => button({ key, audio, onPress: () => {
      run();
      render();
      controls.querySelector('button')?.focus();
    } });
    controls.replaceChildren();
    if (!check.pending) controls.append(action(rows ? 'parent.device.replace' : 'parent.device.start', () => check.arm()));
    if (check.pending || rows) controls.append(action(check.pending ? 'parent.device.cancel' : 'parent.device.clear', () => check.clear()));
  }

  body.append(h('p', 'la-quiet-line', build ? t('parent.device.build', { build }) : t('parent.device.development')));
  if (build) {
    const files = h('p');
    files.setAttribute('role', 'status');
    const verify = button({ key: 'parent.device.files.check', audio, onPress: async () => {
      if (verify.hasAttribute('aria-disabled')) return;
      verify.setAttribute('aria-disabled', 'true');
      files.textContent = t('parent.device.files.checking');
      const state = await checkOfflineFiles(build);
      files.textContent = t('parent.device.files.' + state);
      verify.removeAttribute('aria-disabled');
    } });
    body.append(verify, files);
  }
  if (store) body.append(storagePanel(pane, store, audio));
  body.append(
    iconLabel({ key: 'parent.device.about', tag: 'p', audio }),
    status, results, controls,
  );
  pane.append(title, body);
  pane.open = check.pending || !!check.results;
  render();
  return pane;
}
