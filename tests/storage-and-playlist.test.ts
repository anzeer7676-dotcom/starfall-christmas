import { describe, expect, it } from 'vitest';
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { TRACKS, wrapTrackIndex } from '../src/core/playlist';
import {
  readNumber,
  readStorage,
  STORAGE_KEYS,
  writeStorage,
  type KeyValueStore,
} from '../src/core/storage';

function memoryStore(): KeyValueStore {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

describe('local preferences', () => {
  it('accepts only allowed values and safely reads numbers', () => {
    const store = memoryStore();
    writeStorage(store, STORAGE_KEYS.quality, 'balanced');
    writeStorage(store, STORAGE_KEYS.volume, 0.55);
    expect(readStorage(store, STORAGE_KEYS.quality, ['auto', 'low', 'balanced', 'high'])).toBe(
      'balanced',
    );
    expect(readNumber(store, STORAGE_KEYS.volume, 0.72, 0, 1)).toBe(0.55);
    store.setItem(STORAGE_KEYS.volume, '9');
    expect(readNumber(store, STORAGE_KEYS.volume, 0.72, 0, 1)).toBe(1);
  });

  it('does not throw when storage is unavailable', () => {
    expect(readStorage(null, STORAGE_KEYS.quality, ['auto'])).toBeNull();
    expect(() => writeStorage(null, STORAGE_KEYS.quality, 'auto')).not.toThrow();
  });
});

describe('Christmas playlist', () => {
  it('loops forward and backward through both supplied recordings', () => {
    expect(TRACKS.map((track) => track.title)).toEqual([
      'Jingle Bells',
      'We Wish You a Merry Christmas',
    ]);
    expect(wrapTrackIndex(1, 1)).toBe(0);
    expect(wrapTrackIndex(0, -1)).toBe(1);
  });

  it('includes both original MP3 files in the static source', () => {
    for (const filename of ['jingle-bells.mp3', 'we-wish-you-a-merry-christmas.mp3']) {
      const path = resolve('public/audio', filename);
      expect(existsSync(path)).toBe(true);
      expect(statSync(path).size).toBeGreaterThan(3_000_000);
    }
  });
});
