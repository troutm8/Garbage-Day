import { Animated } from './animated';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { Walker } from './walker';

export type HomeownerState = 'away' | 'chase' | 'windup' | 'rest' | 'down' | 'leaving';

const SPEED = 3.9;
const SWING_RANGE = 1.7;
const HIT_RANGE = 2.2;
const WINDUP = 0.45;
const REST = 1.5;
const DOWN_TIME = 3.5;

/** How far below the shoulder the hand is, in metres. */
const HAND_DROP = 0.45;
const UP = new THREE.Vector3(0, 1, 0);

/** What the homeowner needs to know about the world each step. */
export interface HomeownerWorld {
  target: { x: number; y: number; z: number };
  /** Called when the broom connects, with the direction of the sweep. */
  onSweep(dx: number, dz: number): void;
}

/**
 * Comes out in a dressing gown when the noise gets too much, chases the
 * raccoon and sweeps it across the yard. Can be bowled over.
 */
export class Homeowner {
  readonly model = new THREE.Group();
  state: HomeownerState = 'away';
  private walker: Walker;
  private timer = 0;
  private home = { x: 0, z: 0 };
  private body = new Animated('people/character-a', 1.78);
  private yawQuat = new THREE.Quaternion();

  constructor(world: RAPIER.World, scene: THREE.Scene) {
    this.walker = new Walker(world, 0.3, 0.55, 60);
    this.walker.setActive(false);
    this.model.add(this.body.root);
    this.addBroom();
    this.model.visible = false;
    scene.add(this.model);
  }

  get position() {
    return this.walker.position;
  }

  get isOut() {
    return this.state !== 'away';
  }

  get isStanding() {
    return this.state === 'chase' || this.state === 'windup' || this.state === 'rest' || this.state === 'leaving';
  }

  /** Step out of a doorway at (x, z) and start the chase. */
  emerge(x: number, z: number, yaw: number) {
    this.home = { x, z };
    this.walker.setActive(true);
    this.walker.body.setEnabledRotations(false, false, false, true);
    this.walker.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    this.walker.place(x, z, yaw);
    this.model.visible = true;
    this.state = 'chase';
    this.timer = 0;
  }

  /** Give up and head back indoors. */
  leave() {
    if (this.state === 'chase' || this.state === 'rest' || this.state === 'windup') this.state = 'leaving';
  }

  /** Vanish at once (used when switching between indoors and outdoors). */
  vanish() {
    this.state = 'away';
    this.walker.setActive(false);
    this.model.visible = false;
  }

  /** Knocked flat by something heavy and fast. */
  bowlOver(vx: number, vz: number) {
    if (!this.isStanding) return;
    this.state = 'down';
    this.timer = DOWN_TIME;
    const body = this.walker.body;
    body.setEnabledRotations(true, true, true, true);
    // The capsule is frictionless so it can walk; drag stops it skating across the lawn.
    body.setLinearDamping(2.2);
    body.setAngularDamping(1.5);
    body.setLinvel({ x: vx * 0.6, y: 3, z: vz * 0.6 }, true);
    // Topple in the direction of the hit.
    body.setAngvel({ x: vz * 0.9, y: 0, z: -vx * 0.9 }, true);
  }

  fixedUpdate(dt: number, w: HomeownerWorld) {
    if (this.state === 'away') return;
    const p = this.walker.position;
    const dx = w.target.x - p.x;
    const dz = w.target.z - p.z;
    const dist = Math.hypot(dx, dz);
    this.timer -= dt;

    switch (this.state) {
      case 'chase':
        this.walker.steer(w.target.x, w.target.z, SPEED, dt);
        if (dist < SWING_RANGE && Math.abs(w.target.y - p.y) < 1.8) {
          this.state = 'windup';
          this.timer = WINDUP;
        }
        break;
      case 'windup':
        this.walker.halt(dt);
        this.walker.face(Math.atan2(dx, dz), dt * 2);
        if (this.timer <= 0) {
          if (dist < HIT_RANGE && Math.abs(w.target.y - p.y) < 1.8) w.onSweep(dx / (dist || 1), dz / (dist || 1));
          this.state = 'rest';
          this.timer = REST;
        }
        break;
      case 'rest':
        this.walker.halt(dt);
        if (this.timer <= 0) this.state = 'chase';
        break;
      case 'down':
        if (this.timer <= 0) {
          // Back on their feet, where they fell.
          const body = this.walker.body;
          body.setEnabledRotations(false, false, false, true);
          body.setLinearDamping(0);
          body.setAngularDamping(0);
          body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
          body.setAngvel({ x: 0, y: 0, z: 0 }, true);
          this.walker.place(p.x, p.z, this.walker.yaw);
          this.state = 'rest';
          this.timer = 1;
        }
        break;
      case 'leaving':
        if (this.walker.steer(this.home.x, this.home.z, SPEED * 0.8, dt) < 0.7) this.vanish();
        break;
    }
  }

  frameUpdate(dt: number) {
    if (this.state === 'away') return;
    const p = this.walker.position;
    const r = this.walker.body.rotation();
    this.yawQuat.setFromAxisAngle(UP, this.walker.yaw);
    this.model.quaternion.set(r.x, r.y, r.z, r.w).multiply(this.yawQuat);
    // The model's origin is at the feet; the body's is mid-capsule.
    this.model.position.set(0, -this.walker.centreHeight, 0).applyQuaternion(this.model.quaternion);
    this.model.position.x += p.x;
    this.model.position.y += p.y;
    this.model.position.z += p.z;

    const speed = this.walker.speed;
    switch (this.state) {
      case 'windup':
      case 'rest':
        // One swing, timed so the broom comes down as the wind-up ends.
        this.body.play('attack-melee-right', this.body.duration('attack-melee-right') / (WINDUP * 2), true);
        break;
      case 'down':
        this.body.play('static');
        break;
      default:
        if (speed > 2.6) this.body.play('sprint', speed / 3.9);
        else if (speed > 0.3) this.body.play('walk');
        else this.body.play('idle');
    }
    this.body.update(dt);
  }

  /** Put a broom in the right hand. */
  private addBroom() {
    const arm = this.body.part('arm-right');
    if (!arm) return;
    const m = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
    const broom = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.6, 6), m(0xc9a25a));
    stick.rotation.x = Math.PI / 2;
    stick.position.z = 0.55;
    const bristles = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.3), m(0xe0c060));
    bristles.position.z = 1.45;
    broom.add(stick, bristles);
    broom.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    // The broom is built in metres; the arm lives in the model's own, larger units.
    arm.updateWorldMatrix(true, false);
    const scale = new THREE.Vector3().setFromMatrixScale(arm.matrixWorld);
    broom.scale.setScalar(1 / scale.x);
    broom.position.set(0, -HAND_DROP / scale.x, 0);
    arm.add(broom);
  }
}
