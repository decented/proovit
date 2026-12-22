// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { Group } from 'three';
import { openStage } from '../src/worlds/valley/stage';
import { playPlace } from '../src/worlds/valley/player';
import type { JourneySession } from '../src/app/adventures/session';

vi.mock('../src/worlds/valley/stage', () => ({
  openStage: vi.fn(() => ({ show: vi.fn(), destroy: vi.fn() })),
  disposeScene: vi.fn(),
}));

it('keeps zoom out pending until the latest keeper write and offers a retry on failure', async () => {
  const host = document.createElement('section');
  document.body.append(host);
  const back = vi.fn();
  const action = vi.fn();
  let resolve!: () => void;
  let reject!: (reason: Error) => void;
  let write: Promise<void> = Promise.resolve();
  const session = {
    project: () => ({ gifts: 0, jobs: 0 }),
    saveProject: () =>
      (write = new Promise<void>((yes, no) => {
        resolve = yes;
        reject = no;
      })),
    flush: () => write.catch(() => {}),
  } as unknown as JourneySession;
  const dispose = playPlace(
    host,
    'moon-base',
    (ctx) => () => ({
      actions: [],
      scene: new Group(),
      message: 'Flight',
      tools: [
        {
          id: 'launch',
          label: 'Launch',
          run() {
            action();
            ctx.change({ launch: true });
          },
        },
      ],
    }),
    session,
    {},
    true,
    back,
  );
  const button = (text: string) => [...host.querySelectorAll('button')].find((b) => b.textContent === text)!;
  try {
    button('Launch').click();
    button('Zoom out').click();
    button('Launch').click();
    expect(action).toHaveBeenCalledTimes(1);
    expect(back).not.toHaveBeenCalled();
    expect(host.getAttribute('aria-busy')).toBe('true');
    reject(new Error('storage full'));
    await vi.waitFor(() => expect(host.hasAttribute('aria-busy')).toBe(false));
    expect(back).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button('Could not save. Try again'));
    button('Could not save. Try again').click();
    button('Zoom out').click();
    expect(back).not.toHaveBeenCalled();
    resolve();
    await vi.waitFor(() => expect(back).toHaveBeenCalledTimes(1));
  } finally {
    dispose();
    host.remove();
  }
});

it('completes travel without waiting for animation frames when the 3D stage cannot start', () => {
  vi.mocked(openStage).mockImplementationOnce(() => { throw new Error('No WebGL'); });
  const host = document.createElement('section');
  const session = { project: () => ({ gifts: 0, jobs: 0 }) } as unknown as JourneySession;
  const dispose = playPlace(host, 'moon-base', ctx => {
    const immediate = ctx.reduced;
    let arrived = false;
    return () => ({
      scene: new Group(),
      message: arrived ? 'Parked' : 'Waiting',
      actions: [{
        id: 'drive', label: 'Drive', run() {
          arrived = immediate;
          ctx.redraw();
        },
      }],
    });
  }, session, {}, false, vi.fn());
  try {
    host.querySelector<HTMLButtonElement>('.place-fallback [data-action="drive"]')!.click();
    expect(host.querySelector('.place-message')!.textContent).toBe('Parked');
  } finally {
    dispose();
  }
});

it('sends a manual rover menu choice through the same approach as a scene tap', () => {
  const choose = vi.fn();
  vi.mocked(openStage).mockReturnValueOnce({ choose, show: vi.fn(), destroy: vi.fn() });
  const host = document.createElement('section');
  const session = { project: () => ({ gifts: 0, jobs: 0 }) } as unknown as JourneySession;
  const drive = { id: 'ridge', label: 'Drive to ridge', object: new Group(), instant: false, run: vi.fn() };
  const dispose = playPlace(host, 'moon-base', () => () => ({
    scene: new Group(), vehicle: new Group(), message: 'Drive', actions: [drive],
  }), session, {}, false, vi.fn());
  try {
    host.querySelector<HTMLButtonElement>('.place-options [data-action="ridge"]')!.click();
    expect(choose).toHaveBeenCalledWith(drive);
    expect(drive.run).not.toHaveBeenCalled();
  } finally {
    dispose();
  }
});
