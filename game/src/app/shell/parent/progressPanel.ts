/**
 * Progress panel — grown-ups' area (spec §17 tone): secure / growing, each
 * topic label paired with a concrete "what they can now do" example, rather
 * than a bare label standing alone. `ParentSummary`'s deliberate absences
 * (no scores, no comparisons, no ages, no speed — core/types.ts) are never
 * touched here: this panel only ever renders string keys the learner model
 * already decided to include.
 */

import type { AudioPromptService } from '@core/ports';
import type { ParentSummary } from '@core/types';
import { t } from '@content/strings/index';
import { h, clear, iconLabel, panel } from '@ui/overlays/dom';

/** One `<ul>` of label + concrete-example pairs (secure or growing). */
function appendEntries(
  list: HTMLUListElement,
  labelKeys: readonly string[],
  exampleKeys: readonly string[],
  audio: AudioPromptService,
): void {
  labelKeys.forEach((labelKey, i) => {
    const li = h('li');
    li.appendChild(h('span', undefined, t(labelKey)));
    const exampleKey = exampleKeys[i];
    if (exampleKey) {
      li.appendChild(h('span', 'la-quiet-line', t(exampleKey)));
      audio.attachHoldToHear(li, exampleKey);
    } else {
      audio.attachHoldToHear(li, labelKey);
    }
    list.appendChild(li);
  });
}

export interface ProgressPanelDeps {
  audio: AudioPromptService;
}

export interface ProgressPanelApi {
  el: HTMLElement;
  render(summary: ParentSummary | null): void;
}

export function createProgressPanel(deps: ProgressPanelDeps): ProgressPanelApi {
  const el = panel('la-stack');

  function render(summary: ParentSummary | null): void {
    clear(el);
    el.appendChild(iconLabel({ key: 'parent.section.progress', tag: 'h3', audio: deps.audio }));
    if (!summary || summary.perDomain.length === 0) {
      el.appendChild(
        iconLabel({ key: 'parent.progress.empty', tag: 'p', className: 'la-quiet-line', audio: deps.audio }),
      );
      return;
    }
    el.appendChild(
      iconLabel({
        key: 'parent.progress.sessionsThisWeek',
        slots: { n: summary.sessionsThisWeek },
        tag: 'p',
        className: 'la-quiet-line',
        audio: deps.audio,
      }),
    );
    if (summary.currentContentSecure) {
      el.appendChild(iconLabel({ key: 'parent.progress.currentContentSecure', tag: 'p', audio: deps.audio }));
    }
    if (summary.restingDomains.length > 0) {
      el.appendChild(
        iconLabel({ key: 'parent.progress.restingTitle', tag: 'p', className: 'la-quiet-line', audio: deps.audio }),
      );
      const restingList = h('ul');
      for (const labelKey of summary.restingDomains) {
        const li = h('li');
        li.appendChild(h('span', 'la-quiet-line', t(labelKey)));
        deps.audio.attachHoldToHear(li, labelKey);
        restingList.appendChild(li);
      }
      el.appendChild(restingList);
    }
    for (const domain of summary.perDomain) {
      const block = h('div', 'la-stack');
      block.appendChild(iconLabel({ key: domain.labelKey, tag: 'h3', audio: deps.audio }));
      if (domain.secure.length > 0) {
        block.appendChild(iconLabel({ key: 'parent.progress.secureTitle', tag: 'p', audio: deps.audio }));
        const secureList = h('ul');
        appendEntries(secureList, domain.secure, domain.secureExamples, deps.audio);
        block.appendChild(secureList);
      }
      if (domain.growing.length > 0) {
        block.appendChild(iconLabel({ key: 'parent.progress.growingTitle', tag: 'p', audio: deps.audio }));
        const growingList = h('ul');
        appendEntries(growingList, domain.growing, domain.growingExamples, deps.audio);
        block.appendChild(growingList);
      }
      if (domain.findingHard.length > 0) {
        block.appendChild(iconLabel({ key: 'parent.progress.trickyTitle', tag: 'p', audio: deps.audio }));
        const trickyList = h('ul');
        appendEntries(trickyList, domain.findingHard, domain.findingHardExamples, deps.audio);
        block.appendChild(trickyList);
      }
      el.appendChild(block);
    }
  }

  return { el, render };
}
