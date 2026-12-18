import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { type Zone, hinge, mat, unfix, wall } from './build';
import { spawnBag } from './containers';
import type { Props } from './props';
import { spawnTrash } from './trash';

// Outer footprint x 7.6..10.2, z 6.8..9.2. The door is in the wall facing the house.
const S = { x0: 7.6, x1: 10.2, z0: 6.8, z1: 9.2, h: 2.2, t: 0.12 };
const DOOR = { x0: 8.45, x1: 9.35, h: 1.6 };

/** A garden shed with a latched door, and the steps up to its roof. */
export function buildShed(props: Props): Zone {
  const green = mat(0x5d6b4f);
  wall(props, [S.x0, 0, S.z1 - S.t], [S.x1, S.h, S.z1], green);
  wall(props, [S.x0, 0, S.z0], [S.x0 + S.t, S.h, S.z1], green);
  wall(props, [S.x1 - S.t, 0, S.z0], [S.x1, S.h, S.z1], green);
  wall(props, [S.x0, 0, S.z0], [DOOR.x0, S.h, S.z0 + S.t], green);
  wall(props, [DOOR.x1, 0, S.z0], [S.x1, S.h, S.z0 + S.t], green);
  wall(props, [DOOR.x0, DOOR.h, S.z0], [DOOR.x1, S.h, S.z0 + S.t], green);
  wall(props, [S.x0 - 0.03, S.h, S.z0 - 0.03], [S.x1 + 0.03, S.h + 0.12, S.z1 + 0.03], mat(0x3b2f2f));

  // Steps up to the roof, on the side.
  wall(props, [6.4, 0, 7.4], [7.6, 1.5, 8.6], mat(0x7a5a3a)); // compost box
  wall(props, [5.2, 0, 7.2], [6.4, 0.8, 8.8], mat(0x8b6b45)); // woodpile

  // --- Door: fixed shut until the latch is lifted, then it swings freely -----------
  const dw = DOOR.x1 - DOOR.x0 - 0.04;
  const dh = DOOR.h - 0.04;
  const doorMesh = new THREE.Group();
  doorMesh.add(new THREE.Mesh(new THREE.BoxGeometry(dw, dh, 0.06), mat(0x7a5a3a)));
  for (const y of [-0.45, 0.45]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(dw, 0.1, 0.08), mat(0x5f452c));
    brace.position.y = y;
    doorMesh.add(brace);
  }
  // The latch: a bar that sits across the frame and swings up out of the way.
  const latchLocal = new THREE.Vector3(dw / 2 - 0.08, -0.15, -0.06);
  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.04), mat(0xc9ccd1, 0.4));
  latch.geometry.translate(0.1, 0, 0);
  latch.position.copy(latchLocal);
  doorMesh.add(latch);

  const cx = (DOOR.x0 + DOOR.x1) / 2;
  const cz = S.z0 + S.t / 2;
  const door = props.add(
    doorMesh,
    RAPIER.RigidBodyDesc.fixed().setTranslation(cx, dh / 2 + 0.02, cz).setCcdEnabled(true),
    [RAPIER.ColliderDesc.cuboid(dw / 2, dh / 2, 0.03).setMass(3).setFriction(0.3)],
    {
      label: 'shed door',
      radius: 0.45,
      mess: 0,
      handles: [latchLocal],
      use: {
        prompt: 'lift the latch',
        run: () => {
          latch.rotation.z = Math.PI / 2;
          unfix(door);
          // A nudge so the door visibly comes loose.
          door.body.applyImpulseAtPoint({ x: 0, y: 0, z: -1.2 }, { x: DOOR.x1, y: 0.8, z: cz }, true);
          props.award('Unlatched the shed', 50);
        },
      },
    },
  );
  hinge(props, door, [DOOR.x0 + 0.02, dh / 2 + 0.02, cz], [-dw / 2, 0, 0], [0, 1, 0], 1.9);

  // --- Inside ----------------------------------------------------------------------------
  const shelfY = 0.7;
  wall(props, [S.x1 - S.t - 0.4, shelfY, S.z0 + 0.3], [S.x1 - S.t, shelfY + 0.05, S.z1 - 0.3], mat(0x8b6b45));
  const shelfItems = ['jar', 'pot', 'can', 'jar', 'pot', 'bottle'];
  shelfItems.forEach((kind, i) => {
    spawnTrash(props, kind, { x: S.x1 - S.t - 0.2, y: shelfY + 0.2, z: S.z0 + 0.55 + i * 0.26 });
  });
  spawnTrash(props, 'pot', { x: 8.0, y: 0.1, z: 8.9 });
  spawnTrash(props, 'pot', { x: 8.3, y: 0.1, z: 8.85 });

  // The prize: a sack of dog food.
  spawnBag(props, 8.1, 0.3, 8.2, Array(12).fill('kibble'), 'dog food');
  spawnBag(props, 8.9, 0.3, 8.7, ['fish', 'can', 'drumstick', 'paper', 'donut', 'bottle', 'apple']);

  return {
    label: 'Raided the shed',
    goal: 'shed',
    points: 50,
    min: [S.x0 + S.t, 0, S.z0 + S.t + 0.15],
    max: [S.x1 - S.t, S.h, S.z1 - S.t],
  };
}
