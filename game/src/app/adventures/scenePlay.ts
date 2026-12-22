import { countryside } from '@content/worldAccess';
import { h } from '@ui/overlays/dom';
import { t } from '@content/strings';
import type { AudioPromptService } from '@core/ports';
import './scenePlay.css';

export interface PlayControls {
  audio: AudioPromptService;
  reduced: boolean;
  choose: (id: string) => void;
  order: import('./workOrders').OpenOrder;
  projects?: (station?:string) => void;
  tools: () => void;
  farm: () => void;
  factory: () => void;
  village: () => void;
  map: () => void;
}
export function frame(el: HTMLElement, opts: PlayControls, rail = false) {
  const { audio } = opts;
  const land = h('div', 'potter-land');
  const header = h('div', 'potter-head');
  const foot = h('div', 'potter-foot');
  const message = h('div', 'potter-story');
  message.setAttribute('role', 'status');
  const dialog = h('dialog', 'potter-dialog');
  const content = h('div', 'potter-list');
  const heading = h('h2', '', t(rail ? 'play.railMenu' : 'play.where'));
  dialog.setAttribute('aria-label', heading.textContent!);
  const button = (parent: HTMLElement, key: string, run: () => void, slots?: Record<string, string>) => {
    const b = h('button', '', t(key, slots));
    b.type = 'button';
    b.dataset.key = key;
    audio.attachHoldToHear(b, key, slots);
    b.onclick = () => {
      if (dialog.contains(b)) dialog.close();
      run();
    };
    parent.append(b);
    return b;
  };
  el.append(land, header, foot, message, dialog);
  dialog.append(heading, content);
  button(dialog, 'play.close', () => {});
  button(header, countryside ? 'play.zoomOut' : 'worlds.map', opts.map);
  const menu = button(header, rail ? 'play.railMenu' : 'play.more', () => dialog.showModal());
  menu.setAttribute('aria-haspopup', 'dialog');
  const extra = h('div', 'potter-list');
  dialog.append(extra);
  if(opts.projects)button(extra,rail?'station.depot':'station.factory',()=>opts.projects!());
  button(extra, rail ? 'play.desk' : 'play.tools', opts.tools);
  button(extra, 'village.name', opts.village);
  const notice = (key: string, slots?: Record<string, string>) => {
    const str = key ? t(key, slots) : '';
    if (message.textContent === str) return;
    message.replaceChildren();
    if (key) {
      const words = h('span', '', str);
      audio.attachHoldToHear(words, key, slots);
      message.append(words);
    }
  };
  return { land, header, foot, menu, dialog, content, extra, button, notice, message };
}
export function pin(el: HTMLElement, b: HTMLElement, x: number, y: number) {
  const edge = b.offsetWidth / 2 + 10;
  const px = Math.round(Math.max(edge, Math.min(el.clientWidth - edge, x)));
  const story = el.querySelector<HTMLElement>('.potter-story');
  const bottom = story?.offsetHeight ? story.offsetTop - 16 : el.clientHeight - 112;
  const zoom = el.querySelector<HTMLElement>('.play-zoom:not([hidden])');
  const clearance = zoom && px - edge < zoom.offsetLeft + zoom.offsetWidth
    ? zoom.offsetTop + zoom.offsetHeight + 6 : 66;
  const py = Math.round(Math.max(66, Math.min(bottom - b.offsetHeight, Math.max(clearance, y - b.offsetHeight))));
  b.style.left = px + 'px';
  b.style.top = py + 'px';
  b.dataset.direction =
    x < 0 ? 'left' : x > el.clientWidth ? 'right' : y > el.clientHeight ? 'down' : y < 0 ? 'up' : '';
}
