import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { model } from '../engine/assets';
import type { Prop, Props } from './props';

/**
 * Every kind of loose trash. Adding a new one is a new entry here: how it
 * looks, its collision shape, its mass, and whether a raccoon would eat it.
 */
interface TrashDef {
  label: string;
  edible: boolean;
  mass: number;
  radius: number;
  mesh: () => THREE.Object3D;
  collider: () => RAPIER.ColliderDesc;
}

const std = (color: number, roughness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness });
const pick = <T>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];

const geo = {
  can: new THREE.CylinderGeometry(0.05, 0.05, 0.14, 12),
  bottle: new THREE.CylinderGeometry(0.045, 0.045, 0.17, 12),
  neck: new THREE.CylinderGeometry(0.018, 0.035, 0.08, 10),
  ball: new THREE.SphereGeometry(1, 10, 8),
  paper: new THREE.IcosahedronGeometry(0.065, 0),
  box: new THREE.BoxGeometry(1, 1, 1),
  slice: new THREE.CylinderGeometry(0.13, 0.13, 0.025, 3),
  donut: new THREE.TorusGeometry(0.06, 0.03, 8, 14),
  drum: new THREE.CapsuleGeometry(0.04, 0.07, 4, 8),
  bone: new THREE.CylinderGeometry(0.012, 0.012, 0.1, 6),
  cake: new THREE.CylinderGeometry(0.14, 0.14, 0.1, 16),
  pot: new THREE.CylinderGeometry(0.1, 0.07, 0.14, 10),
  jar: new THREE.CylinderGeometry(0.05, 0.05, 0.12, 10),
  cord: new THREE.TorusGeometry(0.12, 0.018, 6, 12, Math.PI),
};

const canMats = [0xd8433b, 0x3b7bd8, 0xc9ccd1, 0x3fa55b].map((c) => std(c, 0.4));
const glassMats = [0x2f7d4a, 0x7a4a22].map(
  (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.2, transparent: true, opacity: 0.85 }),
);
const mats = {
  white: std(0xecebe4),
  apple: std(0xd9d2a8),
  appleSkin: std(0xb8322c),
  banana: std(0xe9cf3f),
  crust: std(0xd9a55c),
  cheese: std(0xf0c64a),
  pepperoni: std(0xb5392b),
  fish: std(0xe6e2d6),
  icing: std(0xf08bb4),
  meat: std(0xa8632e),
  card: std(0xc8a877),
  carton: std(0x4f8fd9),
  kibble: std(0x7a4f2a),
  sponge: std(0xf2e3c2),
  cherry: std(0xd0202f),
  terracotta: std(0xb5653a),
  leaf: std(0x3f8f4a),
  jam: new THREE.MeshStandardMaterial({ color: 0xa8324a, roughness: 0.25, transparent: true, opacity: 0.9 }),
  lid: std(0xd9c45f, 0.4),
  cord: std(0xe8542a, 0.6),
};

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo.box, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  return m;
}

function group(...parts: THREE.Object3D[]) {
  const g = new THREE.Group();
  g.add(...parts);
  return g;
}

