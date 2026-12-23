export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const STORAGE_KEYS = {
  quality: 'starfall-christmas:quality',
  reducedMotion: 'starfall-christmas:reduced-motion',
  track: 'starfall-christmas:track',
  volume: 'starfall-christmas:volume',
} as const;

export function readStorage<T extends string>(
  store: KeyValueStore | null,
  key: string,
  allowed: readonly T[],
): T | null {
  if (!store) return null;
  try {
    const value = store.getItem(key);
    return value !== null && allowed.includes(value as T) ? (value as T) : null;
  } catch {
    return null;
  }
}

export function readNumber(
  store: KeyValueStore | null,
  key: string,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!store) return fallback;
  try {
    const parsed = Number(store.getItem(key));
    return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
  } catch {
    return fallback;
  }
}

export function writeStorage(
  store: KeyValueStore | null,
  key: string,
  value: string | number,
): void {
  if (!store) return;
  try {
    store.setItem(key, String(value));
  } catch {
    // Private browsing and disabled storage should never break the visual experience.
  }
}
