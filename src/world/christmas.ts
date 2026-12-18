import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { type Vec3, mat } from './build';
import type { Props } from './props';
import { STREET } from './street';
import { GATE, YARD_HALF } from './yard';

export interface Christmas {
  /** Twinkle the fairy lights. */
  update(time: number): void;
}

const BULB_COLORS = [0xff3b30, 0x34d058, 0xffd23f, 0x3fa0ff];

/** Christmas decorations for the house, the yard and the street. Everything festive lives here. */
export function buildChristmas(props: Props): Christmas {
  const { scene, world } = props;

  // --- Fairy lights -----------------------------------------------------------
  // Unlit materials, so the bulbs glow at night without costing any real lights.
  const bulbMats = BULB_COLORS.map((color) => new THREE.MeshBasicMaterial({ color }));
  const bulbGeo = new THREE.SphereGeometry(0.055, 6, 5);
  const placed: Vec3[][] = BULB_COLORS.map(() => []);
  const wire = new THREE.LineBasicMaterial({ color: 0x15181a });
  let next = 0;

  /** A string of bulbs from one point to another, drooping by `sag` in the middle. */
  const string = (from: Vec3, to: Vec3, sag = 0, spacing = 0.45) => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const count = Math.max(2, Math.round(a.distanceTo(b) / spacing));
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const p = a.clone().lerp(b, t);
      p.y -= sag * 4 * t * (1 - t);
      points.push(p);
      placed[next++ % placed.length].push([p.x, p.y - 0.05, p.z]);
    }
    scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), wire));
  };

  const green = mat(0x1f6b34, 1);
  const red = mat(0xc8242b, 0.7);
  const white = mat(0xf4f4f0, 0.9);
  const gold = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffb020, emissiveIntensity: 1.2, roughness: 0.5 });

  /** A wreath with a red bow, facing +z. */
  const wreath = (x: number, y: number, z: number, radius: number, flip = false) => {
    const group = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.32, 6, 12), green);
    const bow = new THREE.Mesh(new RoundedBoxGeometry(radius * 0.9, radius * 0.45, radius * 0.4, 2, radius * 0.1), red);
    bow.position.set(0, -radius, radius * 0.25);
    group.add(ring, bow);
    for (let i = 0; i < 5; i++) {
      const berry = new THREE.Mesh(bulbGeo, bulbMats[i % 2 === 0 ? 0 : 2]);
      const angle = 0.5 + (i / 5) * Math.PI * 2;
      berry.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, radius * 0.32);
      group.add(berry);
    }
    group.position.set(x, y, z);
    if (flip) group.rotation.y = Math.PI;
    scene.add(group);
  };

  /** A decorated tree, with its base at y = 0 of the returned group. */
  const tree = (height: number) => {
    const group = new THREE.Group();
    const k = height / 2.5;
    const pot = new THREE.Mesh(new RoundedBoxGeometry(0.4 * k, 0.32 * k, 0.4 * k, 2, 0.05 * k), red);
    pot.position.y = 0.16 * k;
    group.add(pot);
    const tiers = [
      [0.85, 0.95, 0.75],
      [0.66, 0.85, 1.3],
      [0.46, 0.75, 1.8],
    ];
    for (const [radius, tall, y] of tiers) {
      const tier = new THREE.Mesh(new THREE.ConeGeometry(radius * k, tall * k, 8), green);
      tier.position.y = y * k;
      group.add(tier);
      // Bulbs round the skirt of each tier.
      const n = Math.round(radius * 9);
      for (let i = 0; i < n; i++) {
        const angle = (i / n) * Math.PI * 2 + y;
        const bulb = new THREE.Mesh(bulbGeo, bulbMats[(i + Math.round(y * 4)) % bulbMats.length]);
        bulb.position.set(Math.cos(angle) * radius * 0.86 * k, (y - tall * 0.36) * k, Math.sin(angle) * radius * 0.86 * k);
        group.add(bulb);
      }
    }
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.17 * k), gold);
    star.position.y = 2.33 * k;
    star.scale.set(1, 1.3, 0.5);
    group.add(star);
    return group;
  };

  const shadows = (object: THREE.Object3D) =>
    object.traverse((o) => {
      if (o instanceof THREE.Mesh && !(o.material instanceof THREE.MeshBasicMaterial)) o.castShadow = true;
    });

  // --- The house ------------------------------------------------------------------
  // Lights along the eaves, round the windows and over the door.
  string([-9, 4.95, -8.42], [3, 4.95, -8.42], 0, 0.4);
  for (const x of [-7.5, 1.5]) {
    const [l, r, b, t] = [x - 0.9, x + 0.9, 1.85, 3.35];
    string([l, t, -8.44], [r, t, -8.44], 0, 0.3);
    string([l, b, -8.44], [r, b, -8.44], 0, 0.3);
    string([l, b + 0.3, -8.44], [l, t - 0.3, -8.44], 0, 0.3);
    string([r, b + 0.3, -8.44], [r, t - 0.3, -8.44], 0, 0.3);
  }
  string([-3.75, 0.2, -8.44], [-3.75, 2.5, -8.44], 0, 0.3);
  string([-2.25, 0.2, -8.44], [-2.25, 2.5, -8.44], 0, 0.3);
  string([-3.75, 2.5, -8.44], [-2.25, 2.5, -8.44], 0, 0.3);
  wreath(-3, 1.72, -8.43, 0.27);

  // --- The yard ---------------------------------------------------------------------
  // Lights along the top of the fence, dipping between posts.
  const H = YARD_HALF - 0.08;
  const fenceRun = (from: Vec3, to: Vec3) => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const spans = Math.max(1, Math.round(a.distanceTo(b) / 3.5));
    for (let i = 0; i < spans; i++) {
      const p = a.clone().lerp(b, i / spans);
      const q = a.clone().lerp(b, (i + 1) / spans);
      string([p.x, p.y, p.z], [q.x, q.y, q.z], 0.22, 0.5);
    }
  };
  const top = 1.5;
  fenceRun([-H, top, H], [H, top, H]);
  fenceRun([-H, top, -H], [-H, top, H]);
  fenceRun([H, top, -H], [H, top, H]);
  fenceRun([-H, top, -H], [GATE.min, top, -H]);
  fenceRun([GATE.max, top, -H], [H, top, -H]);
  // An arch of lights over the gate.
  string([GATE.min, 1.8, -YARD_HALF], [GATE.max, 1.8, -YARD_HALF], -0.5, 0.3);
  // And along the shed roof.
  string([7.6, 2.36, 6.76], [10.2, 2.36, 6.76], 0, 0.35);

  // Candy canes down both sides of the path to the gate.
  const stripe = mat(0xd8262e, 0.6);
  const cane = (x: number, z: number, lean: number) => {
    const group = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 8), white);
    stick.position.y = 0.35;
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 6, 10, Math.PI), white);
    hook.position.set(0.1, 0.7, 0);
    group.add(stick, hook);
    for (let i = 0; i < 4; i++) {
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.07, 8), stripe);
      band.position.y = 0.1 + i * 0.17;
      group.add(band);
    }
    group.position.set(x, 0, z);
    group.rotation.set(0, lean > 0 ? 0 : Math.PI, lean * 0.12);
    shadows(group);
    scene.add(group);
  };
  for (let z = -13.2; z <= -9.6; z += 1.2) {
    cane(GATE.min + 0.05, z, -1);
    cane(GATE.max - 0.05, z, 1);
  }

  // The Christmas tree: free-standing, and a raccoon can have it over.
  const TREE = { x: 5, z: 3, h: 2.5 };
  const yardTree = new THREE.Group();
  const inner = tree(TREE.h);
  inner.position.y = -TREE.h / 2;
  yardTree.add(inner);
  props.add(
    yardTree,
    RAPIER.RigidBodyDesc.dynamic().setTranslation(TREE.x, TREE.h / 2, TREE.z).setAngularDamping(0.6),
    [
      RAPIER.ColliderDesc.cuboid(0.2, 0.16, 0.2).setTranslation(0, -TREE.h / 2 + 0.16, 0).setMass(1.5).setFriction(1.2),
      RAPIER.ColliderDesc.cone(1.0, 0.8).setTranslation(0, 0.2, 0).setMass(3).setFriction(0.8),
    ],
    { label: 'Christmas tree', radius: 0.9, mess: 40 },
  );
  const glow = new THREE.PointLight(0xffc27a, 6, 7, 1.8);
  glow.position.set(TREE.x, 1.6, TREE.z + 0.4);
  scene.add(glow);

  // Presents underneath it.
  const wraps = [0xc8242b, 0x1f8a4c, 0x2f6fd0, 0xe8b93a, 0x8a3fc0, 0xf0f0f0];
  const ribbons = [0xffd23f, 0xd8262e, 0xf4f4f0, 0xc8242b, 0xffd23f, 0x1f8a4c];
  const present = (x: number, z: number, w: number, h: number, d: number, i: number, yaw: number) => {
    const group = new THREE.Group();
    const ribbon = mat(ribbons[i % ribbons.length], 0.5);
    group.add(
      new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, 0.02), mat(wraps[i % wraps.length], 0.6)),
      new THREE.Mesh(new THREE.BoxGeometry(w * 0.2, h + 0.012, d + 0.012), ribbon),
      new THREE.Mesh(new THREE.BoxGeometry(w + 0.012, h + 0.012, d * 0.2), ribbon),
    );
    const bow = new THREE.Mesh(new RoundedBoxGeometry(w * 0.4, 0.06, d * 0.4, 2, 0.02), ribbon);
    bow.position.y = h / 2 + 0.03;
    group.add(bow);
    props.add(
      group,
      RAPIER.RigidBodyDesc.dynamic().setTranslation(x, h / 2, z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }),
      [RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setDensity(6).setFriction(0.7)],
      { label: 'present', radius: Math.max(w, d) * 0.6, mess: 10 },
    );
  };
  const gifts: [number, number, number, number, number][] = [
    [-0.9, 0.5, 0.5, 0.34, 0.4],
    [-0.3, 1.0, 0.36, 0.28, 0.36],
    [0.55, 0.9, 0.6, 0.26, 0.42],
    [1.05, 0.2, 0.34, 0.44, 0.34],
    [0.7, -0.75, 0.46, 0.3, 0.46],
    [-0.75, -0.6, 0.4, 0.22, 0.55],
  ];
  gifts.forEach(([dx, dz, w, h, d], i) => present(TREE.x + dx, TREE.z + dz, w, h, d, i, i * 0.7));

  // A snowman somebody made from shredded packing foam. Knock him down.
  const snowman = new THREE.Group();
  const snow = new THREE.MeshStandardMaterial({ color: 0xf6f8fb, roughness: 1, flatShading: true });
  const coal = mat(0x1c1c20, 0.8);
  const ballAt = (r: number, y: number) => {
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), snow);
    ball.position.y = y;
    snowman.add(ball);
  };
  ballAt(0.42, -0.36);
  ballAt(0.3, 0.2);
  ballAt(0.22, 0.6);
  const carrot = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.2, 6), mat(0xf08a24, 0.7));
  carrot.rotation.x = Math.PI / 2;
  carrot.position.set(0, 0.6, 0.3);
  snowman.add(carrot);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.03), coal);
    eye.position.set(side * 0.08, 0.67, 0.2);
    snowman.add(eye);
  }
  for (const y of [0.1, 0.25]) {
    const button = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.03), coal);
    button.position.set(0, y, 0.29);
    snowman.add(button);
  }
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.055, 6, 12), red);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.43;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 12), coal);
  brim.position.y = 0.79;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.24, 12), coal);
  crown.position.y = 0.92;
  snowman.add(scarf, brim, crown);
  const SNOWMAN = { x: -6.5, z: 7.5 };
  // Faces the middle of the lawn.
  const facing = Math.atan2(-SNOWMAN.x, 2 - SNOWMAN.z);
  props.add(
    snowman,
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(SNOWMAN.x, 0.78, SNOWMAN.z)
      .setRotation({ x: 0, y: Math.sin(facing / 2), z: 0, w: Math.cos(facing / 2) })
      .setAngularDamping(0.5),
    [
      RAPIER.ColliderDesc.cuboid(0.3, 0.2, 0.3).setTranslation(0, -0.58, 0).setMass(3).setFriction(0.9),
      RAPIER.ColliderDesc.ball(0.4).setTranslation(0, -0.36, 0).setMass(1.5),
      RAPIER.ColliderDesc.ball(0.3).setTranslation(0, 0.2, 0).setMass(1),
      RAPIER.ColliderDesc.ball(0.24).setTranslation(0, 0.68, 0).setMass(0.6),
    ],
    { label: 'snowman', radius: 0.6, mess: 30 },
  );

  // --- The neighbourhood ----------------------------------------------------------------
  // Lights along every hedge.
  const hedgeTop = 1.56;
  const hedgeRun = (x0: number, x1: number, z: number) => {
    for (let x = x0; x < x1 - 0.1; x += 4) string([x, hedgeTop, z], [Math.min(x + 4, x1), hedgeTop, z], 0.2, 0.55);
  };
  const L = STREET.halfLength;
  hedgeRun(-L, -YARD_HALF, STREET.fenceZ - 0.4);
  hedgeRun(YARD_HALF, L, STREET.fenceZ - 0.4);
  hedgeRun(-L, L, STREET.farEdgeZ + 0.05);

  // Lit trees on the neighbours' lawns.
  for (const [x, z, h] of [
    [-37, -29.6, 3.2],
    [-15, -29.8, 2.8],
    [8, -29.6, 3.2],
    [31, -29.8, 2.8],
    [-30.5, -13.1, 3],
    [30.5, -13.1, 3],
  ]) {
    const t = tree(h);
    t.position.set(x, 0, z);
    shadows(t);
    scene.add(t);
  }

  // Wreaths on the lamp posts.
  for (const x of [-30, 0, 30]) wreath(x, 2.6, STREET.nearKerbZ + 0.5 - 0.13, 0.3, true);

  // Strings of lights across the road, on their own poles.
  const poleMat = mat(0x2a2d33, 0.7);
  for (const x of [-15, 15]) {
    const zs = [STREET.nearKerbZ + 0.5, STREET.farKerbZ - 0.5];
    for (const z of zs) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.6, 8), poleMat);
      pole.position.set(x, 2.3, z);
      pole.castShadow = true;
      scene.add(pole);
      world.createCollider(RAPIER.ColliderDesc.cylinder(2.3, 0.09).setTranslation(x, 2.3, z));
      // Red ribbon wound round the pole.
      for (let y = 0.5; y < 4.4; y += 0.7) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 8), red);
        band.position.set(x, y, z);
        scene.add(band);
      }
    }
    string([x, 4.55, zs[0]], [x, 4.55, zs[1]], 0.6, 0.4);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), gold);
    star.scale.set(1, 1.3, 0.45);
    star.rotation.y = Math.PI / 2;
    star.position.set(x, 3.6, (zs[0] + zs[1]) / 2);
    scene.add(star);
  }

  // --- Build the bulbs: one instanced mesh per colour ---------------------------------------
  const m = new THREE.Matrix4();
  placed.forEach((points, i) => {
    const mesh = new THREE.InstancedMesh(bulbGeo, bulbMats[i], points.length);
    points.forEach((p, j) => mesh.setMatrixAt(j, m.makeTranslation(...p)));
    mesh.frustumCulled = false;
    scene.add(mesh);
  });

  const base = BULB_COLORS.map((c) => new THREE.Color(c));
  return {
    update(time) {
      bulbMats.forEach((material, i) => {
        const pulse = 0.7 + 0.3 * Math.sin(time * 2.2 + i * 1.7);
        material.color.copy(base[i]).multiplyScalar(pulse);
      });
    },
  };
}
