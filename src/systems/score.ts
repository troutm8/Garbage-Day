export type ScoreKind = 'eat' | 'scatter' | 'shove' | 'topple' | 'burst' | 'breakin' | 'trouble' | 'stuffed' | 'goal';

export interface ScoreEvent {
  kind: ScoreKind;
  label: string;
  points: number;
  multiplier: number;
}

/** How long a combo survives without a new mess event. */
export const COMBO_WINDOW = 3.5;
/** Mess events needed for each extra multiplier step. */
const EVENTS_PER_STEP = 4;
const MAX_MULTIPLIER = 5;

/** The mess score. Mess events in quick succession chain into a multiplier. */
export class Score {
  total = 0;
  multiplier = 1;
  /** Seconds until the current combo lapses. */
  comboLeft = 0;
  private chain = 0;
  private listeners: ((e: ScoreEvent) => void)[] = [];

  onEvent(listener: (e: ScoreEvent) => void) {
    this.listeners.push(listener);
  }

  /** Award points for making a mess; these feed and benefit from the combo. */
  mess(kind: ScoreKind, label: string, base: number) {
    this.chain++;
    this.comboLeft = COMBO_WINDOW;
    this.multiplier = Math.min(MAX_MULTIPLIER, 1 + Math.floor(this.chain / EVENTS_PER_STEP));
    this.emit(kind, label, base * this.multiplier, this.multiplier);
  }

  /** Award a flat bonus that ignores the combo. */
  bonus(kind: ScoreKind, label: string, points: number) {
    this.emit(kind, label, points, 1);
  }

  update(dt: number) {
    if (this.comboLeft <= 0) return;
    this.comboLeft -= dt;
    if (this.comboLeft <= 0) {
      this.chain = 0;
      this.multiplier = 1;
    }
  }

  private emit(kind: ScoreKind, label: string, points: number, multiplier: number) {
    this.total += points;
    const event = { kind, label, points, multiplier };
    for (const l of this.listeners) l(event);
  }
}
