import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { BodySync } from '../engine/physics';
import { model } from '../engine/assets';
import { mat } from './build';
import type { Prop, Props } from './props';
import { STREET, atKerb, isCollectable } from './street';

const SPEED = 7;
const STOPS = [-33, -11, 11, 33];
const START_X = -75;
const END_X = 80;
const STOP_TIME = 3.2;
/** How far along the street the crew reaches from each stop. */
const REACH = 11.5;
const LIFT_TIME = 0.85;
const HALF_WIDTH = 1.2;
/** The truck's nose and tail, measured from its middle. */
const NOSE = 2.6;
const TAIL = -3.3;
/** Depth of the step on the back. */
const TAIL_STEP = 0.7;
const LEDGE_TOP = 0.9;

export interface TruckEvents {
  /** The raccoon was in the way. `side` is which way to throw it clear. */
  onHit(speed: number, side: number): void;
  onRide(): void;
}

interface Lift {
  prop: Prop;
  delay: number;
  t: number;
  from: THREE.Vector3;
}

/**
 * The garbage truck. At dawn it drives the street, stopping to empty whatever
 * is still standing at the kerb. It does not brake for raccoons.
 */
export class Truck {
  readonly object = new THREE.Group();
  readonly body: RAPIER.RigidBody;
  state: 'parked' | 'driving' | 'loading' | 'gone' = 'parked';
  /** Bins, bags and crates taken away. */
  collected = 0;
  speed = 0;
  private x = START_X;
  private stop = 0;
  private timer = 0;
  private hitCooldown = 0;
  private lifts: Lift[] = [];
  private sync: BodySync;
  private beacon: THREE.MeshStandardMaterial;
  private time = 0;

