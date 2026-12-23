import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { QUALITY_PROFILES } from './quality';
import type { QualityTier } from './types';

export class RenderPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private outputPass: OutputPass | null = null;
  private width = 1;
  private height = 1;
  private pixelRatio = 1;
  private quality: QualityTier;

  constructor(renderer: THREE.WebGLRenderer, quality: QualityTier) {
    this.renderer = renderer;
    this.quality = quality;
    this.renderer.setClearColor(0x03050b, 1);
  }

  setTarget(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    this.scene = scene;
    this.camera = camera;
    if (this.renderPass) {
      this.renderPass.scene = scene;
      this.renderPass.camera = camera;
    }
    if (this.quality === 'high' && !this.composer) this.ensureComposer();
  }

  setQuality(quality: QualityTier): void {
    if (this.quality === quality && (quality !== 'high' || this.composer)) return;
    this.quality = quality;

    if (quality === 'high') {
      this.ensureComposer();
    } else {
      this.disposeComposer();
    }
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.pixelRatio = Math.min(pixelRatio, QUALITY_PROFILES[this.quality].maxPixelRatio);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height, false);
    this.composer?.setPixelRatio(this.pixelRatio);
    this.composer?.setSize(this.width, this.height);
  }

  render(): void {
    this.renderer.setPixelRatio(this.pixelRatio);
    if (this.composer && this.scene && this.camera) {
      this.composer.render();
      return;
    }
    if (this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose(): void {
    this.disposeComposer();
  }

  private ensureComposer(): void {
    if (this.composer || !this.scene || !this.camera) return;
    const composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.width, this.height),
      0.38,
      0.68,
      0.54,
    );
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);
    composer.setPixelRatio(this.pixelRatio);
    composer.setSize(this.width, this.height);

    this.composer = composer;
    this.renderPass = renderPass;
    this.bloomPass = bloomPass;
    this.outputPass = outputPass;
  }

  private disposeComposer(): void {
    this.bloomPass?.dispose();
    this.outputPass?.dispose();
    this.composer?.dispose();
    this.composer = null;
    this.renderPass = null;
    this.bloomPass = null;
    this.outputPass = null;
  }
}
