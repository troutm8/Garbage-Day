import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { FIXED_STEP } from '../engine/physics';
import type { Input } from '../engine/input';
import { RaccoonModel } from './model';

export type RaccoonState = 'run' | 'flop' | 'recover';

const RADIUS = 0.26;
const HALF_LENGTH = 0.2;
const MASS = 8;
const WALK_SPEED = 3.4;
const SPRINT_SPEED = 6.4;
const JUMP_SPEED = 7.2;
const GROUND_ACCEL = 14;
const AIR_ACCEL = 4;
const TURN_RATE = 14;
const MAX_TURN_SPEED = 12;
const COYOTE_TIME = 0.1;
const JUMP_BUFFER = 0.12;
/** Landing faster than this knocks the raccoon limp. */
const HARD_LANDING_SPEED = 11;
const MIN_FLOP_TIME = 0.35;

const FORWARD = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);

/**
 * The player. A dynamic capsule lying along its heading. While running, only
 * yaw is free and we steer by setting velocities; flopping unlocks every axis
 * and lets physics do the comedy.
 */
export class Raccoon {
  readonly model = new RaccoonModel();
  readonly body: RAPIER.RigidBody;
  state: RaccoonState = 'run';
  grounded = false;
  /** 0 = empty, 1 = stuffed. A full belly is slower, heavier-footed and bouncier. */
  belly = 0;
  /** While dragging something, a point to keep facing, so the raccoon backs away from it. */
  faceTarget: { x: number; z: number } | null = null;

  private collider: RAPIER.Collider;
  private yaw = 0;
  private coyote = 0;
  private jumpBuffer = 0;
  private jumpCooldown = 0;
  private flopTime = 0;
  private wriggleTimer = 0;
  private lastAirVy = 0;
  private recoverTarget = new THREE.Quaternion();
  private scratchQuat = new THREE.Quaternion();
  private scratchVec = new THREE.Vector3();

