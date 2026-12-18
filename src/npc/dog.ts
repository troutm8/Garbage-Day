import { Animated } from './animated';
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
  private body = new Animated('pets/animal-dog', 0.68);

  constructor(
    world: RAPIER.World,
    scene: THREE.Scene,
    private bed: { x: number; z: number },
  ) {
    this.walker = new Walker(world, 0.3, 0.05, 18);
    this.walker.place(bed.x, bed.z, 0.6);
    this.model.add(this.body.root);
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
    const p = this.walker.position;
    const asleep = this.state === 'sleep';
    this.model.position.set(p.x, p.y - this.walker.centreHeight, p.z);
    this.model.rotation.y = this.walker.yaw;
    // Curl up small to sleep.
    const squash = asleep ? 0.72 : 1;
    this.model.scale.y += (squash - this.model.scale.y) * Math.min(1, dt * 6);

    const speed = this.walker.speed;
    if (asleep) this.body.play('static');
    else if (this.state === 'eat') this.body.play('eat');
    else if (speed > 3.2) this.body.play('run', speed / 4.5);
    else if (speed > 0.4) this.body.play('walk', Math.max(0.8, speed / 2));
    else this.body.play('idle');
    this.body.update(dt);
  }
}
