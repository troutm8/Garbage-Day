import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

export const FIXED_STEP = 1 / 60;
export const GRAVITY = -20;

export async function createWorld(): Promise<RAPIER.World> {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
  world.timestep = FIXED_STEP;
  return world;
}

/**
 * Copies a rigid body's transform onto a Three.js object, interpolating
 * between the last two physics steps so motion stays smooth at any frame rate.
 */
export class BodySync {
  private prevPos = new THREE.Vector3();
  private currPos = new THREE.Vector3();
  private prevRot = new THREE.Quaternion();
  private currRot = new THREE.Quaternion();

  constructor(
    readonly body: RAPIER.RigidBody,
    readonly object: THREE.Object3D,
  ) {
    this.read();
    this.prevPos.copy(this.currPos);
    this.prevRot.copy(this.currRot);
  }

  private read() {
    const t = this.body.translation();
    const r = this.body.rotation();
    this.currPos.set(t.x, t.y, t.z);
    this.currRot.set(r.x, r.y, r.z, r.w);
  }

  /** Call once after every physics step. */
  capture() {
    this.prevPos.copy(this.currPos);
    this.prevRot.copy(this.currRot);
    this.read();
  }

  /** Call once per rendered frame; alpha is progress towards the next step. */
  apply(alpha: number) {
    this.object.position.lerpVectors(this.prevPos, this.currPos, alpha);
    this.object.quaternion.slerpQuaternions(this.prevRot, this.currRot, alpha);
  }
}
