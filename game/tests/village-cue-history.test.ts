// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { square } from '@app/adventures/village';
import type { JourneySession } from '@app/adventures/session';
import { newWorkshop } from '@core/session/factory';
import { commitPractical, type PracticalAttempt, type PracticalCheck } from '@core/session/practicalEvidence';
import {
  challenge,
  skillState,
  type Level,
  type PracticeResult,
  type Skill,
  type SkillRecord,
} from '@core/session/practicalSkills';
import { freshRailway } from '@core/session/railway';
import { villageOrder, villageProject, villageState, type Site, type Village } from '@core/session/village';

vi.mock('../src/worlds/countryside/land', () => ({
  openLand: () => {
    throw new Error('No WebGL');
  },
}));

function fixture() {
  let saved = villageState();
  let record: SkillRecord | undefined;
  let attempts: PracticalAttempt[] = [];
  let visit = 0;
  let baseline: Level = 1;
  const current = (skill: Skill) => skillState(record, skill, baseline);
  const session = {
    railway: freshRailway,
    village: () => villageState(saved),
    workshop: newWorkshop,
    farm: null,
    challenge: (skill: Skill) => challenge(current(skill)),
  } as unknown as JourneySession;
  const audio = { speak: vi.fn(), speakText: vi.fn(), cancel: vi.fn(), attachHoldToHear: vi.fn() };
  const host = document.createElement('div');
  document.body.append(host);
  let dispose: (() => void) | undefined;
  const save = (v: Village, _skill?: Skill, _result?: PracticeResult, check?: PracticalCheck) => {
    saved = JSON.parse(JSON.stringify(v));
    if (check) {
      const updated = commitPractical(attempts, record, current, check, String(visit), '2026-12-21');
      record = updated.practical;
      attempts = [...updated.attempts];
    }
  };
  const click = (selector: string) => host.querySelector<HTMLButtonElement>(selector)!.click();
  const action = (id: string) => click(`[data-project-action="${id}"]`);
  return {
    host,
    action,
    current,
    attempts: () => attempts,
    project: (site: Site) => villageProject(villageState(saved), site),
    raiseBaseline: (level: Level) => {
      baseline = level;
    },
    async reload() {
      dispose?.();
      host.replaceChildren();
      host.classList.remove('vs-simple');
      visit++;
      dispose = square(host, session, audio, true, vi.fn(), save);
      await vi.waitFor(() => expect(host.classList.contains('vs-simple')).toBe(true));
    },
    open(site: Site) {
      click(`[data-key="village.${site}"]`);
      click('.vs-order-toggle');
    },
    leave() {
      click('.vs-square-back');
    },
    fill(site: Site) {
      const order = villageOrder(site, villageProject(saved, site));
      for (let target = 0; target < order.groups; target++) {
        for (let n = 0; n < order.each; n++) action(`give-${target}`);
      }
    },
    close() {
      dispose?.();
      host.remove();
    },
  };
}

it('remembers an untested sharing cue after another project clears pressure and the square reloads', async () => {
  const f = fixture();
  try {
    await f.reload();
    f.open('seeds');
    for (let n = 0; n < 4; n++) f.action('give-0');
    for (let n = 0; n < 2; n++) f.action('give-1');
    f.action('submit');
    f.action('take-0');
    f.action('give-1');
    f.action('submit');
    expect(f.current('sharing').pressure).toBe(1);
    const repaired = f.attempts().at(-1)!;
    expect(repaired).toMatchObject({ correction: true, automatic: true, decisions: { sharing: [6, 3, 3] } });

    f.leave();
    f.open('produce');
    expect(f.host.textContent).toContain('Keep the rows even.');
    expect(f.project('produce')).toMatchObject({ cueShown: true, level: 1, allocation: [0, 0] });
    // Exposure alone is never an attempt.
    expect(f.attempts()).toHaveLength(2);

    f.leave();
    f.open('seeds');
    f.action('next');
    f.fill('seeds');
    f.action('submit');
    expect(f.current('sharing').pressure).toBe(0);
    expect(f.attempts()).toHaveLength(3);

    await f.reload();
    f.open('produce');
    expect(f.project('produce').cueShown).toBe(true);
    f.fill('produce');
    f.action('submit');
    expect(f.attempts().at(-1)).toMatchObject({
      first: true,
      automatic: true,
      independent: false,
      level: 1,
      decisions: repaired.decisions,
    });
    expect(f.current('sharing').independent).toBe(0);

    f.action('next');
    expect(f.project('produce')).toMatchObject({ serial: 1, level: 1, done: false });
    expect(f.project('produce').cueShown).toBeUndefined();
    expect(f.host.textContent).not.toContain('Keep the rows even.');
    f.fill('produce');
    f.action('submit');
    expect(f.attempts().at(-1)).toMatchObject({ first: true, automatic: false, independent: true });
  } finally {
    f.close();
  }
});

it('records the order range chosen on creation even when the skill advances before its check', async () => {
  const f = fixture();
  try {
    await f.reload();
    f.open('seeds');
    expect(f.project('seeds')).toMatchObject({ level: 1, round: 0 });
    f.leave();
    f.raiseBaseline(3);
    await f.reload();
    f.open('seeds');
    f.fill('seeds');
    f.action('submit');
    expect(f.attempts().at(-1)).toMatchObject({
      level: 1,
      independent: true,
      decisions: { sharing: [6, 3, 3] },
    });
    expect(f.current('sharing')).toMatchObject({ level: 3, independent: 0 });
    f.action('next');
    expect(f.project('seeds')).toMatchObject({ serial: 1, level: 3, done: false });
    expect(villageOrder('seeds', f.project('seeds')).total).toBe(12);
  } finally {
    f.close();
  }
});
