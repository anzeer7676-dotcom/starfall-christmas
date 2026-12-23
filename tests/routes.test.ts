import { describe, expect, it } from 'vitest';
import { DEFAULT_SCENE, normalizeSceneHash, parseSceneHash, sceneHash } from '../src/core/routes';

describe('scene routing', () => {
  it('parses supported scene hashes', () => {
    expect(parseSceneHash('#scene=tree')).toBe('tree');
    expect(parseSceneHash('#scene=aurora')).toBe('aurora');
    expect(parseSceneHash('#scene=cabin')).toBe('cabin');
    expect(parseSceneHash('#scene=globe')).toBe('globe');
    expect(parseSceneHash('#aurora')).toBe('aurora');
  });

  it('rejects unknown or empty hashes', () => {
    expect(parseSceneHash('')).toBeNull();
    expect(parseSceneHash('#scene=unknown')).toBeNull();
    expect(parseSceneHash('#scene=tree&extra=one')).toBe('tree');
  });

  it('normalizes invalid routes to the first Christmas scene', () => {
    expect(normalizeSceneHash('#scene=unknown')).toEqual({
      scene: DEFAULT_SCENE,
      changed: true,
    });
    expect(normalizeSceneHash(sceneHash('cabin'))).toEqual({
      scene: 'cabin',
      changed: false,
    });
  });
});
