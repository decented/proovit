import { it, expect } from 'vitest';
import { Box3, Scene, Vector3 } from 'three';
import { buildVisitor } from '../src/world/models/characters';
import { train } from '../src/worlds/countryside/track';
import { passengerSeconds, passengerPath } from '../src/worlds/countryside/boarding';
import { craneTravel, hoistMs } from '../src/worlds/countryside/hoist';

it('clears the coach ceiling even for the tallest passenger on the steps', () => {
  const coach = train(new Scene()).coach.root;
  const top = coach.children.find((c) => c.name === 'Coach ceiling');
  const floor = new Box3().setFromObject(top!).min.y;
  const people = Array.from({ length: 4 }, (_, i) => buildVisitor(8127 + i * 59, i === 2));
  const bounds = new Box3();
  let tallest = 0;
  for (let i = 0; i < 4; i++) {
    const person = people[i]!;
    const stand = new Vector3(-2.05, 0.31, 0.63);
    for (let frame = 0; frame <= passengerSeconds(4) * 30; frame++) {
      const path = passengerPath(
        frame / 30,
        true,
        4,
        i,
        stand,
        new Vector3(-1.22, 0.31, 0),
        new Vector3(-0.23, 0.8, 0),
        0,
      );
      if (path.seated) break;
      person.root.position.copy(path.location);
      person.root.rotation.y = path.yaw;
      person.motion.update(1 / 30, path.speed ? 'walk' : 'idle', false, path.speed);
      if (path.location.x < -1.05) continue;
      person.root.updateMatrixWorld(true);
      tallest = Math.max(tallest, bounds.setFromObject(person.root, true).max.y);
    }
  }
  expect(tallest).toBeLessThan(floor);
});
it('attaches before lifting, clears side rails and settles at the exact wagon and platform heights', () => {
  for (let i = 0; i <= hoistMs; i += 10) {
    const pose = craneTravel(i, true);
    const other = craneTravel(hoistMs - i, false);
    expect(other.height).toBeCloseTo(pose.height);
    if (pose.across > 0 && pose.across < 1) expect(pose.height).toBeGreaterThan(1.32);
    if (pose.grip < 1) expect(pose.height).toBeCloseTo(pose.across === 0 ? 0.31 : 0.9);
  }
});

// Test the apparent cab overlap in the portrait unloading shot in the
// locomotive's own frame. The cab's rear corners are the closest point.
it('keeps the lifted load clear of the cab even when unloading alongside fresh stock', async () => {
  const { stationDistance } = await import('../src/worlds/countryside/line');
  const { freightPiece, placeFreight } = await import('../src/worlds/countryside/track');
  const trainSet = train(new Scene());
  const clearance = new Box3(new Vector3(-0.66, 0.64, -1.59), new Vector3(0.66, 2.12, -0.29));
  const piece = freightPiece('produce');
  const cargoBox = new Box3().setFromObject(piece);
  let collisions = 0;
  for (const at of ['village', 'farm', 'factory'] as const) {
    for (const heading of [-1, 1] as const) {
      trainSet.pose(stationDistance({ at, heading }), 0, false, true);
      trainSet.wagon.updateMatrixWorld();
      trainSet.engine.updateMatrixWorld();
      const relative = trainSet.engine.matrixWorld.clone().invert().multiply(trainSet.wagon.matrixWorld);
      for (let i = 0; i < 4; i++) {
        placeFreight(piece, i);
        const origin = piece.position.clone();
        for (let ms = 0; ms <= hoistMs; ms += 10) {
          const { across, height } = craneTravel(ms, false);
          piece.position.copy(origin);
          piece.position.y = height;
          piece.position.x -= (1 - across) * 2.43 * heading;
          if (at !== 'factory') piece.position.z += (1 - across) * 1.88;
          piece.updateMatrix();
          const transformed = cargoBox.clone().applyMatrix4(relative.clone().multiply(piece.matrix));
          if (transformed.intersectsBox(clearance)) collisions++;
        }
      }
    }
  }
  expect(collisions).toBe(0);
});
