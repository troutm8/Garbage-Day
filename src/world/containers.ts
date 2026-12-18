import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { Prop, Props } from './props';
import { spawnTrash } from './trash';

const std = (color: number, roughness = 0.8, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

const UP = new THREE.Vector3(0, 1, 0);
const yawQuat = (yaw: number) => {
  const q = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
  return { x: q.x, y: q.y, z: q.z, w: q.w };
};

/** Stack trash inside a container footprint, two per layer, so it settles without exploding. */
function fill(props: Props, kinds: string[], x: number, z: number, floorY: number, spread: number) {
  kinds.forEach((kind, i) => {
    const sx = i % 2 === 0 ? -1 : 1;
    const sz = Math.floor(i / 2) % 2 === 0 ? -1 : 1;
    spawnTrash(props, kind, {
      x: x + sx * spread,
      y: floorY + 0.14 + Math.floor(i / 2) * 0.15,
      z: z + sz * spread * 0.7,
    });
  });
}

// --- Round metal can ---------------------------------------------------------

const CAN_R = 0.3;
const CAN_H = 0.8;
const CAN_T = 0.04;
const CAN_SIDES = 10;
const metal = std(0x9aa3ad, 0.45, 0.35);
const metalDark = std(0x6f7780, 0.5, 0.35);
const cordMat = std(0xe8542a, 0.6);

/** A classic round bin with an optional loose lid. Hollow, so trash really sits inside. */
export function spawnMetalCan(
  props: Props,
  x: number,
  z: number,
  contents: string[],
  lidded: boolean,
  /** Strap the lid down with a bungee cord that must be bitten through. */
  corded = false,
) {
  const colliders: RAPIER.ColliderDesc[] = [];
  const partMass = 5 / (CAN_SIDES + 1);
  const segHalf = CAN_R * Math.tan(Math.PI / CAN_SIDES) + 0.005;
  for (let i = 0; i < CAN_SIDES; i++) {
    const a = (i / CAN_SIDES) * Math.PI * 2;
    colliders.push(
      RAPIER.ColliderDesc.cuboid(segHalf, CAN_H / 2, CAN_T / 2)
        .setTranslation(Math.sin(a) * (CAN_R - CAN_T / 2), 0, Math.cos(a) * (CAN_R - CAN_T / 2))
        .setRotation(yawQuat(a))
        .setMass(partMass)
        .setFriction(1),
    );
  }
  colliders.push(
    RAPIER.ColliderDesc.cylinder(CAN_T / 2, CAN_R)
      .setTranslation(0, -CAN_H / 2 + CAN_T / 2, 0)
      .setMass(partMass)
      .setFriction(1),
  );

  const shellMat = metal.clone();
  shellMat.side = THREE.DoubleSide;
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(CAN_R, CAN_R * 0.94, CAN_H, 20, 1, true), shellMat);
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(CAN_R * 0.94, CAN_R * 0.94, CAN_T, 20), metalDark);
  floor.position.y = -CAN_H / 2 + CAN_T / 2;
  const mesh = new THREE.Group();
  mesh.add(shell, floor);
  for (const y of [CAN_H / 2, CAN_H / 6, -CAN_H / 6]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(CAN_R * (0.97 + y * 0.04), 0.014, 6, 24), metalDark);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    mesh.add(ring);
  }

  const bin = props.add(mesh, RAPIER.RigidBodyDesc.dynamic().setTranslation(x, CAN_H / 2 + 0.01, z).setCcdEnabled(true), colliders, {
    label: 'bin',
    radius: CAN_R,
    mess: 20,
    tipHeight: CAN_H / 2,
    handles: [0, 1, 2, 3].map(
      (i) => new THREE.Vector3(Math.sin((i * Math.PI) / 2) * CAN_R, CAN_H / 2 - 0.04, Math.cos((i * Math.PI) / 2) * CAN_R),
    ),
  });

  fill(props, contents, x, z, CAN_T, 0.09);

  if (lidded) {
    const lid = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(CAN_R + 0.03, CAN_R + 0.03, 0.04, 20), metal);
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(CAN_R * 0.45, CAN_R + 0.01, 0.05, 20), metal);
    dome.position.y = 0.04;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), metalDark);
    knob.position.y = 0.09;
    lid.add(plate, dome, knob);
    const lidProp = props.add(
      lid,
      RAPIER.RigidBodyDesc.dynamic().setTranslation(x, CAN_H + 0.04, z).setCcdEnabled(true),
      [
        RAPIER.ColliderDesc.cylinder(0.02, CAN_R + 0.03).setMass(0.6).setFriction(0.8),
        RAPIER.ColliderDesc.ball(0.045).setTranslation(0, 0.09, 0).setMass(0.1),
      ],
      { label: 'bin lid', radius: CAN_R, mess: 15, handles: [new THREE.Vector3(0, 0.09, 0)] },
    );

    if (corded) {
      const identity = { x: 0, y: 0, z: 0, w: 1 };
      const strap = props.world.createImpulseJoint(
        RAPIER.JointData.fixed({ x: 0, y: CAN_H / 2 + 0.03, z: 0 }, identity, { x: 0, y: 0, z: 0 }, identity),
        bin.body,
        lidProp.body,
        true,
      );
      // The cord arches over the lid from one side of the bin to the other.
      const cord = new THREE.Mesh(new THREE.TorusGeometry(CAN_R + 0.06, 0.022, 6, 18, Math.PI), cordMat);
      cord.position.y = CAN_H / 2 - 0.12;
      cord.castShadow = true;
      mesh.add(cord);
      bin.chomp = {
        prompt: 'bite through bungee cord',
        run: () => {
          props.world.removeImpulseJoint(strap, true);
          mesh.remove(cord);
          const t = bin.body.translation();
          spawnTrash(props, 'bungee', { x: t.x, y: t.y + CAN_H / 2 + 0.3, z: t.z }, { x: 0, y: 3.5, z: 0 }, true);
          props.award('Snapped bungee cord', 25);
        },
      };
    }
  }
}