  constructor(
    private world: RAPIER.World,
    spawn: THREE.Vector3,
    facing = 0,
  ) {
    this.yaw = facing;
    const face = new THREE.Quaternion().setFromAxisAngle(UP, facing);
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(spawn.x, spawn.y, spawn.z)
        .setRotation({ x: face.x, y: face.y, z: face.z, w: face.w })
        .enabledRotations(false, true, false)
        .setCcdEnabled(true),
    );
    // Rapier capsules stand along Y; tip this one over to lie along Z.
    const lieDown = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(HALF_LENGTH, RADIUS).setRotation(lieDown).setMass(MASS),
      this.body,
    );
    this.setGrip(false);
  }

  get position() {
    return this.body.translation();
  }

  /** Direction the raccoon faces, as a yaw angle (0 = +Z). */
  get heading() {
    return this.yaw;
  }

  /** Horizontal speed, for animation. */
  get speed() {
    const v = this.body.linvel();
    return Math.hypot(v.x, v.z);
  }

  /** Run once per physics step, before the world steps. */
  fixedUpdate(input: Input, cameraYaw: number) {
    const dt = FIXED_STEP;
    this.updateGrounded(dt);

    if (this.state === 'run') this.updateRun(input, cameraYaw, dt);
    else if (this.state === 'flop') this.updateFlop(input, cameraYaw, dt);
    else this.updateRecover();
  }

  // --- Running ---------------------------------------------------------------

  private updateRun(input: Input, cameraYaw: number, dt: number) {
    const v = this.body.linvel();

    if (this.justLanded && Math.min(this.lastAirVy, v.y) < -HARD_LANDING_SPEED) {
      this.enterFlop(false);
      return;
    }
    if (input.wasPressed('KeyQ')) {
      this.enterFlop(true);
      return;
    }

    // Camera-relative movement direction.
    const ix = (input.isDown('KeyD', 'ArrowRight') ? 1 : 0) - (input.isDown('KeyA', 'ArrowLeft') ? 1 : 0);
    const iz = (input.isDown('KeyW', 'ArrowUp') ? 1 : 0) - (input.isDown('KeyS', 'ArrowDown') ? 1 : 0);
    const sin = Math.sin(cameraYaw);
    const cos = Math.cos(cameraYaw);
    let dx = ix * cos - iz * sin;
    let dz = -ix * sin - iz * cos;
    const len = Math.hypot(dx, dz);
    const moving = len > 0;
    if (moving) {
      dx /= len;
      dz /= len;
    }

    const top = (input.isDown('ShiftLeft', 'ShiftRight') ? SPRINT_SPEED : WALK_SPEED) * (1 - 0.25 * this.belly);
    const k = Math.min(1, (this.grounded ? GROUND_ACCEL : AIR_ACCEL) * dt);
    let vx = v.x;
    let vz = v.z;
    // In the air, keep momentum unless the player is steering.
    if (this.grounded || moving) {
      vx += (dx * top - vx) * k;
      vz += (dz * top - vz) * k;
    }

    // Jump, with a little forgiveness either side of the edge.
    let vy = v.y;
    if (input.wasPressed('Space')) this.jumpBuffer = JUMP_BUFFER;
    if (this.jumpBuffer > 0 && this.coyote > 0 && this.jumpCooldown <= 0) {
      vy = JUMP_SPEED * (1 - 0.12 * this.belly);
      this.jumpBuffer = 0;
      this.coyote = 0;
      this.jumpCooldown = 0.2;
      this.grounded = false;
    }
    this.jumpBuffer -= dt;
    this.jumpCooldown -= dt;

    this.body.setLinvel({ x: vx, y: vy, z: vz }, true);

    // Turn to face the direction of travel.
    let turn = 0;
    if (moving || this.faceTarget) {
      const p = this.body.translation();
      const want = this.faceTarget
        ? Math.atan2(this.faceTarget.x - p.x, this.faceTarget.z - p.z)
        : Math.atan2(dx, dz);
      const diff = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
      turn = THREE.MathUtils.clamp(diff * TURN_RATE, -MAX_TURN_SPEED, MAX_TURN_SPEED);
    }
    this.body.setAngvel({ x: 0, y: turn, z: 0 }, true);
  }

  // --- Flopping --------------------------------------------------------------

  private enterFlop(voluntary: boolean) {
    this.state = 'flop';
    this.flopTime = 0;
    this.wriggleTimer = 0.3;
    this.body.setEnabledRotations(true, true, true, true);
    this.setGrip(true);

    const v = this.body.linvel();
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    if (voluntary) {
      // A little dive forwards so flopping from a standstill still does something.
      this.body.setLinvel({ x: v.x + fx * 1.5, y: Math.max(v.y, 0) + 3.2, z: v.z + fz * 1.5 }, true);
    }
    // Somersault about the raccoon's right-hand axis, plus some wobble.
    const spin = 6 + Math.hypot(v.x, v.z) * 0.8;
    this.body.setAngvel(
      { x: fz * spin + rand(2), y: rand(3), z: -fx * spin + rand(2) },
      true,
    );
  }

  /** Sent flying by something (a broom, a dog): go limp with the given velocity. */
  knock(velocity: { x: number; y: number; z: number }) {
    if (this.state !== 'flop') this.enterFlop(false);
    this.flopTime = 0;
    this.body.setLinvel(velocity, true);
    this.body.setAngvel({ x: rand(9), y: rand(6), z: rand(9) }, true);
  }

  private updateFlop(input: Input, cameraYaw: number, dt: number) {
    this.flopTime += dt;

    // Wriggle: holding a direction makes the limp raccoon flop along like a fish.
    this.wriggleTimer -= dt;
    const ix = (input.isDown('KeyD', 'ArrowRight') ? 1 : 0) - (input.isDown('KeyA', 'ArrowLeft') ? 1 : 0);
    const iz = (input.isDown('KeyW', 'ArrowUp') ? 1 : 0) - (input.isDown('KeyS', 'ArrowDown') ? 1 : 0);
    if ((ix !== 0 || iz !== 0) && this.wriggleTimer <= 0 && this.nearGround(RADIUS + HALF_LENGTH + 0.15)) {
      const sin = Math.sin(cameraYaw);
      const cos = Math.cos(cameraYaw);
      const len = Math.hypot(ix, iz);
      const dx = (ix * cos - iz * sin) / len;
      const dz = (-ix * sin - iz * cos) / len;
      const v = this.body.linvel();
      const w = this.body.angvel();
      this.body.setLinvel({ x: v.x * 0.5 + dx * 2.6, y: 3.4, z: v.z * 0.5 + dz * 2.6 }, true);
      // Tumble in the direction of travel.
      this.body.setAngvel({ x: w.x + dz * 5 + rand(2), y: w.y + rand(4), z: w.z - dx * 5 + rand(2) }, true);
      this.wriggleTimer = 0.42;
    }

    if (this.flopTime > MIN_FLOP_TIME && input.wasPressed('KeyQ', 'Space')) this.enterRecover();
  }

  private enterRecover() {
    this.state = 'recover';
    // Stand up facing wherever the nose points; if it points straight up or
    // down, keep the previous heading.
    const f = this.scratchVec.copy(FORWARD).applyQuaternion(this.readRotation());
    if (Math.hypot(f.x, f.z) > 0.2) this.yaw = Math.atan2(f.x, f.z);
    this.recoverTarget.setFromAxisAngle(UP, this.yaw);

    const v = this.body.linvel();
    this.body.setLinvel({ x: v.x * 0.5, y: Math.max(v.y, 4.5), z: v.z * 0.5 }, true);
    this.setGrip(false);
  }

  private updateRecover() {
    const q = this.readRotation();
    q.slerp(this.recoverTarget, 0.3);
    const done = q.angleTo(this.recoverTarget) < 0.04;
    if (done) q.copy(this.recoverTarget);
    this.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    if (done) {
      this.body.setEnabledRotations(false, true, false, true);
      this.state = 'run';
    }
  }

  // --- Helpers ---------------------------------------------------------------

  private justLanded = false;

  private updateGrounded(dt: number) {
    const was = this.grounded;
    const p = this.body.translation();
    const v = this.body.linvel();

    if (this.state === 'run') {
      const f = this.scratchVec.copy(FORWARD).applyQuaternion(this.readRotation());
      this.yaw = Math.atan2(f.x, f.z);
    }

    // Three rays under the body: nose, middle and rump.
    const fx = Math.sin(this.yaw) * HALF_LENGTH;
    const fz = Math.cos(this.yaw) * HALF_LENGTH;
    let hit = false;
    for (const s of [-1, 0, 1]) {
      const ray = new RAPIER.Ray({ x: p.x + fx * s, y: p.y, z: p.z + fz * s }, { x: 0, y: -1, z: 0 });
      if (
        this.world.castRay(ray, RADIUS + 0.08, true, undefined, undefined, undefined, this.body)
      ) {
        hit = true;
        break;
      }
    }
    this.grounded = hit && this.jumpCooldown <= 0;
    this.justLanded = this.grounded && !was;
    if (this.grounded) this.coyote = COYOTE_TIME;
    else {
      this.coyote -= dt;
      this.lastAirVy = v.y;
    }
    if (this.justLanded === false && this.grounded) this.lastAirVy = 0;
  }

  private nearGround(distance: number): boolean {
    const ray = new RAPIER.Ray(this.body.translation(), { x: 0, y: -1, z: 0 });
    return !!this.world.castRay(ray, distance, true, undefined, undefined, undefined, this.body);
  }

  /** Slippery while steering (so walls do not snag), grippy while limp. */
  private setGrip(grippy: boolean) {
    this.collider.setFriction(grippy ? 0.9 : 0);
    this.collider.setFrictionCombineRule(
      grippy ? RAPIER.CoefficientCombineRule.Average : RAPIER.CoefficientCombineRule.Min,
    );
    this.collider.setRestitution(grippy ? 0.35 + 0.5 * this.belly : 0);
    this.body.setAngularDamping(grippy ? 0.8 : 0);
  }

  private readRotation(): THREE.Quaternion {
    const r = this.body.rotation();
    return this.scratchQuat.set(r.x, r.y, r.z, r.w);
  }
}

function rand(range: number) {
  return (Math.random() * 2 - 1) * range;
}

export const RACCOON_RADIUS = RADIUS;
