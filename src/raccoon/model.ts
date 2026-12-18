import * as THREE from 'three';

export interface PoseInput {
  /** Horizontal speed in m/s. */
  speed: number;
  /** Vertical speed in m/s. */
  vy: number;
  grounded: boolean;
  flopped: boolean;
  /** 0 = empty, 1 = stuffed. */
  belly: number;
}

const FUR = 0xa8a096;
const FUR_LIGHT = 0xd9d2c4;
const FUR_DARK = 0x383230;

/**
 * Placeholder raccoon built from primitive shapes. Faces +Z; the origin is
 * the centre of the physics capsule, with the paws at y = -groundOffset.
 */
export class RaccoonModel {
  readonly root = new THREE.Group();
  private body: THREE.Mesh;
  private head = new THREE.Group();
  private legs: THREE.Group[] = [];
  private tail: THREE.Group[] = [];
  private stride = 0;
  private time = 0;
  private flopBlend = 0;
  private chompTime = 0;

  constructor() {
    const fur = new THREE.MeshStandardMaterial({ color: FUR, roughness: 0.9 });
    const light = new THREE.MeshStandardMaterial({ color: FUR_LIGHT, roughness: 0.9 });
    const dark = new THREE.MeshStandardMaterial({ color: FUR_DARK, roughness: 0.8 });
    const eye = new THREE.MeshStandardMaterial({
      color: 0xfff3b0,
      emissive: 0xffe680,
      emissiveIntensity: 1.6,
    });

    // Body: a fat capsule lying along Z.
    this.body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.36, 6, 14), fur);
    this.body.rotation.x = Math.PI / 2;
    this.body.scale.set(1, 1, 1.08);
    this.root.add(this.body);

    // Head.
    this.head.position.set(0, 0.1, 0.4);
    this.root.add(this.head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), fur);
    skull.scale.set(1.12, 0.95, 1);
    this.head.add(skull);

    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), light);
    snout.position.set(0, -0.045, 0.15);
    snout.scale.set(1, 0.8, 1.3);
    this.head.add(snout);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), dark);
    nose.position.set(0, -0.03, 0.245);
    this.head.add(nose);

    for (const side of [-1, 1]) {
      // The bandit mask.
      const mask = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), dark);
      mask.position.set(side * 0.075, 0.025, 0.105);
      mask.scale.set(1.15, 0.75, 0.7);
      this.head.add(mask);

      const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eye);
      eyeball.position.set(side * 0.07, 0.035, 0.158);
      this.head.add(eyeball);

      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.1, 8), fur);
      ear.position.set(side * 0.115, 0.15, -0.02);
      ear.rotation.z = -side * 0.35;
      this.head.add(ear);
      const earTip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.06, 8), light);
      earTip.position.set(side * 0.115, 0.155, 0.005);
      earTip.rotation.z = -side * 0.35;
      this.head.add(earTip);
    }

    // Legs: pivot at the hip, paw at the ground.
    for (const [x, z] of [
      [-0.12, 0.2],
      [0.12, 0.2],
      [-0.12, -0.2],
      [0.12, -0.2],
    ]) {
      const hip = new THREE.Group();
      hip.position.set(x, -0.08, z);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.16, 8), dark);
      leg.position.y = -0.08;
      hip.add(leg);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), dark);
      paw.position.set(0, -0.155, 0.02);
      paw.scale.set(1, 0.5, 1.3);
      hip.add(paw);
      this.root.add(hip);
      this.legs.push(hip);
    }

    // Tail: a chain of striped segments, each parented to the last.
    let parent: THREE.Object3D = this.root;
    for (let i = 0; i < 7; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i === 0 ? 0.06 : 0, i === 0 ? -0.36 : -0.085);
      const r = 0.095 - i * 0.008;
      const ring = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), i % 2 === 0 ? fur : dark);
      ring.scale.set(1, 1, 0.75);
      seg.add(ring);
      parent.add(seg);
      this.tail.push(seg);
      parent = seg;
    }

    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
  }

  /** Play the bite animation. */
  chomp() {
    this.chompTime = 0.22;
  }

  update(dt: number, pose: PoseInput) {
    this.time += dt;
    this.stride += pose.speed * dt * 4.2;
    const target = pose.flopped ? 1 : 0;
    this.flopBlend += (target - this.flopBlend) * Math.min(1, dt * 10);
    const flop = this.flopBlend;
    const gait = Math.min(1, pose.speed / 3) * (pose.grounded ? 1 : 0.3);
    const air = pose.grounded ? 0 : 1;

    // Legs: diagonal pairs when running, stretched in the air, splayed when limp.
    this.legs.forEach((hip, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const front = i < 2 ? 1 : -1;
      const diagonal = i === 0 || i === 3 ? 0 : Math.PI;
      const run = Math.sin(this.stride + diagonal) * 0.9 * gait;
      const reach = air * front * -0.7;
      const limp = Math.sin(this.time * 9 + i * 1.7) * 0.25;
      hip.rotation.x = (run + reach) * (1 - flop) + (front * -0.5 + limp) * flop;
      hip.rotation.z = side * 1.1 * flop;
    });

    // A full belly makes for a rounder raccoon.
    this.body.scale.set(1 + 0.45 * pose.belly, 1 + 0.08 * pose.belly, 1.08 * (1 + 0.4 * pose.belly));

    // Body bob and head.
    this.body.position.y = Math.abs(Math.sin(this.stride)) * 0.025 * gait * (1 - flop);
    this.chompTime = Math.max(0, this.chompTime - dt);
    const bite = Math.sin((this.chompTime / 0.22) * Math.PI);
    this.head.rotation.x = -pose.vy * 0.03 * air * (1 - flop) + bite * 0.55;
    this.head.position.z = 0.4 + bite * 0.1;
    this.head.rotation.z = Math.sin(this.time * 7) * 0.25 * flop;

    // Tail: gentle wag, lifts when airborne, flails when limp.
    this.tail.forEach((seg, i) => {
      const wag = Math.sin(this.time * (3 + gait * 6) - i * 0.6) * (0.08 + gait * 0.1 + flop * 0.25);
      seg.rotation.y = wag;
      seg.rotation.x = (i === 0 ? 0.55 : 0.16) + air * 0.06 - flop * 0.2;
    });
  }
}
