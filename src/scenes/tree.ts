import * as THREE from 'three';
import { QUALITY_PROFILES } from '../core/quality';
import type {
  QualityTier,
  SceneContext,
  SceneFactory,
  SceneFrame,
  SceneInstance,
} from '../core/types';
import {
  Snowfall,
  applyResponsiveCamera,
  clamp,
  createBackdrop,
  createPine,
  createGift,
  createGlowSprite,
  createGlowTexture,
  createPointCloud,
  createRandom,
  createStarMesh,
  damp,
  disposeObject,
  particleCount,
  setPointCloudTime,
} from './shared';

interface Firework {
  points: THREE.Points;
  velocities: Float32Array;
  age: number;
  life: number;
  gravity: number;
}

const TREE_FOLIAGE_COUNT = 11_500;
const TREE_LIGHT_COUNT = 920;
const STAR_COUNT = 1_450;
const ORNAMENT_COUNT = 42;

function buildFoliage(count: number): {
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  phases: Float32Array;
} {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const random = createRandom(0x51a7);
  const dark = new THREE.Color('#0b5843');
  const mid = new THREE.Color('#20b57d');
  const light = new THREE.Color('#9bf6d1');
  const color = new THREE.Color();

  for (let index = 0; index < count; index += 1) {
    const t = (index + random.next() * 0.9) / count;
    const y = 0.46 + t * 4.82 + random.range(-0.11, 0.11);
    const silhouette = Math.pow(1 - t, 0.86);
    const radius = 2.02 * silhouette * (0.72 + random.next() * 0.3);
    const angle = index * 2.399963 + t * 8.2 + random.range(-0.16, 0.16);
    const offset = index * 3;
    positions[offset] = Math.cos(angle) * radius;
    positions[offset + 1] = y;
    positions[offset + 2] = Math.sin(angle) * radius;

    const shade = random.next() * 0.55 + t * 0.35;
    if (shade < 0.46) color.copy(dark).lerp(mid, shade / 0.46);
    else color.copy(mid).lerp(light, (shade - 0.46) / 0.54);
    const brightness = clamp(random.range(0.84, 1.28) + t * 0.15, 0.64, 1.38);
    colors[offset] = color.r * brightness;
    colors[offset + 1] = color.g * brightness;
    colors[offset + 2] = color.b * brightness;
    sizes[index] = random.range(2.05, 3.9) * (0.92 + (1 - t) * 0.18);
    phases[index] = random.range(0, Math.PI * 2);
  }

  return { positions, colors, sizes, phases };
}

function buildLights(count: number): {
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  phases: Float32Array;
} {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const random = createRandom(0x812c);
  const palette = [
    new THREE.Color('#ffd277'),
    new THREE.Color('#fff2bd'),
    new THREE.Color('#ff8d6f'),
    new THREE.Color('#8ff0d0'),
  ];

  for (let index = 0; index < count; index += 1) {
    const t = Math.pow(random.next(), 0.78);
    const y = 0.55 + t * 4.68;
    const radius = 2.07 * Math.pow(1 - t, 0.88) + 0.05;
    const angle = index * 2.399963 * 2 + random.range(-0.28, 0.28);
    const offset = index * 3;
    positions[offset] = Math.cos(angle) * radius;
    positions[offset + 1] = y + random.range(-0.04, 0.04);
    positions[offset + 2] = Math.sin(angle) * radius;
    const color = palette[index % palette.length] ?? palette[0]!;
    const brightness = random.range(1.02, 1.42);
    colors[offset] = color.r * brightness;
    colors[offset + 1] = color.g * brightness;
    colors[offset + 2] = color.b * brightness;
    sizes[index] = random.range(3.7, 6.5);
    phases[index] = random.range(0, Math.PI * 2);
  }

  return { positions, colors, sizes, phases };
}

function buildStarfield(count: number): {
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  phases: Float32Array;
} {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const random = createRandom(0x77aa91);

  for (let index = 0; index < count; index += 1) {
    const offset = index * 3;
    positions[offset] = random.range(-15, 15);
    positions[offset + 1] = random.range(0.8, 10.5);
    positions[offset + 2] = random.range(-14, -3);
    const warm = random.next() > 0.8;
    const cool = random.next() > 0.72;
    colors[offset] = warm ? 1 : cool ? 0.68 : 0.88;
    colors[offset + 1] = warm ? 0.79 : cool ? 0.82 : 0.92;
    colors[offset + 2] = warm ? 0.46 : 1;
    sizes[index] = random.range(0.75, 2.8);
    phases[index] = random.range(0, Math.PI * 2);
  }

  return { positions, colors, sizes, phases };
}

