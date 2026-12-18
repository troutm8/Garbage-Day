/** Real seconds a Night Shift lasts. */
export const NIGHT_LENGTH = 480;
/** The truck turns into the street this long before sunrise. */
export const TRUCK_LEAD = 50;
const START_HOUR = 22;
const END_HOUR = 30; // 6 AM the next morning
/** The sky starts to lighten this long before sunrise. */
const DAWN_LENGTH = 120;

/** Format hours since midnight (may run past 24) as "2:37 AM". */
export function clockLabel(hour: number) {
  const h24 = Math.floor(hour) % 24;
  const minutes = Math.floor((hour % 1) * 60);
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(minutes).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}

/** The night-time clock for a Night Shift: 10 PM to sunrise at 6 AM. */
export class NightClock {
  /** Real seconds played so far. */
  elapsed = 0;
  running = false;

  update(dt: number) {
    if (this.running) this.elapsed = Math.min(NIGHT_LENGTH, this.elapsed + dt);
  }

  get secondsLeft() {
    return NIGHT_LENGTH - this.elapsed;
  }

  get finished() {
    return this.elapsed >= NIGHT_LENGTH;
  }

  /** Hours since midnight on the evening the night began. */
  hourAt(elapsed: number) {
    return START_HOUR + (elapsed / NIGHT_LENGTH) * (END_HOUR - START_HOUR);
  }

  get label() {
    return clockLabel(this.hourAt(this.elapsed));
  }

  get truckLabel() {
    return clockLabel(this.hourAt(NIGHT_LENGTH - TRUCK_LEAD));
  }

  /** 0 through the night, easing up to 1 at sunrise. */
  get dawn() {
    const t = Math.min(1, Math.max(0, 1 - this.secondsLeft / DAWN_LENGTH));
    return t * t * (3 - 2 * t);
  }
}
