import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { Zone } from './build';
import { spawnBag, spawnMetalCan, spawnRecyclingCrate, spawnWheelieBin } from './containers';
import { buildDumpster } from './dumpster';
import { buildHouse } from './house';
import { buildShed } from './shed';
import type { Props } from './props';
import { spawnTrash } from './trash';

/** Half-width of the fenced lawn. */
export const YARD_HALF = 14;

export interface Yard {
  spawn: THREE.Vector3;
  /** Places that score the first time the raccoon gets in. */
  zones: Zone[];
  kitchen: Zone;
}

/** The backyard: lawn, fence, house, a shed to climb, and bins full of trash. */
export function buildYard(props: Props): Yard {
  const { scene, world } = props;

  const mat = (color: number, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });

  // --- Ground ---------------------------------------------------------------
  const lawn = new THREE.Mesh(new THREE.BoxGeometry(200, 1, 200), mat(0x2f5d34, 1));
  lawn.position.y = -0.5;
  lawn.receiveShadow = true;
  scene.add(lawn);
  world.createCollider(RAPIER.ColliderDesc.cuboid(100, 0.5, 100).setTranslation(0, -0.5, 0).setFriction(1));

  // --- Fence ------------------------------------------------------------------
  const PLANK = 0.3;
  const perSide = Math.round((YARD_HALF * 2) / PLANK);
  const planks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(PLANK - 0.03, 1, 0.06),
    mat(0x6b4f35),
    perSide * 4,
  );
  planks.castShadow = true;
  planks.receiveShadow = true;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  let n = 0;
  for (let side = 0; side < 4; side++) {
    const alongX = side < 2;
    const sign = side % 2 === 0 ? -1 : 1;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), alongX ? 0 : Math.PI / 2);
    for (let i = 0; i < perSide; i++) {
      const t = -YARD_HALF + PLANK / 2 + i * PLANK;
      const h = 1.5 + Math.sin(i * 12.9898 + side * 78.233) * 0.06;
      p.set(alongX ? t : sign * YARD_HALF, h / 2, alongX ? sign * YARD_HALF : t);
      s.set(1, h, 1);
      planks.setMatrixAt(n++, m.compose(p, q, s));
    }
    // One collider per side, a little taller than the planks.
    const half = alongX ? [YARD_HALF, 0.85, 0.06] : [0.06, 0.85, YARD_HALF];
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(half[0], half[1], half[2]).setTranslation(
        alongX ? 0 : sign * YARD_HALF,
        0.85,
        alongX ? sign * YARD_HALF : 0,
      ),
    );
  }
  scene.add(planks);

  // --- Buildings ----------------------------------------------------------------
  const kitchen = buildHouse(props);
  const zones = [kitchen, buildShed(props), buildDumpster(props, -12.9, 1)];

  // --- Trees ------------------------------------------------------------------
  for (const [x, z] of [
    [-10, 9],
    [10, -6],
  ]) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.4, 10), mat(0x4a3628));
    trunk.position.set(x, 1.2, z);
    trunk.castShadow = true;
    scene.add(trunk);
    world.createCollider(RAPIER.ColliderDesc.cylinder(1.2, 0.34).setTranslation(x, 1.2, z));
    for (let i = 0; i < 3; i++) {
      const leaves = new THREE.Mesh(new THREE.ConeGeometry(2 - i * 0.5, 2.2, 9), mat(0x1f4a2c));
      leaves.position.set(x, 3.1 + i * 1.2, z);
      leaves.castShadow = true;
      scene.add(leaves);
    }
  }

  // --- Loose things to bump into ------------------------------------------------
  const crateGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
  const crateColors = [0xb8894f, 0xa77a43, 0xc49a5d];
  const crate = (x: number, y: number, z: number, i: number) =>
    props.add(
      new THREE.Mesh(crateGeo, mat(crateColors[i % crateColors.length])),
      RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z),
      [RAPIER.ColliderDesc.cuboid(0.25, 0.25, 0.25).setDensity(12).setFriction(0.7)],
      { label: 'crate', radius: 0.3, mess: 10 },
    );

  // A pyramid begging to be knocked over.
  let c = 0;
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 3 - row; i++) {
      crate(-5 + (i - (2 - row) / 2) * 0.52, 0.25 + row * 0.5, 3, c++);
    }
  }
  for (const [x, z] of [
    [-8, -3],
    [1, 10],
  ]) {
    crate(x, 0.25, z, c++);
  }

  const ballGeo = new THREE.SphereGeometry(0.35, 20, 14);
  for (const [x, z, color] of [
    [-2.5, 7, 0x4f8fe0],
    [9, -3, 0xe0c43f],
  ]) {
    props.add(
      new THREE.Mesh(ballGeo, mat(color, 0.5)),
      RAPIER.RigidBodyDesc.dynamic().setTranslation(x, 0.35, z),
      [RAPIER.ColliderDesc.ball(0.35).setDensity(2).setRestitution(0.85).setFriction(0.6)],
      { label: 'ball', radius: 0.35 },
    );
  }

  // --- Garbage --------------------------------------------------------------------
  // The bins live along the side of the house, out by the back door.
  spawnMetalCan(props, 4.4, -7.4, ['can', 'apple', 'paper', 'banana', 'bottle', 'pizza', 'carton', 'fish', 'can', 'donut'], false);
  spawnMetalCan(props, 5.4, -7.6, ['drumstick', 'can', 'pizza', 'paper', 'apple', 'bottle', 'donut', 'banana', 'fish', 'carton'], true);
  spawnWheelieBin(props, 6.6, -7.5, 0, ['pizzaBox', 'pizza', 'can', 'drumstick', 'carton', 'banana', 'paper', 'donut', 'apple', 'fish', 'bottle', 'pizza']);
  spawnRecyclingCrate(props, 0.2, -7.3, 0.2, ['bottle', 'can', 'can', 'bottle', 'can', 'bottle']);

  spawnBag(props, 3.5, 0.3, -6.9, ['banana', 'can', 'paper', 'fish', 'apple', 'carton', 'pizza']);
  // This one is strapped shut: the cord has to be bitten through first.
  spawnMetalCan(props, 7.9, -7.6, ['pizza', 'drumstick', 'donut', 'can', 'fish', 'apple', 'cake', 'bottle', 'banana', 'pizza'], true, true);
  spawnBag(props, 8.9, 0.3, -7.0, ['donut', 'paper', 'bottle', 'drumstick', 'can', 'apple', 'paper', 'banana']);
  spawnBag(props, 7.3, 0.3, -6.3, ['pizza', 'can', 'can', 'fish', 'carton', 'donut']);
  spawnBag(props, 2, 0.3, 1, ['apple', 'drumstick', 'paper', 'can', 'banana', 'pizza', 'bottle']);

  // A few loose scraps so there is something to eat straight away.
  spawnTrash(props, 'pizza', { x: 0.6, y: 0.1, z: 3 });
  spawnTrash(props, 'can', { x: -1, y: 0.1, z: 2.5 });
  spawnTrash(props, 'donut', { x: 3, y: 0.1, z: -3 });

  // --- Sky ----------------------------------------------------------------------
  const starPos = new Float32Array(600 * 3);
  for (let i = 0; i < 600; i++) {
    // Random points on the upper half of a big sphere.
    const u = Math.random() * Math.PI * 2;
    const v = Math.acos(Math.random() * 0.95 + 0.05);
    starPos[i * 3] = Math.sin(v) * Math.cos(u) * 220;
    starPos[i * 3 + 1] = Math.cos(v) * 220;
    starPos[i * 3 + 2] = Math.sin(v) * Math.sin(u) * 220;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  scene.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, sizeAttenuation: false, fog: false }),
    ),
  );
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(9, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xf2f0dc, fog: false }),
  );
  moon.position.set(-90, 130, 60);
  scene.add(moon);

  return { spawn: new THREE.Vector3(0, 0.6, 5), zones, kitchen };
}