// --- Wheelie bin ---------------------------------------------------------------

const WB_W = 0.52;
const WB_D = 0.56;
const WB_H = 0.95;
const WB_T = 0.04;
const plastic = std(0x2f6b46, 0.6);
const plasticDark = std(0x234f34, 0.6);

/** A square plastic bin with a lid hinged along the back edge. Front faces +Z before yaw. */
export function spawnWheelieBin(props: Props, x: number, z: number, yaw: number, contents: string[]) {
  const walls: [number, number, number, number, number, number][] = [
    // half-extents, then offset
    [WB_T / 2, WB_H / 2, WB_D / 2, -(WB_W / 2 - WB_T / 2), 0, 0],
    [WB_T / 2, WB_H / 2, WB_D / 2, WB_W / 2 - WB_T / 2, 0, 0],
    [WB_W / 2, WB_H / 2, WB_T / 2, 0, 0, -(WB_D / 2 - WB_T / 2)],
    [WB_W / 2, WB_H / 2, WB_T / 2, 0, 0, WB_D / 2 - WB_T / 2],
    [WB_W / 2, WB_T / 2, WB_D / 2, 0, -(WB_H / 2 - WB_T / 2), 0],
  ];
  const mesh = new THREE.Group();
  const colliders = walls.map(([hx, hy, hz, ox, oy, oz]) => {
    const part = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), plastic);
    part.position.set(ox, oy, oz);
    mesh.add(part);
    return RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(ox, oy, oz).setMass(1.4).setFriction(1);
  });
  for (const side of [-1, 1]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 12), std(0x1b1b1b));
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * (WB_W / 2 + 0.03), -WB_H / 2 + 0.09, -WB_D / 2 + 0.06);
    mesh.add(wheel);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(WB_W * 0.8, 0.04, 0.04), plasticDark);
  bar.position.set(0, WB_H / 2 - 0.06, -WB_D / 2 - 0.05);
  mesh.add(bar);

  const bin = props.add(
    mesh,
    RAPIER.RigidBodyDesc.dynamic().setTranslation(x, WB_H / 2 + 0.01, z).setRotation(yawQuat(yaw)).setCcdEnabled(true),
    colliders,
    {
      label: 'wheelie bin',
      radius: WB_W / 2,
      mess: 20,
      tipHeight: WB_H / 2,
      handles: [new THREE.Vector3(0, WB_H / 2 - 0.04, WB_D / 2), new THREE.Vector3(0, WB_H / 2 - 0.04, -WB_D / 2)],
    },
  );

  fill(props, contents, x, z, WB_T, 0.1);

  const lidMesh = new THREE.Group();
  const lidHalf = [WB_W / 2 + 0.02, 0.02, WB_D / 2 + 0.02] as const;
  lidMesh.add(new THREE.Mesh(new THREE.BoxGeometry(lidHalf[0] * 2, lidHalf[1] * 2, lidHalf[2] * 2), plasticDark));
  const lip = new THREE.Mesh(new THREE.BoxGeometry(WB_W * 0.5, 0.03, 0.05), plasticDark);
  lip.position.set(0, 0, lidHalf[2] + 0.02);
  lidMesh.add(lip);
  const lid = props.add(
    lidMesh,
    RAPIER.RigidBodyDesc.dynamic().setTranslation(x, WB_H + 0.035, z).setRotation(yawQuat(yaw)).setCcdEnabled(true),
    [RAPIER.ColliderDesc.cuboid(...lidHalf).setMass(0.8).setFriction(0.8)],
    { label: 'bin lid', radius: WB_W / 2, mess: 0, handles: [new THREE.Vector3(0, 0, lidHalf[2] + 0.02)] },
  );
  props.world.createImpulseJoint(
    RAPIER.JointData.revolute(
      { x: 0, y: WB_H / 2 + 0.025, z: -lidHalf[2] },
      { x: 0, y: 0, z: -lidHalf[2] },
      { x: 1, y: 0, z: 0 },
    ),
    bin.body,
    lid.body,
    true,
  );
}

