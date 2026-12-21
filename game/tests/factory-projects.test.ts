/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lintCatalogue } from '@core/session/stringLint';
import { factoryProjectStrings } from '@content/strings/en-GB/factoryProjects';
import { factoryProjects } from '@app/adventures/factoryProjects';
import { freshYard, parts, yardState, type Yard } from '@core/session/factoryYard';
import {
  advanceProject,
  hasNewDesign,
  paradeFrame,
  projectStation,
  projectsState,
  type FactoryProjects,
} from '@core/session/factoryProjects';

function restoredYard(): Yard {
  return {
    ...freshYard(),
    installed: { mill: [...parts], train: [...parts], garden: [...parts] },
  };
}

describe('factory projects', () => {
  it('makes independent, editable drafts without restoring a machine', () => {
    const first = projectsState();
    const other = projectsState();
    first.parade.draft.lamps[0] = 3;
    first.band.draft.instruments[0] = 'chime';
    expect(other.parade.draft.lamps[0]).toBe(0);
    expect(other.band.draft.instruments[0]).toBe('drum');
    const yard = { ...freshYard(), projects: first };
    expect(advanceProject({ ...yard, at: 'mill' }, first, 'parade')).toBe(first);
    expect(yardState(structuredClone(yard)).projects).toEqual(first);
  });

  it('carries independent projects through the restored stations and snapshots the latest draft', () => {
    const yard = restoredYard();
    let state = projectsState();
    expect(projectStation(state, 'parade')).toBe('mill');
    expect(advanceProject(yard, state, 'parade')).toBe(state);
    expect(advanceProject({ ...yard, at: 'mill', paused: ['mill'] }, state, 'parade')).toBe(state);
    state = advanceProject({ ...yard, at: 'mill' }, state, 'parade');
    expect(state.parade.stage).toBe(1);
    expect(state.band.stage).toBe(0);
    expect(state.parade.installed).toBeUndefined();
    state = advanceProject({ ...yard, at: 'train' }, state, 'band');
    state = projectsState(JSON.parse(JSON.stringify(state)));
    expect(state.band.stage).toBe(1);
    expect(projectStation(state, 'band')).toBe('garden');
    state.parade.draft.motion = 'pairs';
    state = advanceProject({ ...yard, at: 'train' }, state, 'parade');
    expect(state.parade.installed).toEqual(state.parade.draft);
    expect(state.parade.stage).toBe(0);
    expect(state.band.installed).toBeUndefined();
    expect(advanceProject({ ...yard, at: 'mill' }, state, 'parade')).toBe(state);
    state = advanceProject({ ...yard, at: 'garden' }, state, 'band');
    state.parade.draft.lamps[2] = 3;
    state.band.draft.beats[0] = 3;
    expect(state.parade.installed?.lamps[2]).toBe(0);
    expect(state.band.installed?.beats[0]).toBe(0);
    expect(hasNewDesign(state, 'parade')).toBe(true);
    state = advanceProject({ ...yard, at: 'mill' }, state, 'parade');
    state = advanceProject({ ...yard, at: 'train' }, state, 'parade');
    expect(state.parade.installed?.lamps[2]).toBe(3);
    expect(state.band.installed?.beats[0]).toBe(0);
  });

  it('recovers malformed project data without losing the other display or the rest of the yard', () => {
    let state = projectsState();
    const yard = restoredYard();
    state = advanceProject({ ...yard, at: 'train' }, state, 'band');
    state = advanceProject({ ...yard, at: 'garden' }, state, 'band');
    const malformed = {
      ...state,
      parade: { draft: { lamps: new Array(6), motion: 'never' }, stage: 2 },
    } as unknown as FactoryProjects;
    const recovered = yardState({ ...yard, projects: malformed, border: { 0: 'pine' } });
    expect(recovered.installed).toEqual(yard.installed);
    expect(recovered.border).toEqual({ 0: 'pine' });
    expect(recovered.projects!.parade).toEqual(projectsState().parade);
    expect(recovered.projects!.band).toEqual(state.band);
    expect(recovered.projects!.band.installed).not.toBe(state.band.installed);
  });

  it('gives the three light circuits distinct, repeatable patterns', () => {
    expect(paradeFrame('wave', 0)).toEqual([true, false, false, false, false, false]);
    expect(paradeFrame('wave', 5)).toEqual([false, false, false, false, false, true]);
    expect(paradeFrame('pairs', 1)).toEqual([false, false, true, true, false, false]);
    expect(paradeFrame('pairs', 3)).toEqual(paradeFrame('pairs', 0));
    expect(paradeFrame('all', 1)).toEqual(Array(6).fill(false));
    expect(paradeFrame('all', 2)).toEqual(Array(6).fill(true));
    expect(lintCatalogue(factoryProjectStrings)).toEqual([]);
  });
});

