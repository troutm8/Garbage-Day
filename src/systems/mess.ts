import type { Prop, Props } from '../world/props';
import type { Score } from './score';

/** A prop this far from where it started counts as mess. */
const DISPLACED = 0.75;
/** Give freshly spawned props this long to settle before recording their home. */
const SETTLE_TIME = 1.2;
const SCAN_INTERVAL = 0.1;
const TOPPLE_POINTS = 40;

interface State {
  born: number;
  home: { x: number; y: number; z: number } | null;
  displaced: boolean;
  toppled: boolean;
}

/**
 * Watches every prop and scores the mess: things moved from where they
 * belong, and bins knocked onto their sides. Each prop scores once per kind.
 */
export class MessTracker {
  private states = new WeakMap<Prop, State>();
  private time = 0;
  private sinceScan = 0;

  constructor(
    private props: Props,
    private score: Score,
  ) {}

  update(dt: number) {
    this.time += dt;
    this.sinceScan += dt;
    if (this.sinceScan < SCAN_INTERVAL) return;
    this.sinceScan = 0;

    for (const prop of this.props.list) {
      let s = this.states.get(prop);
      if (!s) {
        // Trash that burst out of a bag is already mess; it scored with the bag.
        s = { born: this.time, home: null, displaced: prop.loose, toppled: false };
        this.states.set(prop, s);
      }
      const t = prop.body.translation();

      if (!s.displaced) {
        if (!s.home) {
          if (this.time - s.born >= SETTLE_TIME) s.home = { x: t.x, y: t.y, z: t.z };
        } else if (Math.hypot(t.x - s.home.x, t.y - s.home.y, t.z - s.home.z) > DISPLACED) {
          s.displaced = true;
          if (prop.mess > 0) {
            if (prop.carryable) this.score.mess('scatter', `Scattered ${prop.label}`, prop.mess);
            else this.score.mess('shove', `Shoved ${prop.label}`, prop.mess);
          }
        }
      }

      if (prop.tipHeight > 0 && !s.toppled && s.home) {
        const r = prop.body.rotation();
        if (1 - 2 * (r.x * r.x + r.z * r.z) < 0.5) {
          s.toppled = true;
          this.score.mess('topple', `Toppled ${prop.label}`, TOPPLE_POINTS);
        }
      }
    }
  }
}