// --- Recycling crate --------------------------------------------------------------

export function spawnRecyclingCrate(props: Props, x: number, z: number, yaw: number, contents: string[]) {
  const W = 0.62;
  const D = 0.42;
  const H = 0.3;
  const T = 0.03;
  const blue = std(0x2f66c4, 0.6);
  const parts: [number, number, number, number, number, number][] = [
    [T / 2, H / 2, D / 2, -(W / 2 - T / 2), 0, 0],
    [T / 2, H / 2, D / 2, W / 2 - T / 2, 0, 0],
    [W / 2, H / 2, T / 2, 0, 0, -(D / 2 - T / 2)],
    [W / 2, H / 2, T / 2, 0, 0, D / 2 - T / 2],
    [W / 2, T / 2, D / 2, 0, -(H / 2 - T / 2), 0],
  ];
  const mesh = new THREE.Group();
  const colliders = parts.map(([hx, hy, hz, ox, oy, oz]) => {
    const part = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), blue);
    part.position.set(ox, oy, oz);
    mesh.add(part);
    return RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(ox, oy, oz).setMass(0.3).setFriction(0.9);
  });
  props.add(
    mesh,
    RAPIER.RigidBodyDesc.dynamic().setTranslation(x, H / 2 + 0.01, z).setRotation(yawQuat(yaw)).setCcdEnabled(true),
    colliders,
    {
      label: 'recycling crate',
      radius: W / 2,
      mess: 15,
      handles: [new THREE.Vector3(W / 2, H / 2, 0), new THREE.Vector3(-W / 2, H / 2, 0)],
    },
  );
  fill(props, contents, x, z, T, 0.12);
}

// --- Trash bags -------------------------------------------------------------------

const BAG_R = 0.28;
const blackBagMat = std(0x1d1d24, 0.35);
const bagGeo = new THREE.SphereGeometry(BAG_R, 12, 9);
const knotGeo = new THREE.ConeGeometry(0.07, 0.14, 7);

const sackMat = std(0xc9a25a, 0.9);

export function spawnBag(
  props: Props,
  x: number,
  y: number,
  z: number,
  contents: string[],
  /** A paper sack of something tasty instead of a black bin bag. */
  sackOf?: string,
): Prop {
  const mesh = new THREE.Group();
  const bagMat = sackOf ? sackMat : blackBagMat;
  const sack = new THREE.Mesh(bagGeo, bagMat);
  sack.scale.set(1, 0.88, 1);
  const knot = new THREE.Mesh(knotGeo, bagMat);
  knot.position.y = BAG_R * 0.9;
  knot.rotation.x = Math.PI;
  mesh.add(sack, knot);
  return props.add(
    mesh,
    RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(0.4).setAngularDamping(4),
    [RAPIER.ColliderDesc.ball(BAG_R * 0.92).setMass(1.5).setFriction(1)],
    { label: sackOf ? `sack of ${sackOf}` : 'trash bag', radius: BAG_R, contents, mess: 10 },
  );
}

const scrapGeo = new THREE.CylinderGeometry(0.3, 0.26, 0.02, 9);

/** Tear a bag open: its contents fly out and a scrap of plastic is left behind. */
export function burstBag(props: Props, bag: Prop) {
  if (!bag.contents || bag.removed) return;
  const p = bag.body.translation();
  const v = bag.body.linvel();
  const contents = bag.contents;
  props.remove(bag);

  contents.forEach((kind, i) => {
    // Spread spawn points over a small sphere so nothing starts overlapping.
    const a = (i / contents.length) * Math.PI * 2 + Math.random() * 0.5;
    const up = (i % 3) * 0.1;
    const dir = { x: Math.cos(a), z: Math.sin(a) };
    spawnTrash(
      props,
      kind,
      { x: p.x + dir.x * 0.16, y: Math.max(p.y, 0.12) + up, z: p.z + dir.z * 0.16 },
      { x: v.x + dir.x * (1.5 + Math.random() * 2), y: 2.5 + Math.random() * 2.5, z: v.z + dir.z * (1.5 + Math.random() * 2) },
      true,
    );
  });

  props.add(
    new THREE.Mesh(scrapGeo, blackBagMat),
    RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, Math.max(p.y - 0.15, 0.03), p.z).setAngularDamping(2),
    [RAPIER.ColliderDesc.cylinder(0.01, 0.28).setMass(0.05).setFriction(1)],
    { label: 'torn bag', radius: 0.28, carryable: true, loose: true },
  );
}
