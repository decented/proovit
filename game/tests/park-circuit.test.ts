import { Box3, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Level } from '../src/core/session/practicalSkills';
import type { Outcome } from '../src/worlds/valley/contract';
import { circuit, parkLights } from '../src/worlds/valley/power/circuit';
import { disposeScene } from '../src/worlds/valley/stage';

function play(level: Level = 1) {
  let data: unknown;
  let currentLevel = level,
    help = false;
  let returned = false;
  const outcomes: Outcome[] = [];
  const frame = () =>
    circuit(
      data,
      { challenge: () => ({ level: currentLevel, help }), reduced: true },
      (next, outcome) => {
        data = JSON.parse(JSON.stringify(next));
        if (outcome) outcomes.push(outcome);
      },
      () => {
        returned = true;
      },
    );
  function press(id: string) {
    const f = frame();
    const control = [...f.actions, ...(f.tools ?? [])].find((a) => a.id === id);
    expect(control, id).toBeDefined();
    control!.run();
    disposeScene(f.scene);
  }
  function read() {
    const f = frame(),
      message = f.message,
      labels = f.actions.map((a) => [a.id, a.label] as const);
    disposeScene(f.scene);
    return { message, labels };
  }
  return {
    press,
    read,
    outcomes,
    setLevel: (n: Level) => {
      currentLevel = n;
    },
    setHelp: () => {
      help = true;
    },
    data: () => data,
    returned: () => returned,
  };
}

describe('Fairground cables', () => {
  it('lights a connected route immediately, records a miss on test, and rewards the completed pattern once', () => {
    const p = play();
    expect(parkLights(p.data())).toEqual([]);
    expect(p.read().message).toContain('2 of 4 cables glowing');
    p.press('circuit-test');
    expect(p.outcomes).toEqual([{ skill: 'direction', result: 'miss' }]);
    expect(p.read().message).toContain('path is still broken');
    p.press('circuit-tile-1');
    p.press('circuit-tile-1');
    p.press('circuit-tile-1');
    expect(p.read().message).toContain('3 of 4 cables glowing');
    p.press('circuit-tile-5');
    expect(p.read().message).toContain('4 of 4 cables glowing');
    p.press('circuit-lamp');
    expect(p.outcomes.at(-1)).toEqual({ skill: 'direction', result: 'supported', jobs: 1, gifts: 1 });
    expect(p.read().message).toContain('The park is lit');
    expect(parkLights(p.data())).toHaveLength(4);
    expect(p.read().labels.map(([id]) => id)).not.toContain('circuit-lamp');
    const original = parkLights(p.data());
    p.press('circuit-colour-0');
    p.press('circuit-chase');
    expect(parkLights(p.data())[0]).not.toEqual(original[0]);
    expect(parkLights(p.data()).slice(1)).toEqual(original.slice(1));
    expect(p.outcomes).toHaveLength(2);
    p.press('circuit-back');
    expect(p.returned()).toBe(true);
    const design = parkLights(p.data());
    p.setLevel(2);
    p.press('circuit-next');
    expect(p.read().message).toMatch(/of 7 cables/);
    expect(parkLights(p.data())).toEqual(design);
  });

  it('offers solvable, distinct boards at all three levels, with usable scaffolds and restored progress', () => {
    for (const level of [1, 2, 3] as const) {
      const p = play(level);
      const layouts = new Set<string>();
      for (let round = 0; round < 3; round++) {
        const cells = p.read().labels.filter(([id]) => id.startsWith('circuit-tile-'));
        layouts.add(cells.map(([id]) => id).join(','));
        p.press('circuit-test');
        p.setHelp();
        let turns = 0;
        // Solve only by the written clues and tile action labels; a reconstructed
        // frame and JSON round trip happen after every press.
        while (!p.read().message.includes('Every socket joins')) {
          p.press('circuit-clue');
          const { message, labels } = p.read();
          const hint = /Try (\d) quarter turns? on (row \d, column \d)/.exec(message);
          expect(hint, message).not.toBeNull();
          const [id] = labels.find(([, label]) => label.startsWith('Turn ' + hint![2] + ':'))!;
          for (let t = 0; t < Number(hint![1]); t++) p.press(id);
          expect(++turns).toBeLessThan(20);
        }
        p.press('circuit-test');
        expect(p.outcomes.at(-1)).toEqual({ skill: 'direction', result: 'supported', jobs: 1, gifts: 1 });
        p.press('circuit-next');
      }
      expect(layouts.size).toBe(3);
    }
  });
});

it('mates both fixed terminals with the cable ends on the solved bench', () => {
  const frame = circuit({ turns: [0, 0, 0, 0] },
    { challenge: () => ({ level: 1, help: false }), reduced: true }, () => {}, () => {});
  frame.scene.updateMatrixWorld(true);
  function parts(id: string) {
    const result: Box3[] = [];
    frame.actions.find(a => a.id === 'circuit-' + id)!.object!.traverse(o => {
      if (o instanceof Mesh) result.push(new Box3().setFromObject(o));
    });
    return result;
  }
  for (const [terminal, end] of [['generator', 'tile-0'], ['lamp', 'tile-5']] as const) {
    const cable = parts(end).filter(b => b.min.y > .7);
    const joined = parts(terminal).some(b => cable.some(tip => {
      const size = b.clone().intersect(tip).getSize(new Vector3());
      return size.x >= .02 && size.y >= .02 && size.z >= .1;
    }));
    expect(joined, terminal).toBe(true);
  }
  disposeScene(frame.scene);
});
