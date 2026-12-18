import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { Input } from '../engine/input';
import { burstBag } from '../world/containers';
import type { Prop, Props } from '../world/props';
import type { Raccoon } from './controller';

const GRAB_REACH = 0.6;
const CHOMP_REACH = 0.55;
/** Raccoons stand up to reach things: how far above and below the mouth counts. */
const REACH_UP = 1.0;
const REACH_DOWN = 0.6;
const CHOMP_COOLDOWN = 0.3;
/** Running at least this fast into a bin shoves it over. */
const BARGE_SPEED = 4.5;
/** Where held things attach, in the raccoon's local space. */
const MOUTH_LOCAL = { x: 0, y: 0.03, z: 0.68 };
const PAW_LOCAL = { x: 0, y: 0.05, z: 0.5 };
/** How far in front of the body centre the mouth is. */
const MOUTH_AHEAD = 0.5;

interface Target {
  prop: Prop;
  /** Local-space point on the prop. */
  anchor: THREE.Vector3;
  /** Distance from the mouth to that point. */
  distance: number;
}

export interface InteractionEvents {
  onEat(prop: Prop): void;
  onBurst(prop: Prop): void;
}

/** Paw (grab and drag) and chomp (eat, burst bags). */
export class Interaction {
  /** Context hint for the HUD; empty when nothing is in reach. */
  prompt = '';

  private held: { prop: Prop; joint: RAPIER.ImpulseJoint; anchor: THREE.Vector3; carried: boolean } | null = null;
  private chompCooldown = 0;
  private time = 0;
  private bargedAt = new WeakMap<Prop, number>();
  private arm: THREE.Mesh;
  private mouth = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  private tmpQuat = new THREE.Quaternion();

