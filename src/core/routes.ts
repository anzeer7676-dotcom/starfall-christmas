import { SCENE_IDS, type SceneId } from './types';

export const DEFAULT_SCENE: SceneId = 'tree';

export function isSceneId(value: unknown): value is SceneId {
  return typeof value === 'string' && SCENE_IDS.includes(value as SceneId);
}

export function parseSceneHash(hash: string): SceneId | null {
  const clean = hash.replace(/^#/, '').replace(/^\?/, '');
  if (!clean) return null;

  const params = new URLSearchParams(clean.includes('=') ? clean : `scene=${clean}`);
  const value = params.get('scene');
  return isSceneId(value) ? value : null;
}

export function sceneHash(scene: SceneId): string {
  return `#scene=${scene}`;
}

export function normalizeSceneHash(hash: string): { scene: SceneId; changed: boolean } {
  const parsed = parseSceneHash(hash);
  return {
    scene: parsed ?? DEFAULT_SCENE,
    changed: parsed === null,
  };
}
