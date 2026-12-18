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
  private legs: THREE.Group[] = [];
  private broomArm = new THREE.Group();
  private stride = 0;
  private yawQuat = new THREE.Quaternion();

  constructor(world: RAPIER.World, scene: THREE.Scene) {
    this.walker = new Walker(world, 0.3, 0.55, 60);
    this.walker.setActive(false);
    this.buildModel();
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

    const walking = this.state === 'chase' || this.state === 'leaving';
    this.stride += (walking ? this.walker.speed : 0) * dt * 3;
    const swing = walking ? Math.sin(this.stride) * 0.6 : 0;
    this.legs[0].rotation.x = swing;
    this.legs[1].rotation.x = -swing;

    // Broom: carried at the ready, raised overhead in the wind-up, brought down hard.
    let want = -0.5;
    if (this.state === 'windup') want = -2.4;
    else if (this.state === 'rest') want = 0.7;
    else if (this.state === 'down') want = -1.4;
    const rate = this.state === 'rest' ? 22 : 9;
    this.broomArm.rotation.x += (want - this.broomArm.rotation.x) * Math.min(1, dt * rate);
  }

  private buildModel() {
    const m = (color: number, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });
    const robe = m(0xb04a5a);
    const skin = m(0xe8b796);
    const pyjama = m(0x6f86b5);

    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.13, 0.8, 0);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.8, 0.17), pyjama);
      leg.position.y = -0.4;
      const slipper = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.34), m(0xf08bb4));
      slipper.position.set(0, -0.76, 0.07);
      hip.add(leg, slipper);
      this.model.add(hip);
      this.legs.push(hip);
    }

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.33, 0.85, 12), robe);
    torso.position.y = 1.15;
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.07, 12), m(0x7d2f3c));
    belt.position.y = 1.02;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 10), skin);
    head.position.y = 1.75;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), m(0xd9d9de));
    hair.position.y = 1.78;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), skin);
    nose.position.set(0, 1.73, 0.19);
    this.model.add(torso, belt, head, hair, nose);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), m(0x1b1b1b));
      eye.position.set(side * 0.07, 1.78, 0.17);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.02), m(0x55555a));
      brow.position.set(side * 0.07, 1.84, 0.17);
      brow.rotation.z = -side * 0.5; // furious
      this.model.add(eye, brow);
    }

    const offArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.6, 0.12), robe);
    offArm.position.set(-0.33, 1.2, 0);
    this.model.add(offArm);

    // The broom arm pivots at the shoulder; the broom is held out in front.
    this.broomArm.position.set(0.33, 1.45, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.6, 0.12), robe);
    arm.position.set(0, -0.2, 0.2);
    arm.rotation.x = -0.9;
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.7, 6), m(0xc9a25a));
    stick.position.set(0, -0.5, 0.75);
    stick.rotation.x = Math.PI / 2 - 0.5;
    const bristles = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.28, 0.1), m(0xe0c060));
    bristles.position.set(0, -0.98, 1.45);
    bristles.rotation.x = -0.5;
    this.broomArm.add(arm, stick, bristles);
    this.broomArm.rotation.x = -0.5;
    this.model.add(this.broomArm);

    this.model.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
  }
}
