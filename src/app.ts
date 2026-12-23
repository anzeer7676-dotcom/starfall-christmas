import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { fallbackMarkup } from './fallback';
import { MusicController, type MusicState } from './core/music';
import { PointerController } from './core/pointer';
import { TRACKS } from './core/playlist';
import {
  QUALITY_OPTIONS,
  isQualityPreference,
} from './core/gradient';
import {
  AutoQualityGovernor,
  QUALITY_PROFILES,
  downgradeTier,
  effectiveQuality,
} from './core/quality';
import { RenderPipeline } from './core/render-pipeline';
import { normalizeSceneHash, sceneHash } from './core/routes';
import {
  STORAGE_KEYS,
  readStorage,
  writeStorage,
  type KeyValueStore,
} from './core/storage';
import type {
  QualityPreference,
  QualityTier,
  SceneContext,
  SceneFrame,
  SceneId,
  SceneInstance,
  SceneMeta,
} from './core/types';
import { SCENE_ORDER, SCENE_REGISTRY } from './scenes/registry';

const SCENE_ICONS: Record<SceneId, string> = {
  tree: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3l2.1 4.3 4.7.7-3.4 3.3.8 4.7L16 13.8 11.8 16l.8-4.7L9.2 8l4.7-.7L16 3z"/><path d="M16 10l-5 7h3.4l-4 5h5.6v4h2v-4h5.6l-4-5H23l-7-7z"/></svg>',
  aurora: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 14c5-8 9 2 14-3s7-3 10-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M5 18c4-5 8 1 12-2s7-2 10-4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" opacity=".65"/><path d="M3 24h26M7 27h18" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" opacity=".42"/></svg>',
  cabin: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 15L16 5l12 10v11H4V15z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 26v-7h5v7M19 17h4v4h-4z" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3 15L16 4l13 11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
  globe: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="13" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 8l2 4 4 .5-3 2.6.8 4.2L16 17.2l-3.8 2.1.8-4.2-3-2.6 4-.5L16 8z" fill="currentColor"/><path d="M10 24h12l2 4H8l2-4z" fill="currentColor"/></svg>',
};

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

function requiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing required element: ${selector}`);
  return element;
}

function getLocalStore(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export class StarfallApp {
  private readonly root = requiredElement<HTMLElement>('#app');
  private readonly canvas = requiredElement<HTMLCanvasElement>('#scene-canvas');
  private readonly veil = requiredElement<HTMLElement>('#scene-veil');
  private readonly masthead = requiredElement<HTMLElement>('#masthead');
  private readonly mastheadIndex = requiredElement<HTMLElement>('#scene-index');
  private readonly mastheadKicker = requiredElement<HTMLElement>('#scene-kicker');
  private readonly mastheadTitle = requiredElement<HTMLElement>('#scene-title');
  private readonly mastheadDescription = requiredElement<HTMLElement>('#scene-description');
  private readonly interactionHint = requiredElement<HTMLElement>('#interaction-hint-text');
  private readonly dock = requiredElement<HTMLElement>('#scene-dock');
  private readonly utilityBar = requiredElement<HTMLElement>('#utility-bar');
  private readonly settingsPanel = requiredElement<HTMLElement>('#settings-panel');
  private readonly settingsButton = requiredElement<HTMLButtonElement>('#settings-toggle');
  private readonly qualityOptions = requiredElement<HTMLElement>('#quality-options');
  private readonly qualitySummary = requiredElement<HTMLElement>('#quality-summary');
  private readonly motionInput = requiredElement<HTMLInputElement>('#motion-toggle');
  private readonly audioPanel = requiredElement<HTMLElement>('#audio-panel');
  private readonly audioToggle = requiredElement<HTMLButtonElement>('#audio-toggle');
  private readonly audioPlay = requiredElement<HTMLButtonElement>('#audio-play');
  private readonly audioPrevious = requiredElement<HTMLButtonElement>('#audio-previous');
  private readonly audioNext = requiredElement<HTMLButtonElement>('#audio-next');
  private readonly audioTitle = requiredElement<HTMLElement>('#audio-title');
  private readonly audioArtist = requiredElement<HTMLElement>('#audio-artist');
  private readonly audioStatus = requiredElement<HTMLElement>('#audio-status');
  private readonly audioVolume = requiredElement<HTMLInputElement>('#audio-volume');
  private readonly fullscreenButton = requiredElement<HTMLButtonElement>('#fullscreen-toggle');
  private readonly fallbackView = requiredElement<HTMLElement>('#fallback-view');
  private readonly fallbackArt = requiredElement<HTMLElement>('#fallback-art');
  private readonly fallbackMessage = requiredElement<HTMLElement>('#fallback-message');

  private readonly store = getLocalStore();
  private readonly coarsePointer = window.matchMedia('(pointer: coarse)').matches;
  private readonly motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly music: MusicController;
  private readonly pointer: PointerController;
  private readonly governor = new AutoQualityGovernor();
  private readonly sceneButtons = new Map<SceneId, HTMLButtonElement>();
  private readonly qualityButtons = new Map<QualityPreference, HTMLButtonElement>();

  private renderer: THREE.WebGLRenderer | null = null;
  private envMap: THREE.Texture | null = null;
  private pipeline: RenderPipeline | null = null;
  private activeScene: SceneInstance | null = null;
  private activeId: SceneId | null = null;
  private pendingId: SceneId | null = null;
  private switchToken = 0;
  private qualityPreference: QualityPreference;
  private effective: QualityTier;
  private reducedMotion: boolean;
  private hasStoredMotionPreference: boolean;
  private musicState: MusicState;
  private fallbackMode = false;
  private switching = false;
  private started = false;
  private animationFrame = 0;
  private lastFrameTime = 0;
  private lowFpsAccumulator = 0;
  private idleTimer = 0;
  private resizeFrame = 0;
  private contextLostTimer = 0;
  private contextLossCount = 0;
  private fpsWindowStart = 0;
  private fpsFrames = 0;
  private viewportWidth = window.innerWidth;
  private viewportHeight = window.innerHeight;

  constructor() {
    const storedQuality = readStorage(
      this.store,
      STORAGE_KEYS.quality,
      QUALITY_OPTIONS.map((option) => option.value),
    );
    this.qualityPreference = storedQuality && isQualityPreference(storedQuality) ? storedQuality : 'auto';
    this.effective = effectiveQuality(this.qualityPreference, this.coarsePointer);

    const storedMotion = readStorage(this.store, STORAGE_KEYS.reducedMotion, ['true', 'false']);
    this.hasStoredMotionPreference = storedMotion !== null;
    this.reducedMotion = storedMotion !== null ? storedMotion === 'true' : this.motionMedia.matches;

    this.music = new MusicController(this.store, (state) => {
      this.musicState = state;
      this.renderMusicState();
    });
    this.musicState = this.music.getState();
    this.pointer = new PointerController(this.canvas, {
      onClick: (x, y) => this.activeScene?.pulse(x, y),
    });

    this.buildSceneDock();
    this.buildQualityOptions();
    this.bindEvents();
    this.renderSceneChrome(SCENE_REGISTRY.tree.meta, false);
    this.renderQualityState(this.effective);
    this.renderMusicState();
  }

  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    this.motionInput.checked = this.reducedMotion;
    this.root.classList.toggle('reduce-motion', this.reducedMotion);
    this.root.style.setProperty('--veil-duration', this.reducedMotion ? '150ms' : '520ms');

    const normalized = normalizeSceneHash(window.location.hash);
    if (normalized.changed) {
      window.history.replaceState(null, '', sceneHash(normalized.scene));
    }

    const initialScene = normalized.scene;
    this.renderSceneChrome(SCENE_REGISTRY[initialScene].meta, false);

    try {
      this.initRenderer();
      await this.activateScene(initialScene, true);
      this.startRenderLoop();
    } catch (error) {
      console.error('WebGL initialisation failed', error);
      this.enterFallback(
        '当前浏览器无法开启完整 3D 画面，已切换为圣诞插画模式。你仍可切换场景和播放音乐。',
      );
      this.activeId = initialScene;
      this.updateSceneUi(initialScene);
    }
  }

  private initRenderer(): void {
    const webglContext = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    if (!webglContext) throw new Error('WebGL2 is unavailable');

    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      context: webglContext,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.autoClear = true;
    renderer.setClearColor(0x03050b, 1);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const envMap = pmrem.fromScene(room, 0.04).texture;
    room.dispose();
    pmrem.dispose();

    this.renderer = renderer;
    this.envMap = envMap;
    this.pipeline = new RenderPipeline(renderer, this.effective);
    this.pipeline.setQuality(this.effective);
    this.resizeRenderer();

    this.canvas.addEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private async activateScene(sceneId: SceneId, initial: boolean): Promise<void> {
    if (!this.renderer || !this.envMap || !this.pipeline) {
      this.activeId = sceneId;
      this.updateSceneUi(sceneId);
      return;
    }
    if (this.activeId === sceneId && this.activeScene && !this.pendingId) {
      this.updateSceneUi(sceneId);
      return;
    }

    const token = ++this.switchToken;
    this.pendingId = sceneId;
    this.switching = true;
    const meta = SCENE_REGISTRY[sceneId].meta;
    const coverDuration = this.reducedMotion ? 80 : 300;
    const loadStarted = performance.now();

    if (!initial) {
      this.setVeilVisible(true);
      this.renderSceneChrome(meta, true);
      this.markUiActive();
    }

    try {
      const module = await SCENE_REGISTRY[sceneId].load();
      const context: SceneContext = {
        renderer: this.renderer,
        envMap: this.envMap,
        quality: this.effective,
        reducedMotion: this.reducedMotion,
      };
      const nextScene = module.default(context);
      if (token !== this.switchToken) {
        nextScene.dispose();
        return;
      }

      if (!initial) {
        const remaining = coverDuration - (performance.now() - loadStarted);
        if (remaining > 0) await delay(remaining);
        if (token !== this.switchToken) {
          nextScene.dispose();
          return;
        }
      }

      const previous = this.activeScene;
      this.pipeline.setTarget(nextScene.scene, nextScene.camera);
      this.pipeline.setQuality(this.effective);
      const pixelRatio = this.getPixelRatio();
      this.pipeline.resize(this.viewportWidth, this.viewportHeight, pixelRatio);
      nextScene.setQuality(this.effective);
      nextScene.setReducedMotion(this.reducedMotion);
      nextScene.resize(this.viewportWidth, this.viewportHeight, pixelRatio);
      nextScene.update(this.emptyFrame());

      this.activeScene = nextScene;
      this.activeId = sceneId;
      this.pendingId = null;
      this.switching = false;
      this.governor.reset();
      previous?.dispose();
      this.updateSceneUi(sceneId, !initial);
      this.markUiActive();

      if (!initial) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        if (token === this.switchToken) this.setVeilVisible(false);
      } else {
        this.setVeilVisible(false);
      }
    } catch (error) {
      console.error(`Unable to load scene: ${sceneId}`, error);
      if (token !== this.switchToken) return;
      this.pendingId = null;
      this.switching = false;
      if (!this.activeScene) {
        throw error;
      }
      this.setVeilVisible(false);
      if (this.activeId) {
        this.updateSceneUi(this.activeId);
      }
    }
  }

  private startRenderLoop(): void {
    this.lastFrameTime = performance.now();
    this.animationFrame = requestAnimationFrame(this.renderFrame);
  }

  private readonly renderFrame = (now: number): void => {
    this.animationFrame = requestAnimationFrame(this.renderFrame);
    if (document.hidden || !this.renderer || !this.pipeline || !this.activeScene || !this.activeId) {
      this.lastFrameTime = now;
      return;
    }

    const rawDt = Math.min(0.12, Math.max(0, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    if (rawDt <= 0) return;

    if (
      !this.switching &&
      !this.fallbackMode &&
      this.qualityPreference === 'auto' &&
      rawDt < 0.09 &&
      this.governor.record(rawDt * 1000)
    ) {
      const nextTier = downgradeTier(this.effective);
      if (nextTier !== this.effective) {
        this.applyQuality(nextTier, true);
      }
    }

    const targetFps = QUALITY_PROFILES[this.effective].targetFps;
    let dt = rawDt;
    if (targetFps === 30) {
      this.lowFpsAccumulator += rawDt;
      if (this.lowFpsAccumulator < 1 / 30) return;
      dt = Math.min(0.1, this.lowFpsAccumulator);
      this.lowFpsAccumulator = 0;
    }

    this.pointer.update(dt);
    const frame: SceneFrame = {
      dt,
      elapsed: now / 1000,
      pointerX: this.pointer.state.x,
      pointerY: this.pointer.state.y,
      viewYaw: this.pointer.state.viewYaw,
      viewPitch: this.pointer.state.viewPitch,
      dragDeltaX: this.pointer.state.dragDeltaX,
      dragDeltaY: this.pointer.state.dragDeltaY,
      dragging: this.pointer.state.dragging,
    };
    this.activeScene.update(frame);
    this.pipeline.render();
    this.recordRenderFps(now);
  };

  private recordRenderFps(now: number): void {
    if (this.fpsWindowStart === 0) {
      this.fpsWindowStart = now;
      this.fpsFrames = 0;
    }
    this.fpsFrames += 1;
    const elapsed = now - this.fpsWindowStart;
    if (elapsed < 1200) return;
    this.root.dataset.fps = String(Math.round((this.fpsFrames * 1000) / elapsed));
    this.fpsWindowStart = now;
    this.fpsFrames = 0;
  }

  private buildSceneDock(): void {
    for (const sceneId of SCENE_ORDER) {
      const meta = SCENE_REGISTRY[sceneId].meta;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'scene-tab';
      button.dataset.scene = sceneId;
      button.setAttribute('aria-label', `切换到${meta.title}`);
      button.innerHTML = `
        <span class="scene-tab__icon">${SCENE_ICONS[sceneId]}</span>
        <span class="scene-tab__copy">
          <span class="scene-tab__index">${meta.index}</span>
          <span class="scene-tab__title">${meta.title}</span>
        </span>`;
      button.addEventListener('click', () => this.navigate(sceneId));
      this.dock.append(button);
      this.sceneButtons.set(sceneId, button);
    }
  }

  private buildQualityOptions(): void {
    for (const option of QUALITY_OPTIONS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'quality-option';
      button.dataset.quality = option.value;
      button.textContent = option.label;
      button.addEventListener('click', () => {
        this.qualityPreference = option.value;
        writeStorage(this.store, STORAGE_KEYS.quality, option.value);
        this.governor.reset();
        const tier = effectiveQuality(option.value, this.coarsePointer);
        this.applyQuality(tier, false);
        this.markUiActive();
      });
      this.qualityOptions.append(button);
      this.qualityButtons.set(option.value, button);
    }
  }

  private bindEvents(): void {
    this.audioToggle.addEventListener('click', () => void this.toggleMusic(true));
    this.audioPlay.addEventListener('click', () => void this.toggleMusic(false));
    this.audioPrevious.addEventListener('click', () => {
      void this.music.previous();
      this.markUiActive();
    });
    this.audioNext.addEventListener('click', () => {
      void this.music.next();
      this.markUiActive();
    });
    this.audioVolume.addEventListener('input', () => {
      this.music.setVolume(Number(this.audioVolume.value));
      this.markUiActive();
    });
    this.motionInput.addEventListener('change', () => {
      this.reducedMotion = this.motionInput.checked;
      this.hasStoredMotionPreference = true;
      writeStorage(this.store, STORAGE_KEYS.reducedMotion, String(this.reducedMotion));
      this.root.classList.toggle('reduce-motion', this.reducedMotion);
      this.root.style.setProperty('--veil-duration', this.reducedMotion ? '150ms' : '520ms');
      this.activeScene?.setReducedMotion(this.reducedMotion);
      this.markUiActive();
    });
    this.settingsButton.addEventListener('click', () => {
      const willOpen = this.settingsPanel.hidden;
      this.closePanels();
      this.settingsPanel.hidden = !willOpen;
      this.settingsButton.setAttribute('aria-expanded', String(willOpen));
      this.audioToggle.setAttribute('aria-expanded', 'false');
        this.root.classList.toggle('has-popover', willOpen);
      this.markUiActive(true);
    });
    this.fullscreenButton.addEventListener('click', () => void this.toggleFullscreen());
    document.addEventListener('pointerdown', (event) => {
      const target = event.target as Node;
      if (this.utilityBar.contains(target) || this.settingsPanel.contains(target) || this.audioPanel.contains(target)) return;
      this.closePanels();
    });
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('pointermove', () => this.markUiActive(), { passive: true });
    window.addEventListener('pointerdown', () => this.markUiActive(), { passive: true });
    window.addEventListener('resize', this.handleResize, { passive: true });
    window.visualViewport?.addEventListener('resize', this.handleResize, { passive: true });
    window.addEventListener('popstate', this.handleLocationChange);
    window.addEventListener('hashchange', this.handleLocationChange);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.motionMedia.addEventListener('change', this.handleMotionPreferenceChange);
    this.fullscreenButton.disabled = !document.fullscreenEnabled;
  }

  private navigate(sceneId: SceneId): void {
    this.markUiActive();
    this.closePanels();
    const hash = sceneHash(sceneId);
    if (window.location.hash !== hash) {
      window.history.pushState(null, '', hash);
    }
    void this.activateScene(sceneId, false);
  }

  private readonly handleLocationChange = (): void => {
    const normalized = normalizeSceneHash(window.location.hash);
    if (normalized.changed) {
      window.history.replaceState(null, '', sceneHash(normalized.scene));
    }
    if (normalized.scene !== this.activeId || this.pendingId !== null) {
      void this.activateScene(normalized.scene, false);
    }
  };

  private async toggleMusic(openPanel: boolean): Promise<void> {
    if (openPanel) {
      this.audioPanel.hidden = false;
      this.audioToggle.setAttribute('aria-expanded', 'true');
      this.settingsPanel.hidden = true;
      this.settingsButton.setAttribute('aria-expanded', 'false');
      this.root.classList.add('has-popover');
    }
    await this.music.toggle();
    this.markUiActive(true);
  }

  private renderMusicState(): void {
    const track = TRACKS[this.musicState.trackIndex] ?? TRACKS[0]!;
    this.audioTitle.textContent = track.title;
    this.audioArtist.textContent = track.artist;
    this.audioVolume.value = String(this.musicState.volume);
    this.audioStatus.textContent = this.musicState.error ?? '';
    this.audioStatus.hidden = !this.musicState.error;
    this.audioToggle.classList.toggle('is-playing', this.musicState.enabled);
    this.audioToggle.setAttribute('aria-label', this.musicState.enabled ? '暂停音乐' : '开启音乐');
    this.audioToggle.title = this.musicState.enabled ? '暂停音乐' : '开启音乐';
    this.audioPlay.setAttribute('aria-label', this.musicState.enabled ? '暂停' : '播放');
    this.audioPlay.classList.toggle('is-playing', this.musicState.enabled);
    this.audioPlay.classList.toggle('is-loading', this.musicState.loading);
    this.audioPanel.classList.toggle('is-playing', this.musicState.enabled);
  }

  private updateSceneUi(sceneId: SceneId, animate = false): void {
    const meta = SCENE_REGISTRY[sceneId].meta;
    this.renderSceneChrome(meta, animate);
    this.activeId = sceneId;

    for (const [id, button] of this.sceneButtons) {
      const active = id === sceneId;
      button.classList.toggle('is-active', active);
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }

    if (this.fallbackMode) {
      this.fallbackArt.innerHTML = fallbackMarkup(sceneId);
    }
    this.canvas.setAttribute('aria-label', `${meta.title}：${meta.description}`);
    document.title = `${meta.title} · 星河圣诞夜`;
  }

  private renderSceneChrome(meta: SceneMeta, animate: boolean): void {
    this.root.dataset.scene = meta.id;
    this.root.style.setProperty('--scene-accent', meta.accent);
    this.root.style.setProperty('--scene-accent-rgb', meta.accentRgb);
    this.root.style.setProperty('--scene-bg', meta.background);
    this.mastheadIndex.textContent = meta.index;
    this.mastheadKicker.textContent = meta.kicker;
    this.mastheadTitle.textContent = meta.title;
    this.mastheadDescription.textContent = meta.description;
    this.interactionHint.textContent = meta.hint;

    if (animate && !this.reducedMotion && 'animate' in this.masthead) {
      this.masthead.animate(
        [
          { opacity: 0, transform: 'translateY(12px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        { duration: 480, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      );
    }
  }

  private renderQualityState(tier: QualityTier): void {
    this.root.dataset.quality = tier;
    for (const [preference, button] of this.qualityButtons) {
      const selected = preference === this.qualityPreference;
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    }
    const label = QUALITY_OPTIONS.find((option) => option.value === tier)?.label ?? tier;
    this.qualitySummary.textContent =
      this.qualityPreference === 'auto' ? `自动 · 当前${label}` : `当前${label}`;
  }

  private applyQuality(tier: QualityTier, fromGovernor: boolean): void {
    this.effective = tier;
    this.lowFpsAccumulator = 0;
    if (!fromGovernor) this.governor.reset();
    this.renderQualityState(tier);

    if (!this.renderer || !this.pipeline) return;
    this.pipeline.setQuality(tier);
    this.resizeRenderer();
    this.activeScene?.setQuality(tier);
  }

  private resizeRenderer(): void {
    if (!this.renderer || !this.pipeline) return;
    this.viewportWidth = Math.max(1, this.root.clientWidth);
    this.viewportHeight = Math.max(1, this.root.clientHeight);
    const pixelRatio = this.getPixelRatio();
    this.pipeline.resize(this.viewportWidth, this.viewportHeight, pixelRatio);
    this.activeScene?.resize(this.viewportWidth, this.viewportHeight, pixelRatio);
  }

  private readonly handleResize = (): void => {
    cancelAnimationFrame(this.resizeFrame);
    this.resizeFrame = requestAnimationFrame(() => {
      this.viewportWidth = Math.max(1, this.root.clientWidth);
      this.viewportHeight = Math.max(1, this.root.clientHeight);
      this.resizeRenderer();
    });
  };

  private getPixelRatio(): number {
    const max = QUALITY_PROFILES[this.effective].maxPixelRatio;
    return Math.min(window.devicePixelRatio || 1, max);
  }

  private setVeilVisible(visible: boolean): void {
    this.veil.classList.toggle('is-hidden', !visible);
    this.veil.setAttribute('aria-hidden', String(!visible));
  }

  private markUiActive(hold = false): void {
    this.root.classList.add('ui-active');
    window.clearTimeout(this.idleTimer);
    this.idleTimer = window.setTimeout(
      () => {
        if (!this.root.classList.contains('has-popover')) {
          this.root.classList.remove('ui-active');
        }
      },
      hold ? 8_000 : 4_200,
    );
  }

  private closePanels(): void {
    this.settingsPanel.hidden = true;
    this.audioPanel.hidden = true;
    this.settingsButton.setAttribute('aria-expanded', 'false');
    this.audioToggle.setAttribute('aria-expanded', 'false');
    this.root.classList.remove('has-popover');
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) {
      if (event.key === 'Escape') this.closePanels();
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    const currentIndex = this.activeId ? SCENE_ORDER.indexOf(this.activeId) : 0;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      const next = SCENE_ORDER[(currentIndex + 1) % SCENE_ORDER.length]!;
      this.navigate(next);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      const next = SCENE_ORDER[(currentIndex - 1 + SCENE_ORDER.length) % SCENE_ORDER.length]!;
      this.navigate(next);
    } else if (/^[1-4]$/.test(event.key)) {
      event.preventDefault();
      const next = SCENE_ORDER[Number(event.key) - 1];
      if (next) this.navigate(next);
    } else if (event.key.toLowerCase() === 'm') {
      event.preventDefault();
      void this.toggleMusic(true);
    } else if (event.key.toLowerCase() === 'f') {
      event.preventDefault();
      void this.toggleFullscreen();
    } else if (event.key === 'Escape') {
      this.closePanels();
    }
  };

  private readonly handleVisibilityChange = (): void => {
    this.lastFrameTime = performance.now();
    this.governor.reset();
  };

  private readonly handleMotionPreferenceChange = (event: MediaQueryListEvent): void => {
    if (this.hasStoredMotionPreference) return;
    this.reducedMotion = event.matches;
    this.motionInput.checked = this.reducedMotion;
    this.root.classList.toggle('reduce-motion', this.reducedMotion);
    this.root.style.setProperty('--veil-duration', this.reducedMotion ? '150ms' : '520ms');
    this.activeScene?.setReducedMotion(this.reducedMotion);
  };

  private async toggleFullscreen(): Promise<void> {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await this.root.requestFullscreen();
    } catch {
      // Fullscreen can be denied by embedded contexts; the button simply remains available.
    }
  }

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    window.clearTimeout(this.contextLostTimer);
    this.veil.classList.add('context-warning');
    this.contextLostTimer = window.setTimeout(() => {
      if (this.renderer?.getContext().isContextLost()) {
        this.enterFallback('3D 画面暂时中断且未能恢复，已切换为圣诞插画模式。');
      }
    }, 2_200);
  };

  private readonly handleContextRestored = (): void => {
    window.clearTimeout(this.contextLostTimer);
    this.veil.classList.remove('context-warning');
    this.contextLossCount += 1;
    if (this.contextLossCount <= 1) {
      this.governor.reset();
      this.resizeRenderer();
    } else {
      this.enterFallback('3D 画面连续中断，已切换为稳定的圣诞插画模式。');
    }
  };

  private enterFallback(message: string): void {
    this.fallbackMode = true;
    this.switching = false;
    this.pendingId = null;
    cancelAnimationFrame(this.animationFrame);
    this.activeScene?.dispose();
    this.activeScene = null;
    this.pipeline?.dispose();
    this.pipeline = null;
    this.envMap?.dispose();
    this.envMap = null;
    const renderer = this.renderer;
    this.renderer = null;
    renderer?.dispose();
    this.root.classList.add('fallback-active');
    this.fallbackView.hidden = false;
    this.fallbackMessage.textContent = message;
    this.canvas.setAttribute('aria-hidden', 'true');
    this.setVeilVisible(false);
    if (this.activeId) {
      this.updateSceneUi(this.activeId);
    }
  }

  private emptyFrame(): SceneFrame {
    return {
      dt: 0,
      elapsed: 0,
      pointerX: 0,
      pointerY: 0,
      viewYaw: 0,
      viewPitch: 0,
      dragDeltaX: 0,
      dragDeltaY: 0,
      dragging: false,
    };
  }

  dispose(): void {
    cancelAnimationFrame(this.animationFrame);
    cancelAnimationFrame(this.resizeFrame);
    window.clearTimeout(this.idleTimer);
    window.clearTimeout(this.contextLostTimer);
    this.pointer.dispose();
    this.activeScene?.dispose();
    this.pipeline?.dispose();
    this.music.dispose();
    this.renderer?.dispose();
  }
}
