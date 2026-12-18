const KEY = 'garbage-day-settings-v1';

export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  /** Overall volume, 0 to 1. */
  volume: number;
  /** Music volume relative to everything else, 0 to 1. */
  music: number;
  /** Look speed multiplier for mouse and touch. */
  sensitivity: number;
  quality: Quality;
}

const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

export function loadSettings(defaultQuality: Quality): Settings {
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
  } catch {
    // Fall through to the defaults.
  }
  const quality = raw.quality;
  return {
    volume: num(raw.volume, 0, 1, 0.8),
    music: num(raw.music, 0, 1, 0.5),
    sensitivity: num(raw.sensitivity, 0.3, 2.5, 1),
    quality: quality === 'low' || quality === 'medium' || quality === 'high' ? quality : defaultQuality,
  };
}

export function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private browsing: the settings last for this visit only.
  }
}
