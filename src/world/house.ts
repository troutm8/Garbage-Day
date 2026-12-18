import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { type Zone, hinge, mat, panel, unfix, wall } from './build';
import { spawnMetalCan } from './containers';
import type { Props } from './props';
import { spawnTrash } from './trash';

// The house fills x -9..3, z -13.5..-8.5. The kitchen is the room carved out
// of its middle, behind the back door.
const K = { x0: -6, x1: 0, z0: -13, z1: -8.7, top: 2.8 };
const DOOR_X = -3;
/** The pet-door hole in the back door. */
const FLAP = { half: 0.35, top: 0.65 };

/** The house, its kitchen, and the pet door that leads into it. */
export function buildHouse(props: Props): Zone {
  const { scene } = props;
  const siding = mat(0x8d9aa8);

  // --- Shell: solid blocks around the kitchen -----------------------------------
  wall(props, [-9, 0, -13.5], [K.x0, 5, -8.5], siding);
  wall(props, [K.x1, 0, -13.5], [3, 5, -8.5], siding);
  wall(props, [K.x0, 0, -13.5], [K.x1, 5, K.z0], siding);
  wall(props, [K.x0, K.top, K.z0], [K.x1, 5, -8.5], siding);
  // Front wall, with a hole at the bottom of the door.
  wall(props, [K.x0, 0, K.z1], [DOOR_X - FLAP.half, K.top, -8.5], siding);
  wall(props, [DOOR_X + FLAP.half, 0, K.z1], [K.x1, K.top, -8.5], siding);
  wall(props, [DOOR_X - FLAP.half, FLAP.top, K.z1], [DOOR_X + FLAP.half, K.top, -8.5], siding);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(1, 2.4, 4), mat(0x3b2f2f));
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(9.4, 1, 4.6);
  roof.position.set(-3, 6.2, -11);
  roof.castShadow = true;
  scene.add(roof);

  // --- Outside: windows, door, porch light -----------------------------------------
  const glow = new THREE.MeshStandardMaterial({ color: 0xffd28a, emissive: 0xffb860, emissiveIntensity: 1.4 });
  for (const x of [-7.5, 1.5]) panel(props, 1.6, 1.3, [x, 2.6, -8.49], [0, 0, 0], glow);

  const doorMat = mat(0x4a3324);
  panel(props, 1.1, 2.3 - FLAP.top, [DOOR_X, (2.3 + FLAP.top) / 2, -8.49], [0, 0, 0], doorMat);
  for (const side of [-1, 1]) {
    panel(props, 0.55 - FLAP.half, FLAP.top, [DOOR_X + side * (FLAP.half + 0.55) / 2, FLAP.top / 2, -8.49], [0, 0, 0], doorMat);
  }
  panel(props, 1.6, 1, [DOOR_X, 0.012, -7.9], [-Math.PI / 2, 0, 0], mat(0x7a5a3a)); // doormat

  const porch = new THREE.PointLight(0xffb060, 40, 16);
  porch.position.set(DOOR_X, 2.9, -7.6);
  scene.add(porch);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), glow);
  bulb.position.set(DOOR_X, 2.9, -8.35);
  scene.add(bulb);

  // --- The pet flap: a light panel hinged along its top edge -------------------------
  const flapH = FLAP.top - 0.04;
  const flap = props.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(FLAP.half * 2 - 0.04, flapH, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.3, transparent: true, opacity: 0.8 }),
    ),
    RAPIER.RigidBodyDesc.dynamic().setTranslation(DOOR_X, flapH / 2 + 0.02, -8.6).setAngularDamping(2).setCcdEnabled(true),
    [RAPIER.ColliderDesc.cuboid(FLAP.half - 0.02, flapH / 2, 0.015).setMass(0.4).setFriction(0.2)],
    { label: 'pet door', radius: 0.3, mess: 0 },
  );
  hinge(props, flap, [DOOR_X, FLAP.top, -8.6], [0, flapH / 2 + 0.02, 0], [1, 0, 0], 1.5);

  // --- Kitchen interior -----------------------------------------------------------------
  const cream = mat(0xe9dcc0);
  const kw = K.x1 - K.x0;
  const kd = K.z1 - K.z0;
  const kcx = (K.x0 + K.x1) / 2;
  const kcz = (K.z0 + K.z1) / 2;
  panel(props, kw, kd, [kcx, 0.01, kcz], [-Math.PI / 2, 0, 0], mat(0xb9a58a, 0.6)); // floor tiles
  panel(props, kw, kd, [kcx, K.top - 0.01, kcz], [Math.PI / 2, 0, 0], cream);
  panel(props, kw, K.top, [kcx, K.top / 2, K.z0 + 0.01], [0, 0, 0], cream);
  panel(props, kd, K.top, [K.x0 + 0.01, K.top / 2, kcz], [0, Math.PI / 2, 0], cream);
  panel(props, kd, K.top, [K.x1 - 0.01, K.top / 2, kcz], [0, -Math.PI / 2, 0], cream);

  const lamp = new THREE.PointLight(0xfff0d8, 7, 10);
  lamp.position.set(kcx, 2.4, kcz);
  scene.add(lamp);

  // Fridge: a hollow cabinet in the back-left corner with a door that pulls open.
  const white = mat(0xe6e9ec, 0.4);
  const F = { x0: -5.9, x1: -5.0, z0: -13, z1: -12.2, h: 1.8, t: 0.08 };
  wall(props, [F.x0, 0, F.z0], [F.x0 + F.t, F.h, F.z1], white);
  wall(props, [F.x1 - F.t, 0, F.z0], [F.x1, F.h, F.z1], white);
  wall(props, [F.x0, 0, F.z0], [F.x1, F.h, F.z0 + F.t], white);
  wall(props, [F.x0, F.h - F.t, F.z0], [F.x1, F.h, F.z1], white);
  wall(props, [F.x0, 0, F.z0], [F.x1, F.t, F.z1], white);
  wall(props, [F.x0, 0.85, F.z0], [F.x1, 0.85 + 0.04, F.z1 - 0.05], white); // shelf
  const fridgeGlow = new THREE.MeshStandardMaterial({ color: 0xdff3ff, emissive: 0xbfe6ff, emissiveIntensity: 0.9 });
  panel(props, F.x1 - F.x0 - 2 * F.t, F.h - 2 * F.t, [(F.x0 + F.x1) / 2, F.h / 2, F.z0 + F.t + 0.01], [0, 0, 0], fridgeGlow);

  const fdw = F.x1 - F.x0;
  const doorMesh = new THREE.Group();
  doorMesh.add(new THREE.Mesh(new THREE.BoxGeometry(fdw, F.h, 0.06), white));
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.05), mat(0x8a9097, 0.4));
  handle.position.set(fdw / 2 - 0.1, -0.35, 0.05);
  doorMesh.add(handle);
  const fridgeDoor = props.add(
    doorMesh,
    RAPIER.RigidBodyDesc.fixed().setTranslation((F.x0 + F.x1) / 2, F.h / 2 + 0.01, F.z1 + 0.035),
    [RAPIER.ColliderDesc.cuboid(fdw / 2, F.h / 2 - 0.01, 0.03).setMass(4).setFriction(0.4)],
    {
      label: 'fridge door',
      radius: 0.45,
      mess: 0,
      handles: [new THREE.Vector3(fdw / 2 - 0.1, -0.4, 0.06)],
      onGrab: () => {
        unfix(fridgeDoor);
        props.award('Opened the fridge', 40);
      },
    },
  );
  hinge(props, fridgeDoor, [F.x0, F.h / 2 + 0.01, F.z1 + 0.035], [-fdw / 2, 0, 0], [0, 1, 0], 2.2);

  const fx = (F.x0 + F.x1) / 2;
  const fz = (F.z0 + F.z1) / 2;
  spawnTrash(props, 'cake', { x: fx, y: 0.2, z: fz });
  spawnTrash(props, 'drumstick', { x: fx - 0.2, y: 0.2, z: fz + 0.2 });
  spawnTrash(props, 'pizza', { x: fx + 0.2, y: 0.35, z: fz + 0.15 });
  spawnTrash(props, 'donut', { x: fx - 0.15, y: 1.0, z: fz });
  spawnTrash(props, 'carton', { x: fx + 0.2, y: 1.0, z: fz - 0.1 });
  spawnTrash(props, 'fish', { x: fx, y: 1.0, z: fz + 0.2 });
  spawnTrash(props, 'bottle', { x: fx + 0.05, y: 1.05, z: fz - 0.2 });

  // Counter along the back wall, with things worth climbing up for.
  wall(props, [-4.6, 0, K.z0], [-0.1, 0.86, -12.3], mat(0x6d5a48));
  wall(props, [-4.65, 0.86, K.z0], [-0.05, 0.9, -12.25], mat(0xc9c2b6, 0.5));
  const counterItems: [string, number, number][] = [
    ['cake', -4.1, -12.6],
    ['apple', -3.5, -12.7],
    ['apple', -3.3, -12.5],
    ['banana', -3.0, -12.7],
    ['jar', -2.4, -12.8],
    ['jar', -2.2, -12.6],
    ['bottle', -1.6, -12.7],
    ['drumstick', -1.0, -12.6],
    ['donut', -0.6, -12.7],
  ];
  for (const [kind, x, z] of counterItems) spawnTrash(props, kind, { x, y: 1.0, z });

  // Table, with the remains of a pizza night.
  const woodMat = mat(0x8b6b45);
  const T = { x: -2.6, z: -10.7, w: 1.4, d: 0.9, h: 0.72 };
  wall(props, [T.x - T.w / 2, T.h, T.z - T.d / 2], [T.x + T.w / 2, T.h + 0.06, T.z + T.d / 2], woodMat);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lx = T.x + sx * (T.w / 2 - 0.08);
      const lz = T.z + sz * (T.d / 2 - 0.08);
      wall(props, [lx - 0.04, 0, lz - 0.04], [lx + 0.04, T.h, lz + 0.04], woodMat);
    }
  }
  const top = T.h + 0.16;
  spawnTrash(props, 'pizzaBox', { x: T.x - 0.3, y: top, z: T.z });
  spawnTrash(props, 'pizza', { x: T.x - 0.3, y: top + 0.1, z: T.z });
  spawnTrash(props, 'pizza', { x: T.x + 0.15, y: top, z: T.z + 0.2 });
  spawnTrash(props, 'can', { x: T.x + 0.45, y: top, z: T.z - 0.2 });
  spawnTrash(props, 'can', { x: T.x + 0.3, y: top, z: T.z - 0.05 });

  // Chairs: light enough to knock over, sturdy enough to climb on.
  const chairGeo = {
    seat: new THREE.BoxGeometry(0.42, 0.05, 0.42),
    back: new THREE.BoxGeometry(0.42, 0.5, 0.05),
    leg: new THREE.BoxGeometry(0.05, 0.42, 0.05),
  };
  const chair = (x: number, z: number, yaw: number) => {
    const g = new THREE.Group();
    const seat = new THREE.Mesh(chairGeo.seat, woodMat);
    const back = new THREE.Mesh(chairGeo.back, woodMat);
    back.position.set(0, 0.27, -0.185);
    g.add(seat, back);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(chairGeo.leg, woodMat);
        leg.position.set(sx * 0.18, -0.235, sz * 0.18);
        g.add(leg);
      }
    }
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    props.add(
      g,
      RAPIER.RigidBodyDesc.dynamic().setTranslation(x, 0.46, z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
      [
        RAPIER.ColliderDesc.cuboid(0.21, 0.025, 0.21).setMass(1).setFriction(0.8),
        RAPIER.ColliderDesc.cuboid(0.21, 0.25, 0.025).setTranslation(0, 0.27, -0.185).setMass(0.6),
        RAPIER.ColliderDesc.cuboid(0.2, 0.21, 0.2).setTranslation(0, -0.235, 0).setMass(1.4).setFriction(0.8),
      ],
      { label: 'chair', radius: 0.3, mess: 15 },
    );
  };
  chair(T.x - 0.2, T.z + 0.85, Math.PI);
  chair(T.x + 0.95, T.z - 0.1, -Math.PI / 2);

  // The kitchen bin.
  spawnMetalCan(props, -0.6, -9.4, ['banana', 'carton', 'apple', 'paper', 'fish', 'can', 'pizza', 'donut'], true);

  return {
    label: 'Broke into the kitchen',
    points: 100,
    goal: 'kitchen',
    min: [K.x0, 0, K.z0],
    max: [K.x1, K.top, K.z1 - 0.2],
  };
}
