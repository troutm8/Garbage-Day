import * as THREE from 'three';
import type { Raccoon } from '../raccoon/controller';
import type { Noise } from '../systems/noise';
import { type Zone, mat, wall } from '../world/build';
import type { Prop, Props } from '../world/props';
import { YARD_HALF } from '../world/yard';
import { Dog } from './dog';
import { Homeowner } from './homeowner';

/** Noise level that wakes the dog, and the level it goes back to bed at. */
const DOG_WAKES = 0.5;
const DOG_SETTLES = 0.2;
/** Noise level that brings the homeowner out, and the level they give up at. */
const HOMEOWNER_COMES = 1;
const HOMEOWNER_LEAVES = 0.35;
const MIN_TIME_OUT = 12;
/** Standing in a lit sensor light raises the noise meter this much a second. */
const LIGHT_ALERT = 0.06;
const BARGE_SPEED = 5;
const KNOCK_GRACE = 2.5;

const KENNEL = { x: -10.5, z: -7.6 };
/** Where the homeowner steps out: by the back door, or into the kitchen. */
const DOOR_OUTSIDE = { x: -3, z: -7.3, yaw: 0 };
/** Where they wait when the raccoon has left the property. */
const GATE_WATCH = { x: 11.8, z: -11.6 };
const DOOR_INSIDE = { x: -0.8, z: -11.5, yaw: -Math.PI / 2 };

export interface TroubleEvents {
  /** A banner for the player. */
  warn(title: string, subtitle: string): void;
  /** Something that scores, e.g. being swept. */
  score(label: string, points: number): void;
  goal(id: string): void;
}

interface SensorLight {
  light: THREE.PointLight;
  bulb: THREE.MeshStandardMaterial;
  x: number;
  z: number;
  radius: number;
  /** Seconds it stays on after the raccoon leaves. */
  hold: number;
}

/**
 * Everything that happens because the raccoon was loud: motion-sensor lights,
 * the dog, and the homeowner with the broom.
 */
export class Trouble {
  readonly dog: Dog;
  readonly homeowner: Homeowner;
  /** A short description of the current threat, for the HUD. */
  status = 'Quiet';
  private lights: SensorLight[] = [];
  private timeOut = 0;
  private apart = 0;
  /** Seconds before the raccoon can be knocked about again, so it is never juggled. */
  private grace = 0;
  private homeownerInside = false;

  constructor(
    private props: Props,
    private raccoon: Raccoon,
    private noise: Noise,
    private kitchen: Zone,
    private events: TroubleEvents,
  ) {
    const { scene, world } = props;
    this.dog = new Dog(world, scene, { x: KENNEL.x, z: KENNEL.z + 1.3 });
    this.homeowner = new Homeowner(world, scene);
    this.buildKennel();
    this.addLight(-3, 2.9, -8.3, 5); // over the back door
    this.addLight(3.3, 3.2, -8.3, 5.5); // on the corner, over the bins
  }

