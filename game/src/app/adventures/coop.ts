import type { AudioPromptService } from '@core/ports';
import { t } from '@content/strings';
import { factory } from '../../worlds/robot-factory';
import { design } from '@core/session/factory';
import type { Gift } from '@core/scheduler/groupFocus';
import { h } from '@ui/overlays/dom';
import type { IdbSaveStore } from '../persistence/saveStore';
import { readPracticeGroup, shareCopy } from '../persistence/practiceRegister';
import type { JourneySession } from './session';
import { designName } from './workshop';

export function coop(session: JourneySession, store: IdbSaveStore, id: string, audio: AudioPromptService) {
  const group = session.group!;
  const el = h('section', 'rf-coop');
  const status = h('p');
  status.setAttribute('role', 'status');
  function paint() {
    const w = session.workshop();
    const garden = session.farm?.garden;
    const options: Gift[] = [];
    if (garden?.savedSeed) options.push('beans');
    if (garden?.savedFlower) options.push('flowers');
    if (w.tested) options.push(design(w.tested));
    const { visits } = session.region(factory);
    if (visits.bolt) options.push('wheelKit');
    if (visits.cog) options.push('tankKit');
    if (visits.lamp) options.push('stripeKit');
    el.replaceChildren(
      h('h2', '', t('factory.coopName', { group: group.name })),
      h('p', '', t('factory.stock')),
    );
    const shelf = group.shelf!;
    const same = (a: Gift | undefined, b: Gift) => JSON.stringify(a) === JSON.stringify(b);
    function offer(gift: Gift, publish: boolean) {
      const row = h('div', 'rf-row');
      const label =
        typeof gift === 'string'
          ? t('factory.' + gift)
          : t(gift.stripe ? 'factory.striped' : 'factory.robot', designName(gift));
      row.append(h('strong', '', label));
      const use = (key: string, apply: () => Promise<void>) => {
        const button = h('button', '', t(key));
        button.type = 'button';
        audio.attachHoldToHear(button, key);
        button.onclick = async () => {
          el.inert = true;
          try {
            const current = await readPracticeGroup(store.database, id);
            if (!el.isConnected) return;
            if (
              current?.id !== group.id ||
              !current.shelf ||
              (!publish && !current.shelf.some((g) => same(g, gift)))
            )
              throw new Error('Shelf changed');
            group.shelf = current.shelf;
            await apply();
            paint();
            status.textContent = label + ' · ' + t(publish ? 'factory.shared' : 'factory.saved');
          } catch {
            status.textContent = t('worlds.failed');
          } finally {
            el.inert = false;
          }
        };
        button.setAttribute('aria-description', label);
        row.append(button);
      };
      if (publish)
        use('factory.share', async () => {
          group.shelf = await shareCopy(store, id, group.id, gift);
        });
      else if (gift === 'wheelKit' || gift === 'tankKit' || gift === 'stripeKit') {
        const installed = gift === 'wheelKit' ? w.wheels === 4 : gift === 'tankKit' ? w.tank : w.stripe;
        const part =
          gift === 'wheelKit' ? { wheels: 4 } : gift === 'tankKit' ? { tank: true } : { stripe: true };
        if (installed) row.append(h('span', '', t('factory.fitted')));
        else use('factory.install', () => session.saveWorkshop({ ...w, ...part }));
      } else if (typeof gift === 'string') {
        if (w.seeds === gift) row.append(h('span', '', t('factory.selected')));
        else use('factory.grow', () => session.saveWorkshop({ ...w, seeds: gift }));
      } else {
        use('factory.use', () => session.saveWorkshop({ ...w, ...design(gift), wheels: 4, litres: 0 }));
        if (!same(w.farm, gift))
          use('factory.send', () => session.saveWorkshop({ ...w, farm: design(gift) }));
        else use('factory.recall', () => session.saveWorkshop({ ...w, farm: undefined }));
      }
      el.append(row);
    }
    for (const gift of options) if (!shelf.some((g) => same(g, gift))) offer(gift, true);
    el.append(h('strong', '', t(shelf.length ? 'factory.shared' : 'factory.empty')));
    for (const gift of shelf) offer(gift, false);

    el.append(status);
  }
  paint();
  return el;
}
