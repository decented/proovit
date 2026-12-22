import * as T from 'three';
import { expect, it } from 'vitest';
import { apiary, meadow } from '../src/worlds/valley/power/meadow';
import { gridState } from '../src/worlds/valley/power/grid';
import { plant } from '../src/worlds/valley/power/plant';
import { disposeScene } from '../src/worlds/valley/stage';

it.each([0, 1])('keeps wing motion continuous and petals clear at 60 Hz flying to bed %i', (side) => {
  const beds = [[0, 1], [2, 3, 0]];
  const preceding = new T.Group();
  const origin = apiary(preceding, meadow({ beds, side: 1 - side }), true, true, null).bee;
  const { scene, animate } = plant(gridState({
    weather: 5, solar: 2, wind: 2, fusion: 1, stored: 3, lit: 7, flowers: 2, deliveries: 1,
  }), [], 1);
  const site = apiary(scene, meadow({ beds, side }), true, true, { position: origin.position.clone(), yaw: origin.rotation.y });
  disposeScene(preceding);

  const head = site.bee.getObjectByName('Bumble head') as T.Mesh<T.SphereGeometry>;
  const wings = site.bee.children.filter((o): o is T.Mesh<T.SphereGeometry> =>
    o instanceof T.Mesh && o.geometry instanceof T.SphereGeometry && o.geometry.parameters.radius === 0.48,
  );
  const petals: T.Mesh<T.SphereGeometry>[] = [], cores: T.Mesh<T.SphereGeometry>[] = [];
  for (const bed of site.beds) bed.traverse((o) => {
    if (!(o instanceof T.Mesh) || !(o.geometry instanceof T.SphereGeometry)) return;
    if (o.name === 'Bumble blossom centre') cores.push(o);
    else if (o.geometry.parameters.radius === 0.16) petals.push(o);
  });
  expect(wings).toHaveLength(2);
  expect(petals).toHaveLength(25);
  expect(cores).toHaveLength(5);
  const headPoint = new T.Vector3(), flowerPoint = new T.Vector3();
  const parts = site.bee.children.filter((o) => o !== head).map((part) => ({ part, box: new T.Box3() }));
  const min = [Infinity, Infinity], max = [-Infinity, -Infinity];
  const previous = wings.map((wing) => wing.rotation.x);
  let wingStep = 0, contact = 0, coreGap = Infinity, headPetalGap = Infinity, otherPetalGap = Infinity;
  try {
    for (let i = 0; i < 480; i++) {
      animate(i / 60);
      site.move(i / 60);
      wings.forEach((wing, j) => {
        const angle = wing.rotation.x;
        min[j] = Math.min(min[j]!, angle);
        max[j] = Math.max(max[j]!, angle);
        wingStep = Math.max(wingStep, Math.abs(angle - previous[j]!));
        previous[j] = angle;
      });
      head.getWorldPosition(headPoint);
      let closest = Infinity;
      for (const core of cores) {
        core.getWorldPosition(flowerPoint);
        closest = Math.min(closest, headPoint.distanceTo(flowerPoint) - head.geometry.parameters.radius - core.geometry.parameters.radius);
      }
      coreGap = Math.min(coreGap, closest);
      if (Math.abs(closest) < 0.004) contact++;
      for (const part of parts) part.box.setFromObject(part.part);
      for (const petal of petals) {
        petal.getWorldPosition(flowerPoint);
        const radius = petal.geometry.parameters.radius;
        headPetalGap = Math.min(headPetalGap, headPoint.distanceTo(flowerPoint) - head.geometry.parameters.radius - radius);
        for (const part of parts) otherPetalGap = Math.min(otherPetalGap, part.box.distanceToPoint(flowerPoint) - radius);
      }
    }
    for (const [j, value] of max.entries()) expect(value - min[j]!).toBeGreaterThan(0.85);
    expect(wingStep).toBeLessThan(0.14);
    expect(contact).toBeGreaterThanOrEqual(35);
    expect(coreGap).toBeGreaterThanOrEqual(-0.00001);
    expect(headPetalGap).toBeGreaterThan(0);
    expect(otherPetalGap).toBeGreaterThan(0);
  } finally {
    disposeScene(scene);
  }
});