  /** Run once per physics step, before the world steps. */
  fixedUpdate(dt: number) {
    const rp = this.raccoon.position;
    const inside = this.inKitchen(rp.x, rp.y, rp.z);
    // Nobody follows a raccoon into the street; they wait at the gate instead.
    const away = rp.z < -YARD_HALF - 0.3;
    const target = away ? { x: GATE_WATCH.x, y: rp.y, z: GATE_WATCH.z } : rp;

    // --- Sensor lights --------------------------------------------------------
    let lit = false;
    for (const l of this.lights) {
      const near = !inside && Math.hypot(rp.x - l.x, rp.z - l.z) < l.radius;
      if (near) {
        l.hold = 4;
        lit = true;
      } else {
        l.hold -= dt;
      }
      const on = l.hold > 0;
      l.light.intensity = on ? 45 : 0;
      l.bulb.emissiveIntensity = on ? 2.5 : 0.15;
    }
    if (lit) this.noise.add(LIGHT_ALERT * dt);

    this.grace -= dt;

    // --- Dog ---------------------------------------------------------------------
    const level = this.noise.level;
    if (level >= DOG_WAKES && this.dog.state === 'sleep') {
      this.dog.wake();
      this.events.warn('Woof!', 'The dog is awake. It can be distracted with food.');
    } else if (level < DOG_SETTLES) {
      this.dog.settle();
    }
    this.dog.fixedUpdate(dt, {
      target,
      findFood: (x, z, range) => this.findFood(x, z, range),
      eatFood: (prop) => {
        this.props.remove(prop);
        this.events.goal('dog-treat');
      },
      onNip: (dx, dz) => {
        if (this.grace > 0 || away) return;
        this.grace = KNOCK_GRACE;
        this.raccoon.knock({ x: dx * 3.5, y: 4.5, z: dz * 3.5 });
        this.events.score('Nipped by the dog', 15);
      },
    });

    // --- Homeowner -----------------------------------------------------------------
    const h = this.homeowner;
    if (!h.isOut) {
      if (level >= HOMEOWNER_COMES) {
        this.emerge(inside);
        this.timeOut = 0;
        this.events.warn('HEY!', 'The homeowner is coming, and they have a broom.');
      }
    } else {
      this.timeOut += dt;
      if (level < HOMEOWNER_LEAVES && this.timeOut > MIN_TIME_OUT) h.leave();

      // If the raccoon slips through the pet door, go round the other way.
      this.apart = inside !== this.homeownerInside && h.state !== 'down' ? this.apart + dt : 0;
      if (this.apart > 2.5 && h.state !== 'leaving') {
        this.emerge(inside);
      }

      // A raccoon at full tilt takes their legs out.
      const v = this.raccoon.body.linvel();
      const speed = Math.hypot(v.x, v.z);
      const hp = h.position;
      const dx = hp.x - rp.x;
      const dz = hp.z - rp.z;
      const dist = Math.hypot(dx, dz);
      if (h.isStanding && speed > BARGE_SPEED && dist < 0.95 && rp.y - hp.y < 0.4 && dx * v.x + dz * v.z > 0) {
        h.bowlOver(v.x, v.z);
        this.events.score('Bowled over the homeowner', 60);
        this.events.goal('strike');
      }
    }
    h.fixedUpdate(dt, {
      target,
      onSweep: (dx, dz) => {
        if (this.grace > 0 || away) return;
        this.grace = KNOCK_GRACE;
        this.raccoon.knock({ x: dx * 7, y: 9, z: dz * 7 });
        this.events.score('Swept by the broom', 20);
        this.events.goal('swept');
      },
    });

    this.status = h.isOut ? 'Homeowner!' : this.dog.state !== 'sleep' ? 'Dog awake' : lit ? 'In the light' : 'Quiet';
  }

  frameUpdate(dt: number) {
    this.dog.frameUpdate(dt);
    this.homeowner.frameUpdate(dt);
  }

  private emerge(inside: boolean) {
    const door = inside ? DOOR_INSIDE : DOOR_OUTSIDE;
    this.homeownerInside = inside;
    this.apart = 0;
    this.homeowner.emerge(door.x, door.z, door.yaw);
  }

  private inKitchen(x: number, y: number, z: number) {
    const k = this.kitchen;
    return x > k.min[0] && x < k.max[0] && y < k.max[1] && z > k.min[2] && z < k.max[2] + 0.2;
  }

  /** The nearest loose, edible thing on open ground that nobody is carrying. */
  private findFood(x: number, z: number, range: number): Prop | null {
    let best: Prop | null = null;
    let bestDist = range;
    for (const prop of this.props.list) {
      if (!prop.edible) continue;
      const t = prop.body.translation();
      if (t.y > 0.3) continue; // on a table, in a mouth, in mid-air
      const d = Math.hypot(t.x - x, t.z - z);
      if (d >= bestDist || this.outOfReach(t.x, t.y, t.z)) continue;
      best = prop;
      bestDist = d;
    }
    return best;
  }

  /** Inside the house, or still sitting in a bin. */
  private outOfReach(x: number, y: number, z: number) {
    if (this.inKitchen(x, y, z)) return true;
    for (const prop of this.props.list) {
      if (prop.tipHeight === 0) continue;
      const t = prop.body.translation();
      if (Math.hypot(t.x - x, t.z - z) < prop.radius + 0.1) return true;
    }
    return false;
  }

  private addLight(x: number, y: number, z: number, radius: number) {
    const { scene } = this.props;
    const light = new THREE.PointLight(0xfff0d0, 0, 15);
    light.position.set(x, y, z + 0.5);
    scene.add(light);
    const bulb = new THREE.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffe2a0, emissiveIntensity: 0.15 });
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.14), bulb);
    lamp.position.set(x, y, z - 0.1);
    scene.add(lamp);
    this.lights.push({ light, bulb, x, z: z + 1.5, radius, hold: 0 });
  }

  private buildKennel() {
    const { x, z } = KENNEL;
    const wood = mat(0x9a5a3a);
    wall(this.props, [x - 0.55, 0, z - 0.6], [x + 0.55, 0.75, z + 0.6], wood);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.85, 0.5, 4), mat(0x5a2f22));
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1, 1, 1.1);
    roof.position.set(x, 1.0, z);
    roof.castShadow = true;
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.28, 16, 0, Math.PI), mat(0x120c0a));
    hole.position.set(x, 0.3, z + 0.605);
    const base = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.3), mat(0x120c0a));
    base.position.set(x, 0.15, z + 0.605);
    this.props.scene.add(roof, hole, base);
  }
}
