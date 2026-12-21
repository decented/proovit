import { t, catalogue } from '@content/strings';
import {
  type Railway,
  type Stop,
  journeyGoals,
  journeyLegs,
  journeyNext,
  leaveItinerary,
  maxJourneyStops,
  prepareJourneyLeg,
  routeMinutes,
  startItinerary,
  stops,
} from '@core/session/railway';
import { h, svgIcon } from '@ui/overlays/dom';
import type { AudioPromptService } from '@core/ports';
import './journeyBook.css';

const placeName = (place: Stop) => t('rail.play.stop.' + place);
export function railwayClock(minutes: number): string {
  const clock = minutes % 1440;
  const time = String(Math.floor(clock / 60)).padStart(2, '0') + ':' + String(clock % 60).padStart(2, '0');
  return minutes >= 1440 ? t('journey.time', { time }) : time;
}
export function journeyResult(rail: Railway): string {
  const plan = rail.itinerary;
  if (!plan || plan.next !== plan.stops.length) return '';
  if (plan.goal === undefined) return t('journey.complete');
  const difference = plan.goal - plan.elapsed;
  return t(difference > 0 ? 'journey.early' : difference === 0 ? 'journey.onTime' : 'journey.late', {
    minutes: Math.abs(difference),
  });
}

export function journeyBook(
  host: HTMLElement,
  audio: AudioPromptService,
  read: () => Railway,
  change: (next: Railway) => void,
  returnFocus: () => void,
) {
  const dialog = h('dialog', 'potter-dialog journey-book');
  const title = h('h2', '', t('journey.book'));
  dialog.setAttribute('aria-label', title.textContent!);
  const body = h('div', 'journey-book-body');
  const footer = h('div', 'journey-book-footer');
  const close = control(
    footer,
    'play.back',
    () => {
      dialog.close();
      returnFocus();
    },
    'close',
  );
  const announcement = h('p', 'journey-book-announcement');
  announcement.setAttribute('role', 'status');
  dialog.append(title, announcement, body, footer);
  host.append(dialog);
  let draft: Stop[] = [];
  let goal: number | undefined;
  let draftAt: Stop | undefined;
  let building = false;
  let primary: HTMLButtonElement | undefined;
  function finish(next: Railway) {
    dialog.close();
    draftAt = undefined;
    change(next);
    returnFocus();
  }
  function rebuild(run: () => void) {
    const id = (document.activeElement as HTMLElement | null)?.dataset.bookControl;
    const scroll = body.scrollTop;
    run();
    body.scrollTop = scroll;
    if (id) {
      const btn = [...body.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')].find(
        (button) => button.dataset.bookControl === id,
      );
      (btn ?? body.querySelector<HTMLElement>('button:not(:disabled)') ?? close).focus({
        preventScroll: true,
      });
    }
  }
  function control(
    parent: HTMLElement,
    key: string,
    run: () => void,
    id: string,
    slots?: Record<string, string>,
  ) {
    const button = h('button', '', t(key, slots));
    button.type = 'button';
    button.dataset.key = key;
    button.dataset.bookControl = id;
    button.onclick = run;
    audio.attachHoldToHear(button, key, slots);
    parent.append(button);
    return button;
  }
  function primaryControl(key: string, run: () => void, id: string, slots?: Record<string, string>) {
    const button = control(footer, key, run, id, slots);
    button.classList.add('journey-primary');
    footer.insertBefore(button, close);
    primary = button;
    return button;
  }
  function edit(places: readonly Stop[] = [], minutes?: number) {
    const rail = read();
    draftAt = rail.at;
    draft = places.filter((place, i) => i !== 0 || place !== rail.at);
    goal = minutes;
    building = true;
    redraw();
    body.scrollTop = 0;
    body.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
  }
  function map(from: Stop) {
    const line = h('div', 'journey-line');
    line.setAttribute('role', 'group');
    line.setAttribute('aria-label', t('journey.map'));
    stops.forEach((place, i) => {
      if (i > 0) {
        const connector = h('div', 'journey-link');
        connector.append(
          h(
            'span',
            '',
            t('rail.play.travelTime', {
              minutes: routeMinutes(stops[i - 1]!, place),
            }),
          ),
        );
        line.append(connector);
      }
      const button = control(
        line,
        'journey.add',
        () =>
          rebuild(() => {
            draft.push(place);
            redraw();
          }),
        'map-' + place,
        { place: placeName(place) },
      );
      button.setAttribute('aria-label', t('journey.add', { place: placeName(place) }));
      const icon = svgIcon(catalogue['rail.play.stop.' + place]?.iconId ?? 'compass', 30);
      button.replaceChildren(icon, h('span', '', placeName(place)));
      button.disabled = from === place || draft.length >= maxJourneyStops;
      if (from === place) {
        button.classList.add('journey-here');
        button.setAttribute('aria-label', placeName(place) + '. ' + t('journey.last'));
      }
    });
    body.append(line);
  }
  function stopRow(list: HTMLOListElement, place: Stop, cue: string, detail?: string) {
    const row = h('li', 'journey-stop');
    row.append(svgIcon(catalogue['rail.play.stop.' + place]?.iconId ?? 'compass', 24));
    const words = h('div');
    words.append(h('strong', '', placeName(place)), h('span', '', cue));
    row.append(words);
    if (detail) row.append(h('span', 'journey-stop-minutes', detail));
    list.append(row);
  }
  function renderBuilder() {
    const rail = read();
    const legs = journeyLegs(rail.at, draft);
    const total = legs.reduce((sum, leg) => sum + leg.minutes, 0);
    body.append(h('p', '', t('journey.intro')));
    map(draft.at(-1) ?? rail.at);
    const list = h('ol', 'journey-stops');
    stopRow(list, rail.at, t('journey.departAt', { time: railwayClock(rail.clock) }));
    let time = rail.clock;
    for (const leg of legs) {
      time += leg.minutes;
      stopRow(
        list,
        leg.to,
        t('journey.arriveAt', { time: railwayClock(time) }),
        '+' + t('rail.play.travelTime', { minutes: leg.minutes }),
      );
    }
    body.append(list);
    const equation =
      draft.length > 1
        ? t('journey.sum', { parts: legs.map((leg) => leg.minutes).join(' + '), sum: total })
        : draft.length
          ? t('journey.total', { sum: total })
          : t('journey.empty');
    announcement.textContent = equation;
    const edits = h('div', 'journey-book-actions');
    control(
      edits,
      'journey.undo',
      () =>
        rebuild(() => {
          draft.pop();
          redraw();
        }),
      'undo',
    ).disabled = !draft.length;
    control(
      edits,
      'journey.clear',
      () =>
        rebuild(() => {
          draft = [];
          redraw();
        }),
      'clear',
    ).disabled = !draft.length;
    body.append(edits);
    if (draft.length === maxJourneyStops) body.append(h('p', '', t('journey.full')));
    const label = h('label', 'journey-goal-label', t('journey.goal'));
    const select = h('select', 'journey-goal-select');
    select.setAttribute('aria-label', t('journey.timeGoal'));
    select.dataset.bookControl = 'goal';
    select.append(new Option(t('journey.noGoal'), ''));
    for (const minutes of journeyGoals)
      select.append(
        new Option(
          t('journey.goalTime', {
            time: railwayClock(rail.clock + minutes),
            minutes,
          }),
          String(minutes),
        ),
      );
    select.value = goal === undefined ? '' : String(goal);
    select.onchange = () => {
      goal = select.value ? Number(select.value) : undefined;
      goalFeedback();
    };
    label.append(select);
    body.append(label);
    const feedback = h('p', 'journey-goal-feedback');
    feedback.setAttribute('role', 'status');
    body.append(feedback);
    function goalFeedback() {
      feedback.textContent =
        goal === undefined || !draft.length
          ? ''
          : t(
              goal > total ? 'journey.withinGoal' : goal === total ? 'journey.exactGoal' : 'journey.overGoal',
              { time: railwayClock(rail.clock + total), minutes: Math.abs(goal - total) },
            );
    }
    goalFeedback();
    const start = primaryControl('journey.begin', () => finish(startItinerary(read(), draft, goal)), 'begin');
    start.disabled = !draft.length;
  }
  function renderSaved() {
    const rail = read();
    const plan = rail.itinerary!;
    const remaining = plan.stops.slice(plan.next);
    const next = journeyNext(rail);
    const list = h('ol', 'journey-stops');
    stopRow(list, plan.origin, t('journey.departAt', { time: railwayClock(plan.startClock) }));
    plan.stops.forEach((place, i) =>
      stopRow(list, place, t(i < plan.next ? 'journey.visited' : 'journey.waiting')),
    );
    body.append(list, h('p', '', t('journey.elapsed', { minutes: plan.elapsed })));
    if (plan.goal !== undefined)
      body.append(
        h(
          'p',
          '',
          t('journey.finishBy', {
            time: railwayClock(plan.startClock + plan.goal),
          }),
        ),
      );
    announcement.textContent =
      journeyResult(rail) ||
      t('journey.progress', {
        done: plan.next,
        total: plan.stops.length,
      });
    if (next) {
      const minutes = journeyLegs(rail.at, remaining).reduce((sum, leg) => sum + leg.minutes, 0);
      body.append(h('p', '', t('journey.estimate', { minutes })));
      primaryControl('journey.resume', () => finish(prepareJourneyLeg(read())), 'resume', {
        place: placeName(next),
      });
      control(body, 'journey.edit', () => edit(remaining, plan.goal), 'edit');
      control(body, 'journey.leave', () => finish(leaveItinerary(read())), 'leave');
    } else {
      primaryControl('journey.repeat', () => edit(plan.stops, plan.goal), 'repeat');
      control(body, 'journey.new', () => edit(), 'new');
      control(body, 'journey.leave', () => finish(leaveItinerary(read())), 'leave');
    }
  }
  function redraw() {
    body.replaceChildren();
    primary?.remove();
    primary = undefined;
    if (building) renderBuilder();
    else renderSaved();
  }
  return () => {
    if (read().to) return;
    const rail = read();
    // Unconfirmed edits survive closing the book while the train remains at this station.
    if (draftAt !== rail.at) {
      draftAt = rail.at;
      draft = [];
      goal = undefined;
      building = !rail.itinerary;
    }
    redraw();
    dialog.showModal();
  };
}