export class TreeScene implements SceneInstance {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);

  private readonly turntable = new THREE.Group();
  private readonly snow: Snowfall;
  private readonly foliage: THREE.Points;
  private readonly lights: THREE.Points;
  private readonly stars: THREE.Points;
  private readonly ornaments: THREE.InstancedMesh;
  private readonly starMesh: THREE.Mesh;
  private readonly starGlow: THREE.Sprite;
  private readonly glowTexture: THREE.CanvasTexture;
  private readonly fireworks: Firework[] = [];
  private quality: QualityTier;
  private reducedMotion: boolean;
  private elapsed = 0;
  private autoYaw = 0;
  private pointerSmoothX = 0;
  private pointerSmoothY = 0;
  private desktopCameraZ = 10.4;
  private pixelRatio = 1;

  constructor(context: SceneContext) {
    this.quality = context.quality;
    this.reducedMotion = context.reducedMotion;
    this.scene.background = new THREE.Color('#040915');
    this.scene.fog = new THREE.FogExp2('#06101f', 0.024);
    this.glowTexture = createGlowTexture();

    this.scene.add(createBackdrop('#06142a', '#02040c', '#25617c', 0.5, 0.38));

    const backdropPines = new THREE.Group();
    const pineSpecs = [
      [-5.2, -3.3, 2.8, 0.72],
      [-3.9, -4.2, 2.2, 0.6],
      [4.8, -3.8, 2.9, 0.75],
      [3.5, -4.4, 2.1, 0.58],
    ] as const;
    for (const [x, z, height, radius] of pineSpecs) {
      const pine = createPine(height, radius, 0x071d23, 0.18);
      pine.position.set(x, 0.03, z);
      backdropPines.add(pine);
    }
    this.scene.add(backdropPines);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 28),
      new THREE.MeshStandardMaterial({
        color: 0x0b1b31,
        roughness: 0.96,
        metalness: 0.06,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    this.scene.add(ground);

    const treeHalo = createGlowSprite(0x38c89a, 7.4, 0.17, this.glowTexture);
    treeHalo.position.set(0, 2.85, -1.35);
    treeHalo.renderOrder = 1;
    this.scene.add(treeHalo);

    const warmHalo = createGlowSprite(0xffa34f, 4.1, 0.11, this.glowTexture);
    warmHalo.position.set(0, 1.15, -0.4);
    warmHalo.renderOrder = 1;
    this.scene.add(warmHalo);

    const driftMaterial = new THREE.MeshStandardMaterial({
      color: 0xb8d5e9,
      roughness: 0.94,
      metalness: 0.02,
      emissive: 0x0c1b32,
      emissiveIntensity: 0.32,
    });
    const driftSpecs = [
      [-2.8, 0.12, 1.4, 1.4],
      [2.9, 0.1, 1.2, 1.45],
      [0, 0.1, 2.7, 1.2],
      [-4.2, 0.1, 3.1, 1.6],
      [4.5, 0.08, 2.6, 1.5],
    ] as const;
    for (const [x, y, z, scale] of driftSpecs) {
      const drift = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14), driftMaterial);
      drift.scale.set(scale * 1.35, 0.18, scale * 0.82);
      drift.position.set(x, y, z);
      this.scene.add(drift);
    }

    const foliageData = buildFoliage(TREE_FOLIAGE_COUNT);
    this.foliage = createPointCloud({
      ...foliageData,
      map: this.glowTexture,
      opacity: 0.92,
      twinkle: 0.16,
      additive: false,
    });
    this.turntable.add(this.foliage);

    const lightData = buildLights(TREE_LIGHT_COUNT);
    this.lights = createPointCloud({
      ...lightData,
      map: this.glowTexture,
      opacity: 0.98,
      twinkle: 0.86,
      additive: true,
    });
    this.turntable.add(this.lights);

    this.starMesh = createStarMesh(1.05);
    this.starMesh.position.set(0, 5.52, 0);
    this.turntable.add(this.starMesh);
    this.starGlow = createGlowSprite(0xffc857, 2.2, 0.74, this.glowTexture);
    this.starGlow.position.set(0, 5.52, -0.08);
    this.turntable.add(this.starGlow);

    const ribbonMaterial = new THREE.MeshBasicMaterial({
      color: 0xffca66,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    for (let ribbonIndex = 0; ribbonIndex < 2; ribbonIndex += 1) {
      const curvePoints: THREE.Vector3[] = [];
      for (let step = 0; step <= 64; step += 1) {
        const t = step / 64;
        const angle = t * Math.PI * (7.5 + ribbonIndex * 0.8) + ribbonIndex * Math.PI;
        const radius = 2.05 * Math.pow(1 - t, 0.88) + 0.085;
        curvePoints.push(new THREE.Vector3(Math.cos(angle) * radius, 0.54 + t * 4.72, Math.sin(angle) * radius));
      }
      const curve = new THREE.CatmullRomCurve3(curvePoints);
      const ribbon = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 150, ribbonIndex === 0 ? 0.015 : 0.011, 5, false),
        ribbonMaterial,
      );
      this.turntable.add(ribbon);
    }

    const ornamentMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.2,
      metalness: 0.46,
      emissive: 0xffb34a,
      emissiveIntensity: 0.18,
    });
    this.ornaments = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.09, 14, 10),
      ornamentMaterial,
      ORNAMENT_COUNT,
    );
    const ornamentRandom = createRandom(0xc0ffee);
    const ornamentColors = [
      new THREE.Color('#d92f3c'),
      new THREE.Color('#f7c454'),
      new THREE.Color('#e8f5ff'),
      new THREE.Color('#2a9d72'),
    ];
    const matrix = new THREE.Matrix4();
    for (let index = 0; index < ORNAMENT_COUNT; index += 1) {
      const t = ornamentRandom.range(0.03, 0.91);
      const radius = 2.12 * Math.pow(1 - t, 0.88) + 0.03;
      const angle = ornamentRandom.range(0, Math.PI * 2);
      matrix.makeTranslation(
        Math.cos(angle) * radius,
        0.56 + t * 4.58,
        Math.sin(angle) * radius,
      );
      this.ornaments.setMatrixAt(index, matrix);
      this.ornaments.setColorAt(index, ornamentColors[index % ornamentColors.length]!);
    }
    this.ornaments.instanceMatrix.needsUpdate = true;
    if (this.ornaments.instanceColor) this.ornaments.instanceColor.needsUpdate = true;
    this.turntable.add(this.ornaments);

    const giftSpecs = [
      [-1.4, 0.27, 1.35, 0.78, 0.54, 0.62, '#b52335', '#f7d16c', -0.16],
      [-0.55, 0.22, 1.75, 0.62, 0.44, 0.52, '#1f7f62', '#f3e0ad', 0.2],
      [0.58, 0.25, 1.58, 0.86, 0.5, 0.58, '#bd2634', '#ffe2a3', -0.08],
      [1.42, 0.21, 1.23, 0.64, 0.42, 0.54, '#244e86', '#e9b85e', 0.16],
      [1.02, 0.19, 2.12, 0.5, 0.38, 0.46, '#d99c32', '#902337', 0.3],
      [-1.26, 0.18, 2.05, 0.48, 0.36, 0.44, '#f2efe2', '#ba2031', -0.28],
    ] as const;
    for (const [x, y, z, width, height, depth, color, ribbon, rotation] of giftSpecs) {
      const gift = createGift(width, height, depth, color, ribbon);
      gift.position.set(x, y, z);
      gift.rotation.y = rotation;
      this.turntable.add(gift);
    }

    this.scene.add(this.turntable);

    const starData = buildStarfield(STAR_COUNT);
    this.stars = createPointCloud({
      ...starData,
      map: this.glowTexture,
      opacity: 0.9,
      twinkle: 0.72,
      additive: true,
      depthTest: true,
    });
    this.scene.add(this.stars);

    const ambient = new THREE.HemisphereLight(0x7aa1d8, 0x07101b, 1.9);
    const moon = new THREE.DirectionalLight(0x9bb9ff, 2.2);
    moon.position.set(-4, 8, 6);
    const warm = new THREE.PointLight(0xffac5b, 48, 10, 2);
    warm.position.set(0, 2.8, 3.2);
    const red = new THREE.PointLight(0xff4c50, 18, 7, 2);
    red.position.set(-2.3, 1.4, 2.7);
    const teal = new THREE.PointLight(0x4ce1bd, 18, 8, 2);
    teal.position.set(2.4, 2.2, -0.8);
    this.scene.add(ambient, moon, warm, red, teal);

    this.snow = new Snowfall(
      880,
      { xMin: -8, xMax: 8, yMin: 0.1, yMax: 8, zMin: -5, zMax: 4.5 },
      0x5f0a,
      1.05,
    );
    this.scene.add(this.snow.points);

    this.setQuality(context.quality);
    this.setReducedMotion(context.reducedMotion);
    this.resize(innerWidth, innerHeight, rendererPixelRatio(context.renderer));
  }

  update(frame: SceneFrame): void {
    this.elapsed += frame.dt;
    const motionScale = this.reducedMotion ? 0.18 : 1;
    this.pointerSmoothX = damp(this.pointerSmoothX, frame.pointerX, 3.4, frame.dt);
    this.pointerSmoothY = damp(this.pointerSmoothY, frame.pointerY, 3.4, frame.dt);

    if (!this.reducedMotion) this.autoYaw += frame.dt * 0.045;
    this.turntable.rotation.y = this.autoYaw + frame.viewYaw;
    this.turntable.rotation.x = frame.viewPitch * 0.3;

    const portraitBoost = this.camera.aspect < 0.82 ? 1.28 : this.camera.aspect < 1.1 ? 1.1 : 1;
    this.camera.position.x = this.pointerSmoothX * 0.28;
    this.camera.position.y = 2.92 + this.pointerSmoothY * 0.16;
    this.camera.position.z = this.desktopCameraZ * portraitBoost;
    this.camera.lookAt(0, 2.52, 0);

    setPointCloudTime(this.foliage, this.elapsed, this.pixelRatio);
    setPointCloudTime(this.lights, this.elapsed, this.pixelRatio);
    setPointCloudTime(this.stars, this.elapsed * 0.35, this.pixelRatio);
    const pulse = 1 + Math.sin(this.elapsed * 2.1) * (this.reducedMotion ? 0.015 : 0.06);
    this.starMesh.rotation.z = Math.sin(this.elapsed * 0.6) * 0.06;
    this.starMesh.scale.setScalar(pulse);
    this.starGlow.material.opacity = 0.64 + Math.sin(this.elapsed * 2.1) * 0.1;
    this.starGlow.scale.setScalar(2.15 + Math.sin(this.elapsed * 2.1) * 0.16);

    this.snow.update(
      frame.dt * motionScale,
      this.elapsed,
      this.pointerSmoothX * 0.32,
      0.05,
      this.reducedMotion ? 0 : frame.dragging ? 0.18 : 0,
    );
    setPointCloudTime(this.snow.points, this.elapsed, this.pixelRatio);

    this.updateFireworks(frame.dt);
  }

  pulse(ndcX: number, ndcY: number): void {
    const count = Math.max(40, Math.round(150 * QUALITY_PROFILES[this.quality].particleScale));
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const velocities = new Float32Array(count * 3);
    const random = createRandom(Math.round((ndcX + 2) * 10_000 + (ndcY + 2) * 1_000));
    const palette = [
      new THREE.Color('#ffd36a'),
      new THREE.Color('#ff726f'),
      new THREE.Color('#8be8d2'),
      new THREE.Color('#fff4d0'),
    ];
    const originX = clamp(ndcX * 2.7, -1.35, 1.35);
    const originY = clamp(3.25 + ndcY * 1.65, 2.15, 5.6);
    const originZ = 1.15;

    for (let index = 0; index < count; index += 1) {
      const offset = index * 3;
      positions[offset] = originX + random.range(-0.04, 0.04);
      positions[offset + 1] = originY + random.range(-0.04, 0.04);
      positions[offset + 2] = originZ + random.range(-0.04, 0.04);

      const theta = random.range(0, Math.PI * 2);
      const z = random.range(-1, 1);
      const planar = Math.sqrt(Math.max(0, 1 - z * z));
      const speed = random.range(1.5, 4.4);
      velocities[offset] = Math.cos(theta) * planar * speed;
      velocities[offset + 1] = z * speed * 0.8 + random.range(0.3, 0.8);
      velocities[offset + 2] = Math.sin(theta) * planar * speed * 0.55;

      const color = palette[index % palette.length] ?? palette[0]!;
      const bright = random.range(0.8, 1.45);
      colors[offset] = color.r * bright;
      colors[offset + 1] = color.g * bright;
      colors[offset + 2] = color.b * bright;
      sizes[index] = random.range(2.2, 5.4);
    }

    const points = createPointCloud({
      positions,
      colors,
      sizes,
      map: this.glowTexture,
      opacity: 1,
      twinkle: 0.25,
      additive: true,
    });
    points.renderOrder = 10;
    this.scene.add(points);
    this.fireworks.push({
      points,
      velocities,
      age: 0,
      life: random.range(1.8, 2.35),
      gravity: 1.8,
    });
  }

  setQuality(quality: QualityTier): void {
    this.quality = quality;
    const profile = QUALITY_PROFILES[quality];
    this.foliage.geometry.setDrawRange(0, particleCount(TREE_FOLIAGE_COUNT, quality));
    this.lights.geometry.setDrawRange(0, particleCount(TREE_LIGHT_COUNT, quality));
    this.stars.geometry.setDrawRange(0, particleCount(STAR_COUNT, quality));
    this.ornaments.count = Math.max(12, Math.round(ORNAMENT_COUNT * profile.particleScale));
    this.snow.setActiveFraction(profile.particleScale);
    for (const points of [this.foliage, this.lights, this.stars]) {
      if (points.material instanceof THREE.ShaderMaterial) {
        points.material.uniforms.uSizeScale.value = quality === 'low' ? 0.82 : 1;
      }
    }
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.pixelRatio = pixelRatio;
    this.camera.fov = width / Math.max(1, height) < 0.82 ? 46 : 40;
    applyResponsiveCamera(
      this.camera,
      width,
      height,
      { x: 0, y: 2.92, z: this.desktopCameraZ },
      { x: 0, y: 2.52, z: 0 },
    );
  }

  dispose(): void {
    disposeObject(this.scene);
  }

  private updateFireworks(dt: number): void {
    for (let fireworkIndex = this.fireworks.length - 1; fireworkIndex >= 0; fireworkIndex -= 1) {
      const firework = this.fireworks[fireworkIndex]!;
      firework.age += dt;
      const positions = firework.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const positionArray = positions.array as Float32Array;
      const drag = Math.exp(-dt * 0.85);
      for (let index = 0; index < firework.velocities.length / 3; index += 1) {
        const offset = index * 3;
        firework.velocities[offset + 1]! -= firework.gravity * dt;
        positionArray[offset] += firework.velocities[offset]! * dt;
        positionArray[offset + 1] += firework.velocities[offset + 1]! * dt;
        positionArray[offset + 2] += firework.velocities[offset + 2]! * dt;
        firework.velocities[offset]! *= drag;
        firework.velocities[offset + 1]! *= drag;
        firework.velocities[offset + 2]! *= drag;
      }
      positions.needsUpdate = true;

      const remaining = Math.max(0, 1 - firework.age / firework.life);
      if (firework.points.material instanceof THREE.ShaderMaterial) {
        firework.points.material.uniforms.uTime.value = this.elapsed;
        firework.points.material.uniforms.uOpacity.value = Math.pow(remaining, 1.45);
      }
      if (firework.age >= firework.life) {
        this.scene.remove(firework.points);
        firework.points.geometry.dispose();
        (firework.points.material as THREE.Material).dispose();
        this.fireworks.splice(fireworkIndex, 1);
      }
    }
  }
}

function rendererPixelRatio(renderer: THREE.WebGLRenderer): number {
  return Math.min(window.devicePixelRatio, renderer.getPixelRatio() || 1);
}

export const createTreeScene: SceneFactory = (context) => new TreeScene(context);
export default createTreeScene;
