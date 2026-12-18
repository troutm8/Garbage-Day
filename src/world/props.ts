import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { BodySync } from '../engine/physics';

/** A dynamic object in the world that the raccoon can interact with. */
export interface Prop {
  /** Shown in the on-screen prompt, e.g. "bin lid". */
  label: string;
  body: RAPIER.RigidBody;
  object: THREE.Object3D;
  sync: BodySync;
  /** Rough size, used for reach checks. */
  radius: number;
  /** Local-space points the raccoon grabs; empty means grab the centre. */
  handles: THREE.Vector3[];
  /** Small enough to carry in the mouth rather than drag. */
  carryable: boolean;
  edible: boolean;
  /** Trash kinds that spill out when chomped (trash bags). */
  contents: string[] | null;
  /** Height above the centre where a running raccoon shoves it; 0 = cannot be barged over. */
  tipHeight: number;
  /** Mess points for moving it from where it belongs. */
  mess: number;
  /** Spilled out of a torn bag, so it is already mess and does not score again. */
  loose: boolean;
  removed: boolean;
}

export interface PropOptions {
  label: string;
  radius: number;
  handles?: THREE.Vector3[];
  carryable?: boolean;
  edible?: boolean;
  contents?: string[] | null;
  tipHeight?: number;
  mess?: number;
  loose?: boolean;
}

/** Owns every dynamic prop: creation, removal and mesh syncing. */
export class Props {
  readonly list: Prop[] = [];

  constructor(
    readonly scene: THREE.Scene,
    readonly world: RAPIER.World,
  ) {}

  add(
    object: THREE.Object3D,
    bodyDesc: RAPIER.RigidBodyDesc,
    colliders: RAPIER.ColliderDesc[],
    options: PropOptions,
  ): Prop {
    object.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.scene.add(object);
    const body = this.world.createRigidBody(bodyDesc);
    for (const c of colliders) this.world.createCollider(c, body);
    const prop: Prop = {
      label: options.label,
      body,
      object,
      sync: new BodySync(body, object),
      radius: options.radius,
      handles: options.handles ?? [],
      carryable: options.carryable ?? false,
      edible: options.edible ?? false,
      contents: options.contents ?? null,
      tipHeight: options.tipHeight ?? 0,
      mess: options.mess ?? 5,
      loose: options.loose ?? false,
      removed: false,
    };
    prop.sync.apply(1);
    this.list.push(prop);
    return prop;
  }

  remove(prop: Prop) {
    if (prop.removed) return;
    prop.removed = true;
    this.world.removeRigidBody(prop.body);
    this.scene.remove(prop.object);
    this.list.splice(this.list.indexOf(prop), 1);
  }

  /** After each physics step. */
  capture() {
    for (const p of this.list) if (!p.body.isSleeping()) p.sync.capture();
  }

  /** Before each render. */
  apply(alpha: number) {
    for (const p of this.list) p.sync.apply(alpha);
  }
}
