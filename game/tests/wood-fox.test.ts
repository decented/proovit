import { describe, expect, it } from 'vitest';
import * as T from 'three';
import { animatedFox, potterFox } from '../src/worlds/valley/wood/fox';

function skin(root: T.Group) {
  const mesh = root.children.find((c) => c instanceof T.SkinnedMesh);
  if (!(mesh instanceof T.SkinnedMesh)) throw new Error('Fox must be a single rigged sculpt.');
  return mesh;
}
function dispose(root: T.Group) {
  const mesh = skin(root);
  mesh.geometry.dispose();
  (mesh.material as T.Material).dispose();
}

describe('Woodland fox sculpt and footfalls', () => {
  it('uses separate, low-detail scene resources and preserves all expressive joints', () => {
    const land = new T.Group();
    const full = animatedFox(land, 0, 0);
    const lite = animatedFox(land, 1, 1, true);
    const other = animatedFox(land, 2, 2);
    const a = skin(full.root),
      b = skin(lite.root),
      c = skin(other.root);
    try {
      expect(a.geometry.index!.count / 3).toBeGreaterThan(5000);
      expect(b.geometry.index!.count / 3).toBeLessThan(2000);
      expect(a.geometry).not.toBe(c.geometry);
      expect(a.material).not.toBe(c.material);
      for (const joint of [
        'neck',
        'head',
        'earL',
        'earR',
        'lidL',
        'lidR',
        'tail',
        'tailTip',
        'legFL',
        'shinFL',
        'pawFL',
        'legBR',
        'shinBR',
        'pawBR',
      ]) {
        expect(a.skeleton.getBoneByName(joint)).toBeDefined();
      }
      const head = b.skeleton.getBoneByName('head')!;
      const before = head.quaternion.clone();
      lite.pose(1.2, true, 1, 1);
      expect(head.quaternion.equals(before)).toBe(true);
    } finally {
      for (const fox of [full, lite, other]) dispose(fox.root);
    }
  });

  it('holds the paws close to the ground in stance while lifting the swing paws', () => {
    const fox = animatedFox(new T.Group(), 0, 0);
    const rig = skin(fox.root).skeleton;
    const pos = new T.Vector3();
    try {
      let lifted = 0;
      for (let i = 0; i < 60; i++) {
        const t = i / 30;
        fox.root.position.z = t * 0.8;
        fox.pose(t, true, 0.8, 0, t * 0.8);
        fox.root.updateMatrixWorld(true);
        const heights = ['pawFL', 'pawFR', 'pawBL', 'pawBR'].map(
          (name) => rig.getBoneByName(name)!.getWorldPosition(pos).y,
        );
        // Resting ankle height is 0.068 m. At least one paw supports every frame.
        expect(Math.min(...heights)).toBeCloseTo(0.068, 2);
        expect(Math.max(...heights)).toBeLessThan(0.14);
        if (Math.max(...heights) > 0.1) lifted++;
      }
      expect(lifted).toBeGreaterThan(20);
    } finally {
      dispose(fox.root);
    }
  });

  it('potters from its actual stop, pauses to sniff and returns without a root-height hop', () => {
    const fox = animatedFox(new T.Group(), -1.65, 1.42);
    const rig = skin(fox.root).skeleton;
    try {
      potterFox(fox, 0, -1.65, 1.42, 0.21, -0.32);
      expect(fox.root.position.toArray()).toEqual([-1.65, 0, 1.42]);
      expect(fox.root.rotation.y).toBeCloseTo(-0.32);
      potterFox(fox, 0.7, -1.65, 1.42, 0.21, -0.32);
      expect(rig.getBoneByName('neck')!.rotation.x).toBeGreaterThan(0.4);
      potterFox(fox, 2.7, -1.65, 1.42, 0.21, -0.32);
      // A left-facing arrival turns left toward the first smell.
      expect(fox.root.position.x).toBeLessThan(-1.65);
      expect(fox.root.position.y).toBe(0);
      potterFox(fox, 10.4, -1.65, 1.42, 0.21, -0.32);
      expect(fox.root.position.toArray()).toEqual([-1.65, 0, 1.42]);
    } finally {
      dispose(fox.root);
    }
  });
});

it('keeps planted paws facing the same way during the pause between circuits', () => {
  const fox = animatedFox(new T.Group(), 0, 0);
  try {
    for (const initial of [-0.32, 0.5]) {
      potterFox(fox, 10.35, 0, 0, 0.21, initial);
      const heading = fox.root.getWorldDirection(new T.Vector3());
      potterFox(fox, 11.31, 0, 0, 0.21, initial);
      expect(fox.root.getWorldDirection(new T.Vector3()).angleTo(heading)).toBeLessThan(0.01);
    }
    const shade = fox.root.getObjectByName('Fox contact shadow')!;
    fox.root.scale.setScalar(0.88);
    fox.root.position.y = 0.2;
    fox.pose(0, true, 1, 0, 0.3, 1, 0.2);
    expect(shade.getWorldPosition(new T.Vector3()).y).toBeCloseTo(0.044 * 0.88);
  } finally {
    dispose(fox.root);
  }
});

it.each([60, 30, 15, 8])('holds a stance through starts and curved travel at %i steps per second', (fps) => {
  const fox = animatedFox(new T.Group(), 0, 0);
  fox.root.scale.setScalar(1.48);
  const paws = ['FL', 'FR', 'BL', 'BR'].map((s) => skin(fox.root).skeleton.getBoneByName('paw' + s)!);
  const starts: (T.Vector3 | undefined)[] = [];
  const low = new T.Vector3();
  let worst = 0,
    contacts = 0,
    steps = 0;
  try {
    for (let i = 0; i < 60 * fps; i++) {
      potterFox(fox, i / fps, 0, 0, 0.19, -0.32);
      fox.root.updateMatrixWorld(true);
      paws.forEach((paw, j) => {
        paw.getWorldPosition(low);
        const lap = (i / fps) % 10.4;
        if ((lap > 5.22 && lap < 6) || lap > 10.02) {
          // Later circuits used to freeze the last swinging paws in midair.
          expect(Math.abs(low.y - 0.068 * 1.48)).toBeLessThan(0.004);
        }
        if (Math.abs(low.y - 0.068 * 1.48) > 0.004) {
          starts[j] = undefined;
          return;
        }
        if (!starts[j]) steps++;
        starts[j] ??= low.clone();
        worst = Math.max(worst, Math.hypot(starts[j]!.x - low.x, starts[j]!.z - low.z));
        contacts++;
      });
    }
    expect(contacts).toBeGreaterThan(2 * 60 * fps);
    expect(steps).toBeGreaterThan(20);
    expect(worst).toBeLessThan(0.005);
  } finally {
    dispose(fox.root);
  }
});