  constructor(
    private props: Props,
    private events: TruckEvents,
  ) {
    const { scene, world } = props;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(this.x, 0, STREET.laneZ),
    );
    const box = (x0: number, x1: number, y0: number, y1: number) =>
      world.createCollider(
        RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, HALF_WIDTH)
          .setTranslation((x0 + x1) / 2, (y0 + y1) / 2, 0)
          .setFriction(0.9),
        this.body,
      );
    box(1.1, NOSE, 0.25, 2.05); // cab
    box(TAIL + TAIL_STEP, 1.1, 0.25, 2.6); // body
    box(TAIL, TAIL + TAIL_STEP, 0.25, LEDGE_TOP); // step
    this.body.setEnabled(false);

    // --- Looks ---
    const truck = model('cars/garbage-truck', { fit: [6, 2.7, 2.4], grounded: true, rotation: [0, Math.PI / 2, 0] });
    this.object.add(truck);
    // A step on the back for the crew, and for anything else that wants a lift.
    const step = new THREE.Mesh(new THREE.BoxGeometry(TAIL_STEP, LEDGE_TOP - 0.25, 2.2), mat(0x15171a, 0.8));
    step.position.set(TAIL + TAIL_STEP / 2, (LEDGE_TOP + 0.25) / 2, 0);
    step.castShadow = true;
    this.object.add(step);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xfff0c0, emissiveIntensity: 3 });
    for (const wz of [-0.75, 0.75]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.3), lampMat);
      lamp.position.set(NOSE + 0.01, 0.72, wz);
      this.object.add(lamp);
    }
    this.beacon = new THREE.MeshStandardMaterial({ color: 0xffa726, emissive: 0xff8a00, emissiveIntensity: 2 });
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.16, 10), this.beacon);
    beacon.position.set(1.8, 2.14, 0);
    this.object.add(beacon);
    const headlight = new THREE.PointLight(0xfff0c8, 22, 20, 1.6);
    headlight.position.set(5.6, 1.2, 0);
    this.object.add(headlight);

    this.object.visible = false;
    scene.add(this.object);
    this.sync = new BodySync(this.body, this.object);
  }

  get position() {
    return this.body.translation();
  }

  get isOut() {
    return this.state === 'driving' || this.state === 'loading';
  }

  /** Turn into the street. */
  start() {
    if (this.state !== 'parked') return;
    this.state = 'driving';
    this.body.setEnabled(true);
    this.object.visible = true;
  }

  /** Once per physics step, before the world steps. */
  fixedUpdate(dt: number, raccoon: { x: number; y: number; z: number }, grounded: boolean) {
    if (!this.isOut) return;
    this.time += dt;
    this.hitCooldown -= dt;

    if (this.state === 'driving') {
      const target = this.stop < STOPS.length ? STOPS[this.stop] : END_X;
      const left = target - this.x;
      // Brake into each stop; never quite stall.
      const want = this.stop < STOPS.length ? Math.min(SPEED, Math.max(1, left * 1.6)) : SPEED;
      this.speed += THREE.MathUtils.clamp(want - this.speed, -12 * dt, 5 * dt);
      this.x = Math.min(target, this.x + this.speed * dt);
      if (this.x >= target) {
        if (this.stop < STOPS.length) {
          this.state = 'loading';
          this.timer = STOP_TIME;
          this.speed = 0;
          this.load();
        } else {
          this.state = 'gone';
          this.body.setEnabled(false);
          this.object.visible = false;
          return;
        }
      }
    } else {
      this.timer -= dt;
      if (this.timer <= 0 && this.lifts.length === 0) {
        this.stop++;
        this.state = 'driving';
      }
    }
    this.body.setNextKinematicTranslation({ x: this.x, y: 0, z: STREET.laneZ });
    this.updateLifts(dt);

    // --- The raccoon ---
    const dx = raccoon.x - this.x;
    const dz = raccoon.z - STREET.laneZ;
    const within = dx > TAIL - 0.2 && dx < NOSE + 0.2 && Math.abs(dz) < HALF_WIDTH + 0.1;
    if (within && grounded && raccoon.y > LEDGE_TOP + 0.15) this.events.onRide();
    if (
      this.speed > 2.5 &&
      this.hitCooldown <= 0 &&
      raccoon.y < LEDGE_TOP &&
      dx > TAIL - 0.4 &&
      dx < NOSE + 0.6 &&
      Math.abs(dz) < HALF_WIDTH + 0.45
    ) {
      this.hitCooldown = 3;
      this.events.onHit(this.speed, dz < 0 ? -1 : 1);
    }
  }

  /** After the world steps. */
  capture() {
    if (this.isOut) this.sync.capture();
  }

  frameUpdate(alpha: number) {
    if (!this.isOut) return;
    this.sync.apply(alpha);
    this.beacon.emissiveIntensity = Math.sin(this.time * 9) > 0 ? 3 : 0.2;
  }

  /** Take everything still standing at the kerb near this stop. */
  private load() {
    const taken: Prop[] = [];
    for (const prop of this.props.list) {
      if (!isCollectable(prop)) continue;
      const t = prop.body.translation();
      if (Math.abs(t.x - this.x) > REACH || !atKerb(t.z)) continue;
      // Bins on their side are somebody else's problem.
      const r = prop.body.rotation();
      if (prop.contents === null && 1 - 2 * (r.x * r.x + r.z * r.z) < 0.7) continue;
      taken.push(prop);
    }
    taken.sort((a, b) => Math.abs(a.body.translation().x - this.x) - Math.abs(b.body.translation().x - this.x));
    taken.forEach((prop, i) => {
      const t = prop.body.translation();
      // Whatever is inside goes with it, and so does a loose lid.
      for (const other of [...this.props.list]) {
        if (other === prop || isCollectable(other)) continue;
        const o = other.body.translation();
        if (Math.hypot(o.x - t.x, o.z - t.z) > prop.radius + 0.12 || o.y > t.y + 1) continue;
        if (other.carryable || other.label === 'bin lid') this.props.remove(other);
      }
      // Being carried off is not the raccoon's mess.
      prop.mess = 0;
      prop.tipHeight = 0;
      prop.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
      this.lifts.push({ prop, delay: i * 0.3, t: 0, from: new THREE.Vector3(t.x, t.y, t.z) });
    });
  }

  /** Swing each bin up and into the back of the truck. */
  private updateLifts(dt: number) {
    for (const lift of [...this.lifts]) {
      if (lift.prop.removed) {
        this.lifts.splice(this.lifts.indexOf(lift), 1);
        continue;
      }
      lift.delay -= dt;
      if (lift.delay > 0) continue;
      lift.t += dt / LIFT_TIME;
      const k = Math.min(1, lift.t);
      const e = k * k * (3 - 2 * k);
      lift.prop.body.setNextKinematicTranslation({
        x: THREE.MathUtils.lerp(lift.from.x, this.x - 1.6, e),
        y: THREE.MathUtils.lerp(lift.from.y, 2.5, e) + Math.sin(k * Math.PI) * 1.6,
        z: THREE.MathUtils.lerp(lift.from.z, STREET.laneZ, e),
      });
      if (k >= 1) {
        this.props.remove(lift.prop);
        this.lifts.splice(this.lifts.indexOf(lift), 1);
        this.collected++;
      }
    }
  }
}
