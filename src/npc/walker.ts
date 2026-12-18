import RAPIER from '@dimforge/rapier3d-compat';

/**
 * Shared legs for the yard's other residents: an upright capsule that is
 * steered by setting its velocity, so it shoves props and slides along walls.
 */
export class Walker {
  readonly body: RAPIER.RigidBody;
  /** Facing, as a yaw angle (0 = +Z). */
  yaw = 0;

  constructor(
    world: RAPIER.World,
    readonly radius: number,
    readonly halfHeight: number,
    mass: number,
  ) {
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().enabledRotations(false, false, false).setCcdEnabled(true),
    );
    world.createCollider(
      RAPIER.ColliderDesc.capsule(halfHeight, radius)
        .setMass(mass)
        .setFriction(0)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),
      this.body,
    );
  }

  /** Height of the capsule's centre above the ground it stands on. */
  get centreHeight() {
    return this.radius + this.halfHeight;
  }

  get position() {
    return this.body.translation();
  }

  place(x: number, z: number, yaw = 0) {
    this.body.setTranslation({ x, y: this.centreHeight + 0.02, z }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.yaw = yaw;
  }

  setActive(active: boolean) {
    this.body.setEnabled(active);
  }

  /** Head for a point at the given speed. Returns the horizontal distance left. */
  steer(tx: number, tz: number, speed: number, dt: number): number {
    const p = this.body.translation();
    const dx = tx - p.x;
    const dz = tz - p.z;
    const dist = Math.hypot(dx, dz);
    const v = this.body.linvel();
    const k = Math.min(1, 10 * dt);
    const wantX = dist > 0.05 ? (dx / dist) * speed : 0;
    const wantZ = dist > 0.05 ? (dz / dist) * speed : 0;
    this.body.setLinvel({ x: v.x + (wantX - v.x) * k, y: v.y, z: v.z + (wantZ - v.z) * k }, true);
    if (dist > 0.05) this.face(Math.atan2(dx, dz), dt);
    return dist;
  }

  /** Stand still (but keep falling, being shoved, and so on). */
  halt(dt: number) {
    const v = this.body.linvel();
    const k = Math.min(1, 10 * dt);
    this.body.setLinvel({ x: v.x * (1 - k), y: v.y, z: v.z * (1 - k) }, true);
  }

  face(yaw: number, dt: number) {
    const diff = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.yaw += diff * Math.min(1, 10 * dt);
  }

  get speed() {
    const v = this.body.linvel();
    return Math.hypot(v.x, v.z);
  }
}
