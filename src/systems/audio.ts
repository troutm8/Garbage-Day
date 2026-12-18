/**
 * Every sound in the game, synthesised with Web Audio so there are no files to
 * download: effects, the truck's engine and reversing beeper, crickets, and a
 * sneaking-about bass line.
 */

type Wave = OscillatorType;

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** Two bars of creeping bass in A minor, as MIDI notes (0 = rest), in eighths. */
const BASS = [45, 0, 48, 0, 52, 0, 51, 52, 45, 0, 48, 0, 50, 0, 49, 50, 41, 0, 45, 0, 48, 0, 47, 48, 40, 0, 44, 0, 47, 0, 50, 47];
/** Notes the plucked melody wanders over. */
const SCALE = [69, 72, 74, 76, 79, 81];

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfx!: GainNode;
  private music!: GainNode;
  private noiseBuffer!: AudioBuffer;
  private volume = 0.8;
  private musicVolume = 0.5;
  private lastPlayed = new Map<string, number>();

  // Truck
  private engine: GainNode | null = null;
  private beepTimer = 0;

  // Music
  private nextBeat = 0;
  private step = 0;
  private tense = false;
  private night = 1;
  private nextCricket = 0;

  /** Call from a click or tap: browsers only allow sound after one. */
  unlock() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.connect(this.master);
    this.setVolume(this.volume, this.musicVolume);

    this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // The truck's engine idles silently until it is needed.
    this.engine = ctx.createGain();
    this.engine.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 190;
    for (const [type, freq] of [['sawtooth', 46], ['square', 69.5]] as [Wave, number][]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.connect(filter);
      osc.start();
    }
    filter.connect(this.engine);
    this.engine.connect(this.sfx);
    this.nextBeat = ctx.currentTime + 0.3;
  }

  setVolume(volume: number, music: number) {
    this.volume = volume;
    this.musicVolume = music;
    if (!this.ctx) return;
    this.master.gain.value = volume;
    this.music.gain.value = music;
  }

  /** Silence everything while the game is paused. */
  setPaused(paused: boolean) {
    if (!this.ctx) return;
    if (paused) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  // --- Building blocks -----------------------------------------------------------

  private tone(type: Wave, from: number, to: number, length: number, gain: number, delay = 0, out: AudioNode = this.sfx) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }

  private hiss(kind: BiquadFilterType, from: number, to: number, length: number, gain: number, delay = 0, q = 1) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = kind;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    if (to !== from) filter.frequency.exponentialRampToValueAtTime(to, t + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfx);
    src.start(t, Math.random() * 0.5);
    src.stop(t + length + 0.02);
  }

  /** True if this sound may play now; stops a pile of trash sounding like a machine gun. */
  private ready(name: string, gap: number) {
    if (!this.ctx || this.ctx.state !== 'running') return false;
    const now = this.ctx.currentTime;
    if (now - (this.lastPlayed.get(name) ?? -9) < gap) return false;
    this.lastPlayed.set(name, now);
    return true;
  }

  // --- Effects -------------------------------------------------------------------------

  chomp() {
    if (!this.ready('chomp', 0.08)) return;
    for (const d of [0, 0.09]) {
      this.hiss('bandpass', 1900, 700, 0.07, 0.5, d, 1.5);
      this.tone('square', 230, 120, 0.06, 0.12, d);
    }
  }

  /** A bin going over. */
  clang() {
    if (!this.ready('clang', 0.12)) return;
    const detune = 0.94 + Math.random() * 0.12;
    for (const [f, g] of [[310, 0.16], [523, 0.13], [787, 0.1], [1211, 0.08], [1733, 0.05], [2417, 0.04]]) {
      this.tone('triangle', f * detune, f * detune * 0.985, 0.5 + Math.random() * 0.6, g);
    }
    this.hiss('lowpass', 500, 120, 0.22, 0.6);
    this.tone('sine', 120, 45, 0.25, 0.5);
  }

  thud() {
    if (!this.ready('thud', 0.1)) return;
    this.tone('sine', 150, 48, 0.2, 0.5);
    this.hiss('lowpass', 420, 150, 0.09, 0.35);
  }

  rip() {
    if (!this.ready('rip', 0.15)) return;
    this.hiss('highpass', 1200, 4200, 0.28, 0.4);
    this.hiss('bandpass', 700, 2400, 0.2, 0.3, 0.05, 2);
  }

  /** Something small skittering away. */
  tick() {
    if (!this.ready('tick', 0.06)) return;
    this.hiss('bandpass', 2400 + Math.random() * 1800, 1800, 0.035, 0.18, 0, 3);
  }

  jingle() {
    if (!this.ready('jingle', 0.3)) return;
    [72, 76, 79, 84].forEach((n, i) => this.tone('triangle', midi(n), midi(n), 0.32, 0.22, i * 0.09));
  }

  /** A one-off feat: a lock picked, a fridge opened. */
  bonus() {
    if (!this.ready('bonus', 0.2)) return;
    this.tone('triangle', midi(67), midi(67), 0.18, 0.22);
    this.tone('triangle', midi(74), midi(74), 0.3, 0.22, 0.1);
  }

  combo(multiplier: number) {
    if (!this.ready('combo', 0.1)) return;
    const f = midi(69 + multiplier * 2);
    this.tone('square', f, f * 1.5, 0.12, 0.1);
  }

  burp() {
    if (!this.ready('burp', 1)) return;
    this.tone('sawtooth', 120, 62, 0.42, 0.3);
    this.hiss('lowpass', 500, 220, 0.4, 0.25);
  }

  jump() {
    if (!this.ready('jump', 0.15)) return;
    this.tone('sine', 300, 540, 0.11, 0.1);
  }

  bark() {
    if (!this.ready('bark', 0.5)) return;
    for (const d of [0, 0.17]) {
      this.tone('sawtooth', 560, 250, 0.12, 0.3, d);
      this.hiss('bandpass', 1100, 700, 0.1, 0.3, d, 2);
    }
  }

  /** The homeowner, displeased. */
  hey() {
    if (!this.ready('hey', 0.8)) return;
    this.tone('sawtooth', 330, 205, 0.38, 0.22);
    this.tone('square', 660, 410, 0.38, 0.05);
    this.hiss('bandpass', 1500, 900, 0.3, 0.12, 0, 3);
  }

  whoosh() {
    if (!this.ready('whoosh', 0.3)) return;
    this.hiss('bandpass', 350, 2800, 0.3, 0.55, 0, 1.2);
    this.tone('sine', 170, 55, 0.22, 0.5, 0.12);
  }

  honk() {
    if (!this.ready('honk', 1)) return;
    for (const f of [311, 392]) this.tone('sawtooth', f, f, 0.6, 0.16);
    this.tone('sine', 160, 45, 0.3, 0.6);
  }

  sunrise() {
    if (!this.ready('sunrise', 2)) return;
    [57, 64, 69, 73, 76, 81].forEach((n, i) => this.tone('triangle', midi(n), midi(n), 1.6, 0.16, i * 0.14));
  }

  // --- Things that carry on -------------------------------------------------------------------

  /** How far away the truck is (null when it is not about), and whether it is loading. */
  setTruck(distance: number | null, loading: boolean, dt: number) {
    if (!this.ctx || !this.engine) return;
    const want = distance === null ? 0 : 0.5 * Math.max(0.06, 1 - distance / 45);
    this.engine.gain.setTargetAtTime(want, this.ctx.currentTime, 0.2);
    this.beepTimer -= dt;
    if (loading && distance !== null && this.beepTimer <= 0 && this.ctx.state === 'running') {
      this.beepTimer = 0.55;
      this.tone('square', 1150, 1150, 0.26, 0.1 * Math.max(0.1, 1 - distance / 45));
    }
  }

  /** `tense` speeds the music up when the homeowner is out; `night` fades the crickets at dawn. */
  setMood(tense: boolean, night: number) {
    this.tense = tense;
    this.night = night;
  }

  /** Schedule music and crickets a little way ahead. Call every frame. */
  update() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (this.nextBeat < now - 0.5) this.nextBeat = now + 0.05; // after a long pause
    const eighth = 60 / (this.tense ? 132 : 100) / 2;

    while (this.nextBeat < now + 0.15) {
      const delay = Math.max(0, this.nextBeat - now);
      const i = this.step % BASS.length;
      const note = BASS[i];
      if (note) this.tone('triangle', midi(note), midi(note), 0.22, 0.5, delay, this.music);
      // Finger snaps on the off-beats.
      if (i % 4 === 2) this.snap(delay);
      // Now and then a plucked note over the top, more often when things heat up.
      if (Math.random() < (this.tense ? 0.4 : 0.14)) {
        const n = SCALE[Math.floor(Math.random() * SCALE.length)];
        this.tone('sine', midi(n), midi(n), 0.16, 0.16, delay, this.music);
      }
      this.step++;
      this.nextBeat += eighth;
    }

    if (now > this.nextCricket) {
      this.nextCricket = now + 1.6 + Math.random() * 3.2;
      const loud = 0.035 * this.night;
      if (loud > 0.002) {
        const f = 3900 + Math.random() * 700;
        for (let k = 0; k < 3; k++) this.tone('sine', f, f, 0.045, loud, k * 0.07);
      }
    }
  }

  private snap(delay: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2100;
    filter.Q.value = 2.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.music);
    src.start(t, Math.random() * 0.5, 0.08);
  }
}