  constructor(
    private world: RAPIER.World,
    private raccoon: Raccoon,
    private props: Props,
    scene: THREE.Scene,
    private dt: number,
    private events: InteractionEvents,
  ) {
    // A stretchy arm drawn between the raccoon and whatever it is dragging.
    this.arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 1, 6),
      new THREE.MeshStandardMaterial({ color: 0x383230, roughness: 0.8 }),
    );
    this.arm.visible = false;
    scene.add(this.arm);
  }

  /** Run once per physics step, before the world steps. */
  fixedUpdate(input: Input) {
    this.chompCooldown -= this.dt;
    this.time += this.dt;
    if (this.held?.prop.removed) this.held = null;

    this.raccoon.faceTarget = null;
    if (this.raccoon.state !== 'run') {
      this.release();
      this.prompt = '';
      return;
    }

    const p = this.raccoon.position;
    const yaw = this.raccoon.heading;
    this.mouth.set(p.x + Math.sin(yaw) * MOUTH_AHEAD, p.y + 0.05, p.z + Math.cos(yaw) * MOUTH_AHEAD);

    this.barge();

    const grabKey = input.isDown('KeyE', 'Mouse0');
    if (this.held && !grabKey) this.release();

    if (this.held && !this.held.carried) {
      // Keep facing whatever is being dragged, so pulling means walking backwards.
      const t = this.held.prop.body.translation();
      const r = this.held.prop.body.rotation();
      const w = this.tmp.copy(this.held.anchor).applyQuaternion(this.tmpQuat.set(r.x, r.y, r.z, r.w));
      this.raccoon.faceTarget = { x: t.x + w.x, z: t.z + w.z };
    }

    const grabTarget = this.held ? null : this.findTarget(false);
    if (grabTarget && input.wasPressed('KeyE', 'Mouse0')) {
      const use = grabTarget.prop.use;
      if (use) {
        grabTarget.prop.use = null;
        use.run();
      } else {
        this.grab(grabTarget);
      }
    }

    const chompTarget = this.findTarget(true);
    if (input.wasPressed('KeyF', 'Mouse2') && this.chompCooldown <= 0) {
      this.chompCooldown = CHOMP_COOLDOWN;
      this.raccoon.model.chomp();
      if (chompTarget) this.chomp(chompTarget.prop);
    }

    const hints: string[] = [];
    if (this.held) hints.push(`Holding ${this.held.prop.label} — release E to drop`);
    else if (grabTarget) hints.push(`E — ${grabTarget.prop.use?.prompt ?? `grab ${grabTarget.prop.label}`}`);
    if (chompTarget) {
      const { prop } = chompTarget;
      hints.push(`F — ${prop.chomp?.prompt ?? `${prop.contents ? 'tear open' : 'eat'} ${prop.label}`}`);
    }
    this.prompt = hints.join('   ·   ');
  }

  /** Run once per rendered frame, after meshes are synced. */
  frameUpdate() {
    const held = this.held;
    if (!held || held.carried || held.prop.removed) {
      this.arm.visible = false;
      return;
    }
    const from = this.raccoon.model.root.localToWorld(this.tmp.set(PAW_LOCAL.x, PAW_LOCAL.y, PAW_LOCAL.z));
    const to = held.prop.object.localToWorld(this.mouth.copy(held.anchor));
    const length = from.distanceTo(to);
    this.arm.visible = true;
    this.arm.position.copy(from).add(to).multiplyScalar(0.5);
    this.arm.scale.set(1, length, 1);
    this.arm.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, to.sub(from).normalize());
  }

  private findTarget(forChomp: boolean): Target | null {
    const yaw = this.raccoon.heading;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const reach = forChomp ? CHOMP_REACH : GRAB_REACH;
    let best: Target | null = null;

    for (const prop of this.props.list) {
      if (forChomp) {
        if (!(prop.edible || prop.contents || prop.chomp)) continue;
      } else if (prop.body.isFixed() && !prop.use && !prop.onGrab) {
        continue;
      }
      const t = prop.body.translation();
      const r = prop.body.rotation();
      this.tmpQuat.set(r.x, r.y, r.z, r.w);
      const useHandles = !forChomp && prop.handles.length > 0;
      const count = useHandles ? prop.handles.length : 1;

      for (let i = 0; i < count; i++) {
        const local = useHandles ? prop.handles[i] : ZERO;
        const w = this.tmp.copy(local).applyQuaternion(this.tmpQuat);
        const dx = t.x + w.x - this.mouth.x;
        const dy = t.y + w.y - this.mouth.y;
        const dz = t.z + w.z - this.mouth.z;
        // Measure from the nearest point along the body, nose to middle, so
        // trash the raccoon is standing on still counts. Nothing behind it does.
        const along = dx * fx + dz * fz;
        if (along < -MOUTH_AHEAD - 0.15) continue;
        const back = THREE.MathUtils.clamp(-along, 0, MOUTH_AHEAD);
        const nx = dx + fx * back;
        const nz = dz + fz * back;
        // Handles are points; whole props get their size as extra reach.
        const horizontal = Math.max(0, Math.hypot(nx, nz) - (useHandles ? 0 : prop.radius));
        if (horizontal > reach || dy > REACH_UP || dy < -REACH_DOWN) continue;
        const distance = horizontal + Math.abs(dy) * 0.3;
        if (best && distance >= best.distance) continue;
        // Loose trash cannot be reached through a bin wall: tip the bin first.
        if (!useHandles && this.blocked(prop, dx, dy, dz)) continue;
        best = { prop, anchor: local, distance };
      }
    }
    return best;
  }

  /** True when something other than the prop itself lies between the mouth and it. */
  private blocked(prop: Prop, dx: number, dy: number, dz: number): boolean {
    if (this.held?.prop === prop) return false;
    // Cast from the middle of the body, not the nose: a nose pressed against
    // a bin can poke through its thin wall and "see" what is inside.
    const p = this.raccoon.position;
    const ox = p.x;
    const oy = p.y + 0.05;
    const oz = p.z;
    const tx = this.mouth.x + dx - ox;
    const ty = this.mouth.y + dy - oy;
    const tz = this.mouth.z + dz - oz;
    const length = Math.hypot(tx, ty, tz);
    if (length < 0.05) return false;
    const ray = new RAPIER.Ray({ x: ox, y: oy, z: oz }, { x: tx / length, y: ty / length, z: tz / length });
    const hit = this.world.castRay(ray, length, true, undefined, undefined, undefined, this.raccoon.body);
    const hitBody = hit?.collider.parent();
    if (!hitBody || hitBody.handle === prop.body.handle) return false;
    // Walls, shelves and tables block reach too: climb up or get inside.
    return hitBody.isFixed() || this.isContainer(hitBody);
  }

  private isContainer(body: RAPIER.RigidBody): boolean {
    return this.props.list.some((p) => p.body.handle === body.handle && !p.carryable && !p.contents);
  }

  /** Sprinting into a standing bin gives it a shove near the top, so it topples instead of sliding. */
  private barge() {
    const v = this.raccoon.body.linvel();
    const speed = Math.hypot(v.x, v.z);
    if (speed < BARGE_SPEED) return;
    const p = this.raccoon.position;
    for (const prop of this.props.list) {
      if (prop.tipHeight === 0 || this.time - (this.bargedAt.get(prop) ?? -9) < 0.8) continue;
      const t = prop.body.translation();
      const dx = t.x - p.x;
      const dz = t.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist > prop.radius + 0.85 || Math.abs(t.y - p.y) > 0.6) continue;
      if ((dx * v.x + dz * v.z) / (dist * speed) < 0.6) continue;
      const r = prop.body.rotation();
      if (1 - 2 * (r.x * r.x + r.z * r.z) < 0.8) continue; // already on its side
      const j = (prop.body.mass() * 3.6) / speed;
      prop.body.applyImpulseAtPoint(
        { x: v.x * j, y: 0, z: v.z * j },
        { x: t.x, y: t.y + prop.tipHeight, z: t.z },
        true,
      );
      this.bargedAt.set(prop, this.time);
    }
  }

  private grab(target: Target) {
    const { prop } = target;
    if (prop.onGrab) {
      const first = prop.onGrab;
      prop.onGrab = null;
      first();
    }
    const body = this.raccoon.body;
    let joint: RAPIER.ImpulseJoint;

    if (prop.carryable) {
      // Small things go in the mouth.
      const r = body.rotation();
      const m = this.tmp.set(MOUTH_LOCAL.x, MOUTH_LOCAL.y, MOUTH_LOCAL.z).applyQuaternion(this.tmpQuat.set(r.x, r.y, r.z, r.w));
      const p = body.translation();
      prop.body.setTranslation({ x: p.x + m.x, y: p.y + m.y, z: p.z + m.z }, true);
      prop.body.setLinvel(body.linvel(), true);
      joint = this.world.createImpulseJoint(
        RAPIER.JointData.spherical(MOUTH_LOCAL, { x: 0, y: 0, z: 0 }),
        body,
        prop.body,
        true,
      );
      joint.setContactsEnabled(false);
    } else {
      // Big things get dragged on a short rope from the paws.
      const length = THREE.MathUtils.clamp(this.handleDistance(target), 0.35, 1.1);
      joint = this.world.createImpulseJoint(
        RAPIER.JointData.rope(length, PAW_LOCAL, target.anchor),
        body,
        prop.body,
        true,
      );
    }
    this.held = { prop, joint, anchor: target.anchor.clone(), carried: prop.carryable };
  }

  private handleDistance(target: Target): number {
    const t = target.prop.body.translation();
    const r = target.prop.body.rotation();
    const w = this.tmp.copy(target.anchor).applyQuaternion(this.tmpQuat.set(r.x, r.y, r.z, r.w));
    return Math.hypot(t.x + w.x - this.mouth.x, t.y + w.y - this.mouth.y, t.z + w.z - this.mouth.z);
  }

  private release() {
    if (!this.held) return;
    if (!this.held.prop.removed) this.world.removeImpulseJoint(this.held.joint, true);
    this.held = null;
  }

  private chomp(prop: Prop) {
    if (this.held?.prop === prop) this.release();
    if (prop.chomp) {
      const bite = prop.chomp;
      prop.chomp = null;
      bite.run();
    } else if (prop.contents) {
      burstBag(this.props, prop);
      this.events.onBurst(prop);
    } else if (prop.edible) {
      this.props.remove(prop);
      this.events.onEat(prop);
    }
  }
}

const ZERO = new THREE.Vector3();
