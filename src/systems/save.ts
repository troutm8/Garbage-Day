const KEY = 'garbage-day-save-v1';

export interface SaveData {
  /** Ids of completed rap-sheet goals. */
  goals: string[];
  /** Highest mess score reached in one session. */
  best: number;
}

export function loadSave(): SaveData {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return {
      goals: Array.isArray(raw.goals) ? raw.goals.filter((g: unknown) => typeof g === 'string') : [],
      best: typeof raw.best === 'number' && Number.isFinite(raw.best) ? raw.best : 0,
    };
  } catch {
    return { goals: [], best: 0 };
  }
}

export function writeSave(data: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Private browsing or a full disk: the game still works, it just forgets.
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}
