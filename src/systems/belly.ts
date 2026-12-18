import type { Score } from './score';

const PER_BITE = 0.1;
/** Seconds for a full belly to empty. */
const DIGEST_TIME = 90;
const STUFFED_BONUS = 100;

/** Fills as the raccoon eats and slowly digests. A full belly earns a bonus. */
export class Belly {
  /** 0 = empty, 1 = stuffed. */
  level = 0;
  /** Times the belly has been filled this session. */
  stuffedCount = 0;
  private armed = true;

  constructor(private score: Score) {}

  eat() {
    this.level = Math.min(1, this.level + PER_BITE);
    if (this.level >= 1 && this.armed) {
      this.armed = false;
      this.stuffedCount++;
      this.score.bonus('stuffed', 'Stuffed!', STUFFED_BONUS);
    }
  }

  update(dt: number) {
    this.level = Math.max(0, this.level - dt / DIGEST_TIME);
    if (this.level < 0.6) this.armed = true;
  }
}
