import type { AudioPromptService } from '@core/ports';
import { t } from '@content/strings';
import { button, h, svgIcon } from '@ui/overlays/dom';
import { activityCards, type ActivityCard, type ActivityCardId } from './activityCards';
import './activityCollection.css';

interface CollectionOptions {
  audio: AudioPromptService;
  keeper?: string;
  collected: () => readonly ActivityCardId[];
  newCards: ReadonlySet<ActivityCardId>;
  discover(id: ActivityCardId): Promise<void>;
  back(): void;
}

export function activityCollection(options: CollectionOptions) {
  const { audio, keeper, collected, newCards, discover, back } = options;
  const page = h('section', 'journey-page activity-collection');
  const head = h('header', 'journey-heading');
  const text = h('div');
  text.append(h('h1', '', t('activities.title')), h('p', '', t('activities.intro')));
  head.append(text, button({ key: 'activities.back', audio, kind: 'quiet', onPress: back }));
  const content = h('div', 'activity-contents');
  const error = h('p', 'journey-problem');
  error.setAttribute('role', 'alert');
  page.append(head, h('p', 'activity-offline', t('activities.offline')), error, content);
  const unsaved = new Set<ActivityCardId>();
  let pending = false;

  function tile(card: ActivityCard, open: boolean) {
    const article = h('article', 'activity-card');
    article.dataset.card = card.id;
    article.style.setProperty('--card-ink', card.place.colour);
    const heading = h('div', 'activity-picture');
    heading.append(svgIcon(card.place.icon, 44), h('span', '', t(card.place.name)));
    const words = h('div', 'activity-card-body');
    words.append(h('h3', '', t(card.key)));
    const link = h('a', 'activity-pdf', t('activities.pdf'));
    link.href = card.href;
    link.target = '_blank';
    link.rel = 'noopener';
    link.setAttribute('aria-label', t('activities.pdfLabel', { card: t(card.key) }));
    if (open) {
      if (newCards.has(card.id)) words.append(h('p', 'activity-message', t(`${card.key}.memory`)));
      words.append(link);
    } else {
      const reveal = button({
        key: keeper ? 'activities.discover' : 'activities.openCard', audio,
        kind: 'quiet', onPress: () => void openCard(card),
      });
      reveal.setAttribute('aria-label', t(keeper ? 'activities.discoverLabel' : 'activities.openLabel', { card: t(card.key) }));
      words.append(reveal);
    }
    article.append(heading, words);
    return article;
  }

  async function openCard(card: ActivityCard) {
    if (pending) return;
    pending = true;
    try {
      await discover(card.id);
      error.textContent = '';
    } catch {
      unsaved.add(card.id);
      error.textContent = t('activities.failed');
    } finally {
      pending = false;
      if (page.isConnected) {
        render();
        content.querySelector<HTMLElement>(`[data-card="${card.id}"] a`)?.focus();
      }
    }
  }

  function render() {
    const own = new Set([...collected(), ...unsaved]);
    const shelf = h('section', 'activity-shelf');
    const title = keeper ? t('activities.keeper', { keeper }) : t('activities.found');
    if (keeper || own.size) shelf.append(h('h2', '', title));
    if (!keeper) shelf.append(h('p', '', t('activities.guest')));
    if (own.size) {
      const grid = h('div', 'activity-grid');
      for (const card of activityCards) if (own.has(card.id)) grid.append(tile(card, true));
      shelf.append(grid);
    }
    const further = h('section', 'activity-shelf');
    if (own.size < activityCards.length) {
      further.append(h('h2', '', t('activities.explore')));
      const grid = h('div', 'activity-grid');
      for (const card of activityCards) if (!own.has(card.id)) grid.append(tile(card, false));
      further.append(grid);
    }
    content.replaceChildren(shelf, further);
  }
  render();
  return page;
}
