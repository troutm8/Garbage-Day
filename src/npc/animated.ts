import * as THREE from 'three';
import { type ModelName, clips, model } from '../engine/assets';

/** A model with named animation clips, cross-fading between them. */
export class Animated {
  readonly root: THREE.Group;
  private mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private current = '';

  constructor(name: ModelName, height: number) {
    this.root = model(name, { height, grounded: true });
    this.mixer = new THREE.AnimationMixer(this.root);
    for (const clip of clips(name)) this.actions.set(clip.name, this.mixer.clipAction(clip));
  }

  /** A named part of the model, e.g. an arm to put something in. */
  part(name: string) {
    return this.root.getObjectByName(name) ?? null;
  }

  /** How long a clip lasts, in seconds. */
  duration(name: string) {
    return this.actions.get(name)?.getClip().duration ?? 0;
  }

  /** Switch to a clip. `once` plays it through and holds the last frame. */
  play(name: string, speed = 1, once = false) {
    const next = this.actions.get(name);
    if (!next) return;
    next.timeScale = speed;
    if (name === this.current) return;
    const previous = this.actions.get(this.current);
    this.current = name;
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.play();
    if (previous) previous.crossFadeTo(next, 0.15, false);
  }

  update(dt: number) {
    this.mixer.update(dt);
  }
}
