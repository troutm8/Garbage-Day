import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { Prop } from '../world/props';
import { Walker } from './walker';

export type DogState = 'sleep' | 'chase' | 'toFood' | 'eat' | 'pause' | 'home';

const SPEED = 5.2;
const NIP_RANGE = 1.0;
const SNIFF_RANGE = 5;
const EAT_TIME = 1.2;
/** After a snack the dog remembers the raccoon for this long before food tempts it again. */
const FOCUS_TIME = 4;

export interface DogWorld {
  target: { x: number; y: number; z: number };
  /** Food lying around that the dog could get to. */
  findFood(x: number, z: number, range: number): Prop | null;
  eatFood(prop: Prop): void;
  onNip(dx: number, dz: number): void;
}

/** Sleeps by its kennel until the noise wakes it, then chases — unless there is food. */
export class Dog {
  readonly model = new THREE.Group();
  state: DogState = 'sleep';
  private walker: Walker;
  private timer = 0;
  private focus = 0;
  private sniff = 0;
  private food: Prop | null = null;
  private legs: THREE.Group[] = [];
  private tail = new THREE.Group();
  private head = new THREE.Group();
  private stride = 0;
  private time = 0;

  constructor(
    world: RAPIER.World,
    scene: THREE.Scene,
    private bed: { x: number; z: number },
  ) {
    this.walker = new Walker(world, 0.3, 0.05, 18);
    this.walker.place(bed.x, bed.z, 0.6);
    this.buildModel();
    scene.add(this.model);
  }

  get position() {
    return this.walker.position;
  }

  wake() {
    if (this.state !== 'sleep' && this.state !== 'home') return;
    this.state = 'chase';
    this.focus = FOCUS_TIME;
  }

  /** Calm down and go back to bed. */
  settle() {
    if (this.state !== 'sleep') this.state = 'home';
  }

  fixedUpdate(dt: number, w: DogWorld) {
    this.timer -= dt;
    this.focus -= dt;
    this.sniff -= dt;
    const p = this.walker.position;

    switch (this.state) {
      case 'sleep':
        this.walker.halt(dt);
        break;

      case 'chase': {
        const dx = w.target.x - p.x;
        const dz = w.target.z - p.z;
        const dist = Math.hypot(dx, dz);
        this.walker.steer(w.target.x, w.target.z, SPEED, dt);
        if (dist < NIP_RANGE && Math.abs(w.target.y - p.y) < 0.8) {
          w.onNip(dx / (dist || 1), dz / (dist || 1));
          this.state = 'pause';
          this.timer = 2;
        } else if (this.focus <= 0 && this.sniff <= 0) {
          this.sniff = 0.3;
          const food = w.findFood(p.x, p.z, SNIFF_RANGE);
          if (food) {
            this.food = food;
            this.state = 'toFood';
          }
        }
        break;
      }

      case 'toFood': {
        const food = this.food;
        if (!food || food.removed) {
          this.state = 'chase';
          break;
        }
        const t = food.body.translation();
        if (this.walker.steer(t.x, t.z, SPEED * 0.8, dt) < 0.75) {
          this.state = 'eat';
          this.timer = EAT_TIME;
        }
        break;
      }

      case 'eat':
        this.walker.halt(dt);
        if (this.timer <= 0) {
          if (this.food && !this.food.removed) w.eatFood(this.food);
          this.food = null;
          this.state = 'chase';
          this.focus = FOCUS_TIME;
        }
        break;

      case 'pause':
        this.walker.halt(dt);
        if (this.timer <= 0) this.state = 'chase';
        break;

      case 'home':
        if (this.walker.steer(this.bed.x, this.bed.z, SPEED * 0.5, dt) < 0.5) this.state = 'sleep';
        break;
    }
  }

  frameUpdate(dt: number) {
    this.time += dt;
    const p = this.walker.position;
    const asleep = this.state === 'sleep';
    // Lie down to sleep.
    const drop = asleep ? 0.17 : 0;
    this.model.position.set(p.x, p.y - drop, p.z);
    this.model.rotation.y = this.walker.yaw;

    const speed = this.walker.speed;
    this.stride += speed * dt * 5;
    const gait = Math.min(1, speed / 2);
    this.legs.forEach((leg, i) => {
      const phase = i === 0 || i === 3 ? 0 : Math.PI;
      leg.rotation.x = asleep ? (i < 2 ? -1.3 : 1.3) : Math.sin(this.stride + phase) * 0.9 * gait;
    });
    this.tail.rotation.y = asleep ? 0 : Math.sin(this.time * 14) * 0.6;
    const eating = this.state === 'eat';
    this.head.rotation.x = asleep ? 0.5 : eating ? 0.8 + Math.sin(this.time * 18) * 0.15 : 0;
    this.head.position.y = 0.2 - (eating ? 0.12 : 0);
  }

  private buildModel() {
    const m = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
    const coat = m(0xa8702f);
    const dark = m(0x5e3a17);

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.32, 0.74), coat);
    this.model.add(body);

    this.head.position.set(0, 0.2, 0.42);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.28), coat);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.2), m(0xd9b98a));
    snout.position.set(0, -0.05, 0.22);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.05), m(0x1b1b1b));
    nose.position.set(0, -0.01, 0.33);
    this.head.add(skull, snout, nose);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.14), dark);
      ear.position.set(side * 0.17, 0.02, -0.02);
      ear.rotation.z = side * 0.25;
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.02), m(0x1b1b1b));
      eye.position.set(side * 0.08, 0.05, 0.145);
      this.head.add(ear, eye);
    }
    this.model.add(this.head);

    for (const [x, z] of [
      [-0.12, 0.26],
      [0.12, 0.26],
      [-0.12, -0.26],
      [0.12, -0.26],
    ]) {
      const hip = new THREE.Group();
      hip.position.set(x, -0.12, z);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.09), dark);
      leg.position.y = -0.11;
      hip.add(leg);
      this.model.add(hip);
      this.legs.push(hip);
    }

    this.tail.position.set(0, 0.12, -0.37);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.3), dark);
    tail.position.set(0, 0.08, -0.12);
    tail.rotation.x = 0.7;
    this.tail.add(tail);
    this.model.add(this.tail);

    this.model.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
  }
}