export const TRASH: Record<string, TrashDef> = {
  can: {
    label: 'can',
    edible: false,
    mass: 0.1,
    radius: 0.08,
    mesh: () => new THREE.Mesh(geo.can, pick(canMats)),
    collider: () => RAPIER.ColliderDesc.cylinder(0.07, 0.05),
  },
  bottle: {
    label: 'bottle',
    edible: false,
    mass: 0.25,
    radius: 0.12,
    mesh: () => {
      const mat = pick(glassMats);
      const neck = new THREE.Mesh(geo.neck, mat);
      neck.position.y = 0.12;
      const body = new THREE.Mesh(geo.bottle, mat);
      return group(body, neck);
    },
    collider: () => RAPIER.ColliderDesc.cylinder(0.12, 0.045).setTranslation(0, 0.035, 0),
  },
  paper: {
    label: 'paper',
    edible: false,
    mass: 0.04,
    radius: 0.07,
    mesh: () => new THREE.Mesh(geo.paper, mats.white),
    collider: () => RAPIER.ColliderDesc.ball(0.06),
  },
  carton: {
    label: 'carton',
    edible: false,
    mass: 0.12,
    radius: 0.1,
    mesh: () => group(box(0.09, 0.15, 0.09, mats.white), box(0.092, 0.06, 0.092, mats.carton, 0, -0.02, 0)),
    collider: () => RAPIER.ColliderDesc.cuboid(0.045, 0.075, 0.045),
  },
  pizzaBox: {
    label: 'pizza box',
    edible: false,
    mass: 0.2,
    radius: 0.16,
    mesh: () => box(0.3, 0.04, 0.3, mats.card),
    collider: () => RAPIER.ColliderDesc.cuboid(0.15, 0.02, 0.15),
  },
  apple: {
    label: 'apple core',
    edible: true,
    mass: 0.08,
    radius: 0.06,
    mesh: () => {
      const core = new THREE.Mesh(geo.ball, mats.apple);
      core.scale.set(0.03, 0.055, 0.03);
      const top = new THREE.Mesh(geo.ball, mats.appleSkin);
      top.scale.set(0.045, 0.02, 0.045);
      top.position.y = 0.045;
      const bottom = top.clone();
      bottom.position.y = -0.045;
      return group(core, top, bottom);
    },
    collider: () => RAPIER.ColliderDesc.ball(0.05),
  },
  banana: {
    label: 'banana peel',
    edible: true,
    mass: 0.06,
    radius: 0.1,
    mesh: () => {
      const g = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const flap = box(0.1, 0.012, 0.04, mats.banana, 0.045, 0, 0);
        const arm = group(flap);
        arm.rotation.y = (i * Math.PI * 2) / 3;
        arm.rotation.z = -0.15;
        g.add(arm);
      }
      return g;
    },
    collider: () => RAPIER.ColliderDesc.cylinder(0.015, 0.09),
  },
  pizza: {
    label: 'pizza slice',
    edible: true,
    mass: 0.1,
    radius: 0.13,
    mesh: () => {
      const base = new THREE.Mesh(geo.slice, mats.crust);
      const top = new THREE.Mesh(geo.slice, mats.cheese);
      top.scale.set(0.85, 0.5, 0.85);
      top.position.y = 0.014;
      const pep = new THREE.Mesh(geo.can, mats.pepperoni);
      pep.scale.set(0.45, 0.06, 0.45);
      pep.position.set(0.02, 0.024, 0.01);
      return group(base, top, pep);
    },
    collider: () => RAPIER.ColliderDesc.cylinder(0.0125, 0.1),
  },
  fish: {
    label: 'fish bones',
    edible: true,
    mass: 0.05,
    radius: 0.11,
    mesh: () => {
      const g = group(box(0.16, 0.012, 0.012, mats.fish));
      for (let i = 0; i < 4; i++) g.add(box(0.012, 0.012, 0.07 - i * 0.008, mats.fish, -0.045 + i * 0.03, 0, 0));
      const head = new THREE.Mesh(geo.ball, mats.fish);
      head.scale.set(0.035, 0.012, 0.03);
      head.position.x = -0.095;
      g.add(head, box(0.012, 0.012, 0.06, mats.fish, 0.085, 0, 0));
      return g;
    },
    collider: () => RAPIER.ColliderDesc.cuboid(0.1, 0.012, 0.035),
  },
  donut: {
    label: 'donut',
    edible: true,
    mass: 0.08,
    radius: 0.09,
    mesh: () => {
      const d = new THREE.Mesh(geo.donut, mats.icing);
      d.rotation.x = Math.PI / 2;
      return group(d);
    },
    collider: () => RAPIER.ColliderDesc.cylinder(0.03, 0.088),
  },
  drumstick: {
    label: 'drumstick',
    edible: true,
    mass: 0.12,
    radius: 0.1,
    mesh: () => {
      const meat = new THREE.Mesh(geo.drum, mats.meat);
      meat.position.y = 0.03;
      const bone = new THREE.Mesh(geo.bone, mats.white);
      bone.position.y = -0.07;
      return group(meat, bone);
    },
    collider: () => RAPIER.ColliderDesc.capsule(0.07, 0.04),
  },
  kibble: {
    label: 'kibble',
    edible: true,
    mass: 0.02,
    radius: 0.04,
    mesh: () => {
      const k = new THREE.Mesh(geo.ball, mats.kibble);
      k.scale.setScalar(0.035);
      return k;
    },
    collider: () => RAPIER.ColliderDesc.ball(0.035),
  },
  cake: {
    label: 'birthday cake',
    edible: true,
    mass: 0.5,
    radius: 0.15,
    mesh: () => {
      const icing = new THREE.Mesh(geo.cake, mats.icing);
      icing.scale.set(1.02, 0.45, 1.02);
      icing.position.y = 0.04;
      const g = group(new THREE.Mesh(geo.cake, mats.sponge), icing);
      for (let i = 0; i < 5; i++) {
        const cherry = new THREE.Mesh(geo.ball, mats.cherry);
        cherry.scale.setScalar(0.022);
        cherry.position.set(Math.cos(i * 1.257) * 0.09, 0.075, Math.sin(i * 1.257) * 0.09);
        g.add(cherry);
      }
      return g;
    },
    collider: () => RAPIER.ColliderDesc.cylinder(0.05, 0.14),
  },
  pot: {
    label: 'flower pot',
    edible: false,
    mass: 0.4,
    radius: 0.11,
    mesh: () => {
      const plant = new THREE.Mesh(geo.ball, mats.leaf);
      plant.scale.set(0.1, 0.12, 0.1);
      plant.position.y = 0.14;
      return group(new THREE.Mesh(geo.pot, mats.terracotta), plant);
    },
    collider: () => RAPIER.ColliderDesc.cylinder(0.07, 0.09),
  },
  jar: {
    label: 'jar',
    edible: false,
    mass: 0.2,
    radius: 0.07,
    mesh: () => {
      const lid = new THREE.Mesh(geo.jar, mats.lid);
      lid.scale.set(1.05, 0.15, 1.05);
      lid.position.y = 0.065;
      return group(new THREE.Mesh(geo.jar, mats.jam), lid);
    },
    collider: () => RAPIER.ColliderDesc.cylinder(0.065, 0.05),
  },
  bungee: {
    label: 'bungee cord',
    edible: false,
    mass: 0.05,
    radius: 0.12,
    mesh: () => new THREE.Mesh(geo.cord, mats.cord),
    collider: () => RAPIER.ColliderDesc.cuboid(0.13, 0.06, 0.02).setTranslation(0, 0.06, 0),
  },
};

