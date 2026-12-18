import type { ScoreKind } from './score';

/** How much racket each kind of score event makes, on a 0..1 meter. */
const NOISE_BY_KIND: Partial<Record<ScoreKind, number>> = {
  topple: 0.3,
  burst: 0.12,
  breakin: 0.1,
  shove: 0.06,
  scatter: 0.025,
  eat: 0.01,
};

/** Fraction of the meter that drains each second. */
const DECAY = 0.035;

/** How much attention the raccoon has drawn. Crashes raise it; quiet lowers it. */
export class Noise {
  /** 0 = silent night, 1 = the whole street is awake. */
  level = 0;

  add(amount: number) {
    this.level = Math.min(1, this.level + amount);
  }

  heard(kind: ScoreKind) {
    this.add(NOISE_BY_KIND[kind] ?? 0);
  }

  update(dt: number) {
    this.level = Math.max(0, this.level - DECAY * dt);
  }
}
