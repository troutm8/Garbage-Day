import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { type Vec3, type Zone, mat, wall } from './build';
import { spawnBag, spawnMetalCan, spawnRecyclingCrate, spawnWheelieBin } from './containers';
import type { Prop, Props } from './props';
import { GATE, YARD_HALF } from './yard';

/** The street runs along x, out past the front fence. */
export const STREET = {
  /** How far the street goes either way before it is closed off. */
  halfLength: 46,
  /** The front fence line. */
  fenceZ: -YARD_HALF,
  nearKerbZ: -16.8,
  farKerbZ: -24.8,
  /** The hedge along the far side. */
  farEdgeZ: -27.6,
  /** Where the truck drives. */
  laneZ: -20.8,
};

export interface Street {
  zone: Zone;
  /** Turn the street lamps on or off. */
  setLamps(on: boolean): void;
}

const FOOD = ['pizza', 'apple', 'banana', 'fish', 'donut', 'drumstick'];
const JUNK = ['can', 'bottle', 'paper', 'carton'];

/** A small repeatable random source, so every night starts the same. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Is this something the garbage truck takes: a bin, a bag or a recycling crate? */
export function isCollectable(prop: Prop) {
  return prop.tipHeight > 0 || prop.contents !== null || prop.label === 'recycling crate';
}