/** Real models for the kinds that have one; the rest keep their built shapes. */
const lifted = (object: THREE.Object3D, y: number) => {
  object.position.y = y;
  return group(object);
};
const MODELS: Record<string, () => THREE.Object3D> = {
  can: () => model(pick(['food/soda-can', 'food/can'] as const), { fit: [0.1, 0.14, 0.1] }),
  bottle: () => lifted(model('food/soda-bottle', { fit: [0.09, 0.24, 0.09] }), 0.035),
  carton: () => model('food/carton', { fit: [0.09, 0.15, 0.09] }),
  pizzaBox: () => lifted(model('food/pizza-box', { fit: [0.3, 0.3, 0.3], grounded: true }), -0.02),
  apple: () => model('food/apple-half', { fit: [0.1, 0.1, 0.1] }),
  banana: () => model('food/banana', { fit: [0.18, 0.07, 0.18], rotation: [0, 0, Math.PI / 2] }),
  pizza: () => model('food/pizza', { node: 'slice1', fit: [0.2, 0.05, 0.2] }),
  fish: () => model('food/fish-bones', { fit: [0.2, 0.05, 0.1], rotation: [0, Math.PI / 2, 0] }),
  donut: () => model(pick(['food/donut-sprinkles', 'food/donut-chocolate'] as const), { fit: [0.176, 0.07, 0.176] }),
  drumstick: () => model('food/turkey', { node: 'leg', fit: [0.1, 0.22, 0.1], rotation: [0, 0, Math.PI / 2] }),
  cake: () => model('food/cake-birthday', { fit: [0.28, 0.14, 0.28] }),
  jar: () => model(pick(['food/peanut-butter', 'food/honey'] as const), { fit: [0.1, 0.13, 0.1] }),
};

export type TrashKind = keyof typeof TRASH;

/** Drop one piece of trash into the world. */
export function spawnTrash(
  props: Props,
  kind: string,
  pos: THREE.Vector3Like,
  velocity?: THREE.Vector3Like,
  loose = false,
): Prop {
  const def = TRASH[kind];
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
  const desc = RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(pos.x, pos.y, pos.z)
    .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
    .setLinearDamping(0.1)
    .setAngularDamping(0.6)
    .setCcdEnabled(true);
  if (velocity) {
    desc.setLinvel(velocity.x, velocity.y, velocity.z);
    desc.setAngvel({ x: rand(8), y: rand(8), z: rand(8) });
  }
  return props.add((MODELS[kind] ?? def.mesh)(), desc, [def.collider().setMass(def.mass).setFriction(0.8).setRestitution(0.2)], {
    label: def.label,
    radius: def.radius,
    carryable: true,
    edible: def.edible,
    loose,
  });
}

function rand(range: number) {
  return (Math.random() * 2 - 1) * range;
}
