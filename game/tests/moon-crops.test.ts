import * as T from 'three';
import { describe, expect, it } from 'vitest';
import { bedCell, seedling } from '../src/worlds/valley/moon/art';
import type { Crop } from '../src/worlds/valley/moon/model';

const MAGENTA = 0xc25d95;
const RED = 0xf05d4f;
const crops: Crop[] = ['lettuce', 'radish', 'strawberry'];
const views = {
  overhead: new T.Vector3(0, -1, 0),
  front: new T.Vector3(0, -1, -1).normalize(),
  lowFront: new T.Vector3(0, -0.6, -0.8),
};
// Seedling-local soil height: the raised bed, and the higher soil of a pot.
const soils = { bed: -0.08, pot: 0.052 };

const colourOf = (o: T.Object3D) => ((o as T.Mesh).material as T.MeshStandardMaterial).color.getHex();
function meshes(root: T.Object3D) {
  const found: T.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof T.Mesh) found.push(o);
  });
  return found;
}

// Orthographic picture of the first surface hit by each ray.
function picture(root: T.Object3D, direction: T.Vector3, targetY: number) {
  root.updateMatrixWorld(true);
  const right = new T.Vector3(1, 0, 0);
  const up = new T.Vector3(0, -direction.z, direction.y);
  const ray = new T.Raycaster();
  return Array.from({ length: 56 }, (_, row) =>
    Array.from({ length: 56 }, (_, col) => {
      const origin = new T.Vector3(0, targetY, 0)
        .addScaledVector(direction, -3)
        .addScaledVector(right, (col - 27.5) * 0.02)
        .addScaledVector(up, (row - 27.5) * 0.02);
      ray.set(origin, direction);
      const hit = ray.intersectObject(root, true)[0];
      return hit ? colourOf(hit.object) : null;
    }),
  );
}

function blobs(image: Array<Array<number | null>>, colour: number) {
  const open = image.map((row) => row.map((value) => value === colour));
  const sizes: number[] = [];
  const fill = (r: number, c: number): number => {
    if (!open[r]?.[c]) return 0;
    open[r]![c] = false;
    return 1 + fill(r + 1, c) + fill(r - 1, c) + fill(r, c + 1) + fill(r, c - 1);
  };
  for (let r = 0; r < image.length; r++)
    for (let c = 0; c < image.length; c++) {
      const size = fill(r, c);
      if (size >= 8) sizes.push(size);
    }
  return sizes;
}

function planted(crop: Crop, soil: number) {
  const root = new T.Group();
  const plant = seedling(root, crop);
  plant.position.set(0, 0, 0);
  const ground = new T.Mesh(new T.BoxGeometry(0.44, 0.02, 0.44), new T.MeshStandardMaterial({ color: 0x000001 }));
  ground.position.y = soil - 0.01;
  root.add(ground);
  return root;
}

const share = (image: Array<Array<number | null>>, colour: number) => {
  const plant = image.flat().filter((value) => value !== null && value !== 0x000001);
  return plant.filter((value) => value === colour).length / plant.length;
};

describe('moon crop silhouettes', () => {
  for (const [soilName, soil] of Object.entries(soils))
    for (const [viewName, direction] of Object.entries(views))
      it(`shows distinct crops in a ${soilName}, ${viewName}`, () => {
        const lettuce = picture(planted('lettuce', soil), direction, 0.15);
        const radish = picture(planted('radish', soil), direction, 0.15);
        const berry = picture(planted('strawberry', soil), direction, 0.15);
        expect(share(lettuce, MAGENTA) + share(lettuce, RED)).toBe(0);
        expect(share(radish, MAGENTA)).toBeGreaterThan(0.25);
        expect(share(berry, RED)).toBeGreaterThan(0.12);
        expect(blobs(berry, RED).length).toBe(3);
      });

  it('stays visible inside a real bed cell', () => {
    for (const direction of Object.values(views)) {
      const radish = bedCell(new T.Group(), 0, 0, 'radish', false);
      expect(blobs(picture(radish, direction, 0.4), MAGENTA)[0]).toBeGreaterThan(60);
      const berry = bedCell(new T.Group(), 0, 0, 'strawberry', false);
      expect(blobs(picture(berry, direction, 0.4), RED).length).toBe(3);
    }
  });

  it('keeps transform, footprint, soil contact and budget', () => {
    for (const crop of crops) {
      const parent = new T.Group();
      const plant = seedling(parent, crop, 0.5);
      expect(plant.parent).toBe(parent);
      expect(plant.position.toArray()).toEqual([0, 0.09, 0]);
      expect(plant.scale.toArray()).toEqual([0.5, 0.5, 0.5]);
      plant.position.set(0, 0, 0);
      plant.scale.setScalar(1);
      parent.updateMatrixWorld(true);
      let triangles = 0;
      const point = new T.Vector3();
      for (const m of meshes(plant)) {
        const position = m.geometry.getAttribute('position');
        triangles += (m.geometry.index?.count ?? position.count) / 3;
        for (let i = 0; i < position.count; i++) {
          point.fromBufferAttribute(position, i).applyMatrix4(m.matrixWorld);
          expect(Math.hypot(point.x, point.z)).toBeLessThanOrEqual(0.44);
          expect(point.y).toBeLessThanOrEqual(0.5);
          expect(point.y).toBeGreaterThanOrEqual(-0.1);
        }
        if (colourOf(m) === RED || colourOf(m) === MAGENTA)
          expect(new T.Box3().setFromObject(m, true).min.y).toBeLessThanOrEqual(-0.075);
      }
      expect(new T.Box3().setFromObject(plant, true).min.y).toBeLessThanOrEqual(-0.075);
      expect(meshes(plant).length).toBeLessThanOrEqual(8);
      expect(triangles).toBeLessThanOrEqual(2000);
    }
  });
});
