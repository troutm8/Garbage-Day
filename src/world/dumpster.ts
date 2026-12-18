import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { type Zone, mat, wall } from './build';
import { spawnBag } from './containers';
import type { Props } from './props';
import { spawnTrash } from './trash';

/**
 * A steel dumpster: too tall to jump into from the ground and too heavy to
 * tip, so the way in is to climb something. The jackpot.
 */
export function buildDumpster(props: Props, cx: number, cz: number): Zone {
  const HX = 0.7;
  const HZ = 1.3;
  const H = 1.3;
  const T = 0.08;
  const FLOOR = 0.3;
  const steel = mat(0x2c4a6e, 0.6);
  wall(props, [cx - HX, 0, cz - HZ], [cx - HX + T, H, cz + HZ], steel);
  wall(props, [cx + HX - T, 0, cz - HZ], [cx + HX, H, cz + HZ], steel);
  wall(props, [cx - HX, 0, cz - HZ], [cx + HX, H, cz - HZ + T], steel);
  wall(props, [cx - HX, 0, cz + HZ - T], [cx + HX, H, cz + HZ], steel);
  wall(props, [cx - HX, 0, cz - HZ], [cx + HX, FLOOR, cz + HZ], steel);
  // Rim and ribs, for looks.
  const dark = mat(0x1f3550, 0.6);
  for (const sz of [-0.6, 0, 0.6]) {
    for (const side of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.05, H * 0.8, 0.08), dark);
      rib.position.set(cx + side * (HX + 0.025), H * 0.45, cz + sz);
      props.scene.add(rib);
    }
  }

  // Loose trash on the bottom, bags on top.
  const loose = [
    'pizza', 'drumstick', 'can', 'donut', 'fish', 'bottle', 'cake', 'apple',
    'carton', 'pizza', 'banana', 'drumstick', 'paper', 'donut', 'jar', 'pizzaBox',
  ];
  loose.forEach((kind, i) => {
    spawnTrash(props, kind, {
      x: cx - 0.35 + (i % 3) * 0.35,
      y: FLOOR + 0.15 + Math.floor(i / 9) * 0.2,
      z: cz - 0.95 + (Math.floor(i / 3) % 3) * 0.6 + (i >= 9 ? 0.3 : 0),
    });
  });
  spawnBag(props, cx - 0.15, FLOOR + 0.75, cz - 0.7, ['fish', 'can', 'pizza', 'apple', 'paper', 'donut', 'bottle']);
  spawnBag(props, cx + 0.15, FLOOR + 0.75, cz, ['drumstick', 'carton', 'banana', 'can', 'pizza', 'jar']);
  spawnBag(props, cx - 0.1, FLOOR + 0.75, cz + 0.7, ['donut', 'cake', 'can', 'fish', 'paper', 'drumstick', 'apple']);

  // Cardboard boxes: one already against the side, more nearby to drag over.
  const boxGeo = new THREE.BoxGeometry(0.55, 0.55, 0.55);
  const cardboard = mat(0xb8956a);
  for (const [x, z] of [
    [cx + HX + 0.3, cz + 0.5],
    [cx + HX + 1.3, cz - 1.4],
    [cx + HX + 0.9, cz + 2.2],
  ]) {
    props.add(
      new THREE.Mesh(boxGeo, cardboard),
      RAPIER.RigidBodyDesc.dynamic().setTranslation(x, 0.28, z),
      [RAPIER.ColliderDesc.cuboid(0.275, 0.275, 0.275).setDensity(10).setFriction(0.9)],
      { label: 'cardboard box', radius: 0.32, mess: 10 },
    );
  }

  return {
    label: 'Dumpster diving',
    points: 75,
    goal: 'dumpster',
    min: [cx - HX + T, FLOOR, cz - HZ + T],
    max: [cx + HX - T, H + 0.2, cz + HZ - T],
  };
}
