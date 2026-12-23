import type * as THREE from 'three';

export const SCENE_IDS = ['tree', 'aurora', 'cabin', 'globe'] as const;
export type SceneId = (typeof SCENE_IDS)[number];

export type QualityPreference = 'auto' | 'low' | 'balanced' | 'high';
export type QualityTier = Exclude<QualityPreference, 'auto'>;

export interface SceneMeta {
  id: SceneId;
  index: string;
  title: string;
  kicker: string;
  description: string;
  hint: string;
  accent: string;
  accentRgb: string;
  background: string;
}

export interface SceneContext {
  renderer: THREE.WebGLRenderer;
  envMap: THREE.Texture;
  quality: QualityTier;
  reducedMotion: boolean;
}

export interface SceneFrame {
  dt: number;
  elapsed: number;
  pointerX: number;
  pointerY: number;
  viewYaw: number;
  viewPitch: number;
  dragDeltaX: number;
  dragDeltaY: number;
  dragging: boolean;
}

export interface SceneInstance {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  update(frame: SceneFrame): void;
  pulse(ndcX: number, ndcY: number): void;
  setQuality(quality: QualityTier): void;
  setReducedMotion(reduced: boolean): void;
  resize(width: number, height: number, pixelRatio: number): void;
  dispose(): void;
}

export type SceneFactory = (context: SceneContext) => SceneInstance;

export interface PointerState {
  x: number;
  y: number;
  viewYaw: number;
  viewPitch: number;
  dragDeltaX: number;
  dragDeltaY: number;
  dragging: boolean;
}