describe('factory project editing', () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
  });

  function panel(firstYard: Yard, reduced = false) {
    const host = document.createElement('div');
    document.body.append(host);
    const audio = {
      speak: vi.fn(async () => {}),
      speakText: vi.fn(async () => {}),
      cancel: vi.fn(),
      attachHoldToHear: vi.fn(),
    };
    const note = vi.fn();
    const visit = vi.fn();
    let yard = firstYard;
    let close: () => void;
    function render() {
      close?.();
      close = factoryProjects(
        host,
        yard,
        (projects) => {
          yard = { ...yard, projects };
          render();
        },
        visit,
        reduced,
        audio,
        note,
      );
    }
    const control = (id: string) => host.querySelector<HTMLButtonElement>(`[data-project-focus="${id}"]`)!;
    render();
    return {
      host,
      note,
      visit,
      control,
      close: () => close(),
      yard: () => yard,
      at: (at: Yard['at']) => {
        yard = { ...yard, at };
        render();
      },
    };
  }

  it('cycles lantern colours with stable focus and lets unpowered machines wait', () => {
    const p = panel(freshYard(), true);
    p.control('lamp-1').click();
    expect(document.activeElement).toBe(p.control('lamp-1'));
    expect(p.yard().projects!.parade.draft.lamps[1]).toBe(2);
    expect(p.control('lamp-1').getAttribute('aria-label')).toContain('Coral');
    p.control('motion-pairs').click();
    p.control('preview').click();
    expect(p.host.querySelectorAll('.rfp-lit')).toHaveLength(2);
    p.control('preview').click();
    expect(p.control('lamp-2').classList.contains('rfp-lit')).toBe(true);
    expect(p.host.querySelector('.rfp-frame')?.textContent).toContain('3, 4');
    p.control('visit').click();
    expect(p.visit).toHaveBeenCalledWith('mill');
    expect(p.yard().projects!.parade.stage).toBe(0);
    p.close();
  });

  it('installs in two visits and keeps the selected project and drafts through redraws', () => {
    const p = panel(restoredYard());
    p.at('mill');
    p.control('build').click();
    expect(p.control('visit')).toBe(document.activeElement);
    p.control('visit').click();
    expect(p.visit).toHaveBeenCalledWith('train');
    p.at('train');
    p.control('lamp-0').click();
    p.control('build').click();
    expect(p.host.querySelector('.rfp-done')?.textContent).toContain('shining');
    expect(p.yard().projects!.parade.installed?.lamps[0]).toBe(1);
    p.control('band').click();
    p.control('robot-0').click();
    p.control('beat-3').click();
    expect(p.yard().projects!.open).toBe('band');
    expect(p.yard().projects!.band.draft.instruments[0]).toBe('bell');
    expect(p.yard().projects!.band.draft.beats[3]).toBe(3);
    p.close();
  });

  it('previews the band, including a silent beat, and stops pending notes when disposed', () => {
    vi.useFakeTimers();
    const p = panel(restoredYard());
    p.control('band').click();
    p.control('beat-3').click();
    p.control('preview').click();
    expect(p.note).toHaveBeenLastCalledWith('drum', 0);
    vi.advanceTimersByTime(620);
    expect(p.note).toHaveBeenLastCalledWith('bell', 1);
    vi.advanceTimersByTime(1240);
    expect(p.host.querySelector('.rfp-frame')?.textContent).toContain('Rest');
    expect(p.note).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(620);
    p.control('preview').click();
    expect(p.note).toHaveBeenCalledTimes(4);
    p.close();
    vi.advanceTimersByTime(3000);
    expect(p.note).toHaveBeenCalledTimes(4);
  });
});