/** The street out front: road, pavements, the neighbours, and their bins at the kerb. */
export function buildStreet(props: Props): Street {
  const { scene, world } = props;
  const L = STREET.halfLength;
  const random = seeded(20);

  const slab = (min: Vec3, max: Vec3, material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(max[0] - min[0], max[1] - min[1], max[2] - min[2]), material);
    mesh.position.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  /** Keeps the raccoon in without being seen. */
  const barrier = (min: Vec3, max: Vec3) =>
    world.createCollider(
      RAPIER.ColliderDesc.cuboid((max[0] - min[0]) / 2, (max[1] - min[1]) / 2, (max[2] - min[2]) / 2).setTranslation(
        (min[0] + max[0]) / 2,
        (min[1] + max[1]) / 2,
        (min[2] + max[2]) / 2,
      ),
    );

  // --- Road and pavements (drawn only; the lawn's collider is the ground) ------
  const far = 110;
  slab([-far, 0, STREET.farKerbZ], [far, 0.012, STREET.nearKerbZ], mat(0x24262b, 0.95));
  const paving = mat(0x777b80, 1);
  slab([-far, 0, STREET.nearKerbZ], [far, 0.03, STREET.fenceZ - 0.1], paving);
  slab([-far, 0, STREET.farEdgeZ], [far, 0.03, STREET.farKerbZ], paving);
  const paint = mat(0xd8d2b0, 0.8);
  for (let x = -far + 2; x < far; x += 6) slab([x, 0.012, STREET.laneZ - 0.07], [x + 2.6, 0.018, STREET.laneZ + 0.07], paint);

  // --- Edges ---------------------------------------------------------------------
  const hedge = mat(0x1d4226, 1);
  // The neighbours' front hedges either side of our fence.
  wall(props, [-far, 0, STREET.fenceZ - 0.35], [-YARD_HALF, 1.5, STREET.fenceZ + 0.35], hedge);
  wall(props, [YARD_HALF, 0, STREET.fenceZ - 0.35], [far, 1.5, STREET.fenceZ + 0.35], hedge);
  // The far side.
  wall(props, [-far, 0, STREET.farEdgeZ - 0.7], [far, 1.5, STREET.farEdgeZ], hedge);
  // Nobody jumps a hedge, and the street is closed at both ends.
  barrier([-far, 1.5, STREET.fenceZ - 0.2], [-YARD_HALF, 9, STREET.fenceZ + 0.2]);
  barrier([YARD_HALF, 1.5, STREET.fenceZ - 0.2], [far, 9, STREET.fenceZ + 0.2]);
  barrier([-far, 1.5, STREET.farEdgeZ - 0.6], [far, 9, STREET.farEdgeZ - 0.2]);
  barrier([-L - 0.4, 0, STREET.farEdgeZ], [-L, 9, STREET.fenceZ]);
  barrier([L, 0, STREET.farEdgeZ], [L + 0.4, 9, STREET.fenceZ]);
  // Striped trestles so the closed ends make sense.
  const trestle = mat(0xe8e2d2, 0.7);
  const stripe = mat(0xd8452a, 0.7);
  for (const x of [-L - 0.2, L + 0.2]) {
    for (let z = STREET.farEdgeZ + 1; z < STREET.fenceZ - 0.6; z += 3.1) {
      slab([x - 0.06, 0.55, z], [x + 0.06, 0.95, z + 2.6], trestle);
      for (let i = 0; i < 3; i++) slab([x - 0.07, 0.55, z + 0.3 + i * 0.85], [x + 0.07, 0.95, z + 0.65 + i * 0.85], stripe);
      for (const dz of [0.15, 2.45]) slab([x - 0.25, 0, z + dz - 0.04], [x + 0.25, 0.95, z + dz + 0.04], trestle);
    }
  }

  // --- The neighbours --------------------------------------------------------------
  const lit = new THREE.MeshStandardMaterial({ color: 0xffe9a8, emissive: 0xffd36b, emissiveIntensity: 0.9 });
  const dark = mat(0x161a26, 0.4);
  const house = (x: number, z: number, width: number, depth: number, color: number, roofColor: number) => {
    const height = 3.4 + random() * 0.8;
    wall(props, [x - width / 2, 0, z - depth / 2], [x + width / 2, height, z + depth / 2], mat(color));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(width, depth) / 2 + 0.3, 2.2, 4), mat(roofColor));
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(width / depth > 1 ? 1 : width / depth, 1, 1);
    roof.position.set(x, height + 1.1, z);
    roof.castShadow = true;
    scene.add(roof);
    // Windows front and back, and a front door facing the street.
    for (const side of [-1, 1]) {
      const wz = z + side * (depth / 2 + 0.01);
      for (const wx of [-width / 4, width / 4]) {
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.1), random() < 0.45 ? lit : dark);
        pane.position.set(x + wx, 2, wz);
        if (side < 0) pane.rotation.y = Math.PI;
        scene.add(pane);
      }
    }
    const streetSide = z > STREET.laneZ ? -1 : 1;
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2), mat(0x3a2a22, 0.7));
    door.position.set(x, 1, z + streetSide * (depth / 2 + 0.012));
    if (streetSide < 0) door.rotation.y = Math.PI;
    scene.add(door);
  };
  const palette: [number, number][] = [
    [0xb9a184, 0x4a3030],
    [0x8ea3a8, 0x2e3a44],
    [0xc2b8a0, 0x3b3b3b],
    [0xa88f8f, 0x4a3324],
  ];
  // Our side: beside the yard, behind their hedges.
  [-38, -23, 23, 38].forEach((x, i) => house(x, -8.6, 10, 8, ...palette[i % 4]));
  // The far side, set back behind small front lawns.
  [-34, -11.5, 11.5, 34].forEach((x, i) => house(x, -34, 12, 8, ...palette[(i + 2) % 4]));

  // --- Street lamps -------------------------------------------------------------------
  const lamps: { light: THREE.PointLight; bulb: THREE.MeshStandardMaterial }[] = [];
  const steel = mat(0x30343a, 0.5);
  for (const x of [-30, 0, 30]) {
    const z = STREET.nearKerbZ + 0.5;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 5, 8), steel);
    pole.position.set(x, 2.5, z);
    pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.5), steel);
    arm.position.set(x, 4.95, z - 0.7);
    const bulb = new THREE.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffc878, emissiveIntensity: 2 });
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.5), bulb);
    head.position.set(x, 4.88, z - 1.3);
    scene.add(pole, arm, head);
    world.createCollider(RAPIER.ColliderDesc.cylinder(2.5, 0.1).setTranslation(x, 2.5, z));
    const light = new THREE.PointLight(0xffc878, 60, 22, 1.6);
    light.position.set(x, 4.7, z - 1.3);
    scene.add(light);
    lamps.push({ light, bulb });
  }

  // --- Bins out for collection ------------------------------------------------------------
  const pick = (n: number) => {
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
      const from = random() < 0.6 ? FOOD : JUNK;
      out.push(from[Math.floor(random() * from.length)]);
    }
    return out;
  };
  const nearZ = STREET.nearKerbZ + 0.75;
  const farZ = STREET.farKerbZ - 0.75;
  // Wheelie bins open towards the road.
  const nearYaw = Math.PI;
  const farYaw = 0;

  spawnWheelieBin(props, -36.5, nearZ, nearYaw, pick(8));
  spawnBag(props, -35.3, 0.3, nearZ, pick(6));

  spawnMetalCan(props, -22.6, nearZ, pick(8), true);
  spawnMetalCan(props, -21.6, nearZ + 0.1, pick(8), false);

  spawnWheelieBin(props, 21.5, nearZ, nearYaw, pick(8));
  spawnRecyclingCrate(props, 22.8, nearZ, 0.1, ['bottle', 'can', 'bottle', 'can', 'carton']);

  spawnMetalCan(props, 36, nearZ, pick(8), true);
  spawnBag(props, 37.1, 0.3, nearZ + 0.2, pick(6));
  spawnBag(props, 37.9, 0.3, nearZ - 0.2, pick(6));

  spawnWheelieBin(props, -31, farZ, farYaw, pick(8));
  spawnWheelieBin(props, -29.9, farZ, farYaw, pick(8));

  spawnMetalCan(props, -10.5, farZ, pick(8), false);
  spawnRecyclingCrate(props, -9.3, farZ, -0.15, ['can', 'can', 'bottle', 'paper', 'bottle']);
  spawnBag(props, -11.6, 0.3, farZ, pick(6));

  spawnWheelieBin(props, 9.5, farZ, farYaw, pick(8));
  spawnMetalCan(props, 10.7, farZ, pick(8), true);

  spawnBag(props, 29, 0.3, farZ, pick(6));
  spawnBag(props, 29.9, 0.3, farZ - 0.2, pick(6));
  spawnBag(props, 30.7, 0.3, farZ + 0.1, pick(6));
  spawnRecyclingCrate(props, 31.9, farZ, 0, ['bottle', 'bottle', 'can', 'carton', 'can']);

  // --- Traffic cones round a hole in the road ----------------------------------------------
  const coneMat = mat(0xf26a1b, 0.6);
  const bandMat = mat(0xf2f2f2, 0.6);
  slab([-3.2, 0.012, STREET.laneZ + 1.6], [-1.4, 0.02, STREET.laneZ + 3], mat(0x101114, 1));
  for (const [x, z] of [
    [-3.5, STREET.laneZ + 1.4],
    [-1.1, STREET.laneZ + 1.4],
    [-3.5, STREET.laneZ + 3.2],
    [-1.1, STREET.laneZ + 3.2],
  ]) {
    const cone = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.55, 12), coneMat);
    body.position.y = 0.03;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.115, 0.1, 12), bandMat);
    band.position.y = 0.03;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.4), coneMat);
    foot.position.y = -0.255;
    cone.add(body, band, foot);
    props.add(
      cone,
      RAPIER.RigidBodyDesc.dynamic().setTranslation(x, 0.28, z),
      [
        RAPIER.ColliderDesc.cuboid(0.2, 0.02, 0.2).setTranslation(0, -0.255, 0).setMass(0.9).setFriction(0.9),
        RAPIER.ColliderDesc.cone(0.275, 0.16).setTranslation(0, 0.03, 0).setMass(0.5).setFriction(0.8),
      ],
      { label: 'traffic cone', radius: 0.3, mess: 10 },
    );
  }

  return {
    zone: {
      label: 'Hit the street',
      points: 50,
      goal: 'street',
      min: [-L, -1, STREET.farEdgeZ],
      max: [L, 4, STREET.fenceZ - 0.6],
    },
    setLamps(on) {
      for (const l of lamps) {
        l.light.intensity = on ? 60 : 0;
        l.bulb.emissiveIntensity = on ? 2 : 0;
      }
    },
  };
}

/** Is this point at the kerb, where the bin crew will pick things up? */
export function atKerb(z: number) {
  return z < STREET.fenceZ - 0.2 && z > STREET.farEdgeZ;
}

export { GATE };
