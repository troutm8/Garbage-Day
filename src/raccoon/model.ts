import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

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

const FUR = 0x8f8a93;
const FUR_LIGHT = 0xe9e2d2;
const FUR_DARK = 0x35303a;
const PINK = 0xe59aa0;

const block = (w: number, h: number, d: number, material: THREE.Material, bevel = 0.25) => {
  const radius = Math.min(w, h, d) * bevel;
  return new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, radius), material);
};

/**
 * The raccoon, built from chunky bevelled blocks to sit alongside the
 * blocky CC0 models. Faces +Z; the origin is the centre of the physics
 * capsule, with the paws at y = -groundOffset.
 */
export class RaccoonModel {
  readonly root = new THREE.Group();
  private body: THREE.Group;
  private head = new THREE.Group();
  private legs: THREE.Group[] = [];
  private tail: THREE.Group[] = [];
  private hat: THREE.Group[] = [];
  private stride = 0;
  private time = 0;
  private flopBlend = 0;
  private chompTime = 0;

  constructor() {
    const flat = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0 });
    const fur = flat(FUR);
    const light = flat(FUR_LIGHT);
    const dark = flat(FUR_DARK);
    const pink = flat(PINK);
    const eye = new THREE.MeshStandardMaterial({
      color: 0xfff3b0,
      emissive: 0xffe680,
      emissiveIntensity: 1.6,
    });
    const add = (parent: THREE.Object3D, mesh: THREE.Mesh, x: number, y: number, z: number) => {
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };

    // Body: one fat block with a pale tummy.
    this.body = new THREE.Group();
    this.root.add(this.body);
    add(this.body, block(0.4, 0.34, 0.6, fur), 0, 0, 0);
    add(this.body, block(0.3, 0.1, 0.44, light), 0, -0.13, 0.02);

    // Head: as wide as the body, the way the blocky pets are built.
    this.head.position.set(0, 0.1, 0.4);
    this.root.add(this.head);
    add(this.head, block(0.46, 0.36, 0.34, fur), 0, 0, 0);
    // Pale brow, the bandit mask below it, then the muzzle.
    add(this.head, block(0.4, 0.07, 0.05, light, 0.3), 0, 0.105, 0.155);
    add(this.head, block(0.2, 0.13, 0.12, light), 0, -0.085, 0.19);
    add(this.head, block(0.075, 0.055, 0.05, dark, 0.35), 0, -0.04, 0.255);
    for (const side of [-1, 1]) {
      add(this.head, block(0.2, 0.12, 0.05, dark, 0.3), side * 0.125, 0.02, 0.16);
      add(this.head, block(0.055, 0.055, 0.03, eye, 0.3), side * 0.105, 0.025, 0.183);
      add(this.head, block(0.13, 0.13, 0.07, fur), side * 0.155, 0.215, -0.04);
      add(this.head, block(0.07, 0.075, 0.03, pink, 0.3), side * 0.155, 0.21, -0.008);
    }

    // A Santa hat: fur trim, then a floppy red cone that droops to one side.
    const red = flat(0xc8242b);
    const trim = flat(0xf6f4ee);
    const hat = new THREE.Group();
    hat.position.set(0, 0.185, 0.02);
    hat.rotation.set(-0.12, 0, -0.1);
    this.head.add(hat);
    add(hat, block(0.31, 0.08, 0.3, trim, 0.4), 0, 0.03, 0);
    let top: THREE.Object3D = hat;
    [0.25, 0.2, 0.15, 0.1].forEach((size, i) => {
      const seg = new THREE.Group();
      seg.position.y = i === 0 ? 0.06 : 0.085;
      add(seg, block(size, 0.11, size, red, 0.3), 0, 0.045, 0);
      top.add(seg);
      this.hat.push(seg);
      top = seg;
    });
    add(top, block(0.1, 0.1, 0.1, trim, 0.45), 0, 0.13, 0);

    // Legs: stubby blocks that pivot at the hip, paw at the ground.
    for (const [x, z] of [
      [-0.125, 0.2],
      [0.125, 0.2],
      [-0.125, -0.2],
      [0.125, -0.2],
    ]) {
      const hip = new THREE.Group();
      hip.position.set(x, -0.08, z);
      add(hip, block(0.12, 0.2, 0.12, dark), 0, -0.08, 0);
      add(hip, block(0.13, 0.06, 0.16, dark, 0.35), 0, -0.15, 0.02);
      this.root.add(hip);
      this.legs.push(hip);
    }

    // Tail: a chain of striped blocks, each parented to the last.
    let parent: THREE.Object3D = this.root;
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i === 0 ? 0.06 : 0, i === 0 ? -0.33 : -0.1);
      const size = i === 5 ? 0.13 : 0.19 - i * 0.008;
      add(seg, block(size, size, 0.105, i % 2 === 0 ? fur : dark, 0.22), 0, 0, 0);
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

    // The hat droops sideways, bounces with the run and trails behind in the air.
    this.hat.forEach((seg, i) => {
      if (i === 0) return;
      const bounce = Math.sin(this.stride * 2 - i * 0.7) * 0.1 * gait;
      seg.rotation.z = -0.42 + bounce + Math.sin(this.time * 8 + i) * 0.2 * flop;
      seg.rotation.x = -0.25 * gait - air * 0.3;
    });

    // Tail: gentle wag, lifts when airborne, flails when limp.
    this.tail.forEach((seg, i) => {
      const wag = Math.sin(this.time * (3 + gait * 6) - i * 0.6) * (0.08 + gait * 0.1 + flop * 0.25);
      seg.rotation.y = wag;
      seg.rotation.x = (i === 0 ? 0.55 : 0.16) + air * 0.06 - flop * 0.2;
    });
  }
}
