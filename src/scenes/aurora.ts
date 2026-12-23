import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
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
  createBlobShadow,
  createGift,
  createGlowSprite,
  createGlowTexture,
  createMoon,
  createPine,
  createPointCloud,
  createRandom,
  createStarMesh,
  damp,
  disposeObject,
  particleCount,
  setPointCloudTime,
} from './shared';

interface Ripple {
  mesh: THREE.Mesh;
  age: number;
  life: number;
}

interface TreeParticleData {
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  phases: Float32Array;
}

const TREE_FOLIAGE_COUNT = 5_200;
const TREE_LIGHT_COUNT = 560;
const STAR_COUNT = 1_250;
const PERIMETER_LIGHT_COUNT = 150;
const ORNAMENT_COUNT = 28;

function buildTreeFoliage(count: number): TreeParticleData {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const random = createRandom(0xaa7711);
  const dark = new THREE.Color('#07392f');
  const mid = new THREE.Color('#167c5c');
  const light = new THREE.Color('#5ad4a6');
  const color = new THREE.Color();

  for (let index = 0; index < count; index += 1) {
    const t = (index + random.next()) / count;
    const offset = index * 3;
    const radius = 1.43 * Math.pow(1 - t, 0.86) * (0.72 + random.next() * 0.3);
    const angle = index * 2.399963 + t * 7.4 + random.range(-0.1, 0.1);
    positions[offset] = Math.cos(angle) * radius;
    positions[offset + 1] = 0.47 + t * 3.42 + random.range(-0.08, 0.08);
    positions[offset + 2] = Math.sin(angle) * radius;
    color.copy(dark).lerp(mid, random.next()).lerp(light, random.next() * 0.42);
    const brightness = random.range(0.72, 1.16);
    colors[offset] = color.r * brightness;
    colors[offset + 1] = color.g * brightness;
    colors[offset + 2] = color.b * brightness;
    sizes[index] = random.range(1.7, 3.35);
    phases[index] = random.range(0, Math.PI * 2);
  }
  return { positions, colors, sizes, phases };
}

function buildTreeLights(count: number): TreeParticleData {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const random = createRandom(0x1a5f02);
  const palette = [
    new THREE.Color('#ffd16c'),
    new THREE.Color('#ff716a'),
    new THREE.Color('#fff0ba'),
    new THREE.Color('#85e7ce'),
  ];

  for (let index = 0; index < count; index += 1) {
    const t = Math.pow(random.next(), 0.8);
    const offset = index * 3;
    const radius = 1.46 * Math.pow(1 - t, 0.86) + 0.035;
    const angle = index * 4.799926 + random.range(-0.3, 0.3);
    positions[offset] = Math.cos(angle) * radius;
    positions[offset + 1] = 0.55 + t * 3.3;
    positions[offset + 2] = Math.sin(angle) * radius;
    const color = palette[index % palette.length] ?? palette[0]!;
    colors[offset] = color.r;
    colors[offset + 1] = color.g;
    colors[offset + 2] = color.b;
    sizes[index] = random.range(2.8, 5.1);
    phases[index] = random.range(0, Math.PI * 2);
  }
  return { positions, colors, sizes, phases };
}

function buildStarfield(count: number): TreeParticleData {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const random = createRandom(0x90909);

  for (let index = 0; index < count; index += 1) {
    const offset = index * 3;
    positions[offset] = random.range(-16, 16);
    positions[offset + 1] = random.range(1.4, 11);
    positions[offset + 2] = random.range(-12, -7);
    const blue = random.next() > 0.55;
    colors[offset] = blue ? 0.72 : 1;
    colors[offset + 1] = blue ? 0.85 : 0.88;
    colors[offset + 2] = 1;
    sizes[index] = random.range(0.75, 2.7);
    phases[index] = random.range(0, Math.PI * 2);
  }
  return { positions, colors, sizes, phases };
}

function buildPerimeterLights(count: number): TreeParticleData {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const random = createRandom(0x3a2c11);
  const palette = [
    new THREE.Color('#ffd36b'),
    new THREE.Color('#ff6e6e'),
    new THREE.Color('#6ce6c7'),
  ];
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2;
    const radius = 2.08 + random.range(-0.04, 0.04);
    const offset = index * 3;
    positions[offset] = Math.cos(angle) * radius;
    positions[offset + 1] = 0.43 + Math.sin(angle * 9) * 0.025;
    positions[offset + 2] = Math.sin(angle) * radius;
    const color = palette[index % palette.length] ?? palette[0]!;
    colors[offset] = color.r;
    colors[offset + 1] = color.g;
    colors[offset + 2] = color.b;
    sizes[index] = random.range(2.4, 4.1);
    phases[index] = random.range(0, Math.PI * 2);
  }
  return { positions, colors, sizes, phases };
}

function createMountain(
  points: ReadonlyArray<readonly [number, number]>,
  color: THREE.ColorRepresentation,
  z: number,
  opacity = 1,
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-28, -1.5);
  for (const [x, y] of points) shape.lineTo(x, y);
  shape.lineTo(28, -1.5);
  shape.closePath();
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: opacity < 1,
    opacity,
    fog: true,
    depthWrite: true,
  });
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
  mesh.position.z = z;
  return mesh;
}

function createAuroraSky(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2() },
      uIntensity: { value: 1 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec2 uPointer;
      uniform float uIntensity;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float fbm(vec2 p) {
        float value = 0.0;
        float amplitude = 0.55;
        for (int i = 0; i < 4; i++) {
          value += noise(p) * amplitude;
          p = p * 2.03 + 17.4;
          amplitude *= 0.48;
        }
        return value;
      }

      void main() {
        vec2 uv = vUv;
        vec3 sky = mix(vec3(0.018, 0.038, 0.10), vec3(0.006, 0.012, 0.045), smoothstep(0.0, 1.0, uv.y));
        vec2 pointer = uPointer * vec2(0.035, 0.016);
        vec2 p = uv + pointer;
        vec3 color = sky;

        for (int i = 0; i < 4; i++) {
          float fi = float(i);
          float base = 0.49 + fi * 0.07;
          float wave = 0.05 * sin(p.x * (4.8 + fi * 1.4) + uTime * (0.16 + fi * 0.035) + fi * 1.9);
          wave += 0.025 * fbm(vec2(p.x * 7.0 + uTime * 0.05, fi * 2.7));
          float center = base + wave;
          float curtain = smoothstep(0.16, 0.0, abs(p.y - center));
          float folds = 0.38 + 0.62 * pow(0.5 + 0.5 * sin(p.x * (35.0 + fi * 5.0) + fbm(vec2(p.x * 11.0, uTime * 0.09 + fi)) * 5.0 + fi), 3.0);
          float vertical = smoothstep(0.06, 0.2, p.y) * smoothstep(0.95, 0.6, p.y);
          vec3 teal = vec3(0.16, 0.95, 0.73);
          vec3 violet = vec3(0.48, 0.37, 1.0);
          vec3 blue = vec3(0.24, 0.53, 1.0);
          vec3 aurora = mix(teal, violet, smoothstep(0.25, 0.78, p.x + fi * 0.12));
          aurora = mix(aurora, blue, 0.26 * fi);
          color += aurora * curtain * folds * vertical * (0.33 + fi * 0.07) * uIntensity;
        }

        float horizon = exp(-pow((uv.y - 0.34) * 5.5, 2.0));
        color += vec3(0.06, 0.17, 0.26) * horizon * 0.65;
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }
    `,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(44, 24), material);
  sky.position.set(0, 5.6, -14);
  sky.renderOrder = -90;
  return sky;
}

function createSleigh(): THREE.Group {
  const group = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({
    color: 0x7a1822,
    emissive: 0x4e0c14,
    emissiveIntensity: 0.7,
    roughness: 0.5,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xffca63,
    emissive: 0xcf7c16,
    emissiveIntensity: 1.2,
    metalness: 0.45,
    roughness: 0.3,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a1118, roughness: 0.85 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.18, 0.15), red);
  body.position.y = 0.12;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.15), red);
  back.position.set(0.34, 0.25, 0);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.06, 0.17), gold);
  seat.position.set(0.05, 0.24, 0);
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), red);
  sack.scale.set(1.1, 0.9, 0.86);
  sack.position.set(-0.25, 0.3, 0);

  const runnerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.42, -0.04, 0),
    new THREE.Vector3(-0.2, -0.13, 0),
    new THREE.Vector3(0.25, -0.13, 0),
    new THREE.Vector3(0.44, -0.03, 0),
  ]);
  const runner = new THREE.Mesh(new THREE.TubeGeometry(runnerCurve, 20, 0.022, 6, false), gold);
  group.add(body, back, seat, sack, runner);

  for (let index = 0; index < 3; index += 1) {
    const reindeer = new THREE.Group();
    const animalBody = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), dark);
    animalBody.scale.set(1.65, 0.7, 0.65);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.16, 6), dark);
    neck.position.set(0.12, 0.09, 0);
    neck.rotation.z = -0.45;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 6), dark);
    head.position.set(0.2, 0.15, 0);
    const antlerA = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.12, 0.015), gold);
    antlerA.position.set(0.19, 0.25, 0);
    antlerA.rotation.z = -0.3;
    const antlerB = antlerA.clone();
    antlerB.position.x = 0.23;
    antlerB.rotation.z = 0.3;
    reindeer.add(animalBody, neck, head, antlerA, antlerB);
    reindeer.position.set(0.84 + index * 0.38, 0.17 + Math.sin(index * 1.3) * 0.02, 0);
    group.add(reindeer);
  }

  group.scale.setScalar(0.62);
  return group;
}

export class AuroraScene implements SceneInstance {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);

  private readonly sky: THREE.Mesh;
  private readonly turntable = new THREE.Group();
  private readonly reflectionClone: THREE.Group;
  private reflector: Reflector | null = null;
  private readonly lakeOverlay: THREE.Mesh;
  private readonly snow: Snowfall;
  private readonly foliage: THREE.Points;
  private readonly treeLights: THREE.Points;
  private readonly stars: THREE.Points;
  private readonly perimeterLights: THREE.Points;
  private readonly ornaments: THREE.InstancedMesh;
  private readonly starMesh: THREE.Mesh;
  private readonly starGlow: THREE.Sprite;
  private readonly glowTexture: THREE.CanvasTexture;
  private readonly sleigh: THREE.Group;
  private readonly ripples: Ripple[] = [];
  private reducedMotion: boolean;
  private elapsed = 0;
  private pointerSmoothX = 0;
  private pointerSmoothY = 0;
  private autoYaw = 0;
  private pixelRatio = 1;
  private viewportWidth = 1;
  private viewportHeight = 1;

  constructor(context: SceneContext) {
    this.reducedMotion = context.reducedMotion;
    this.scene.background = new THREE.Color('#020611');
    this.scene.fog = new THREE.FogExp2('#071327', 0.018);
    this.glowTexture = createGlowTexture();

    this.sky = createAuroraSky();
    this.scene.add(this.sky);

    const starData = buildStarfield(STAR_COUNT);
    this.stars = createPointCloud({
      ...starData,
      map: this.glowTexture,
      opacity: 0.92,
      twinkle: 0.75,
      additive: true,
      depthTest: true,
    });
    this.scene.add(this.stars);

    const moon = createMoon();
    moon.position.set(5.5, 7.2, -11.5);
    moon.scale.setScalar(0.62);
    this.scene.add(moon);

    this.scene.add(
      createMountain(
        [
          [-18, 0.2], [-14, 1.3], [-11, 0.7], [-8.5, 2.4], [-5.2, 1.25], [-2.5, 2.8],
          [0.8, 1.45], [3.8, 2.55], [6.5, 1.1], [9.4, 2.15], [12.5, 0.75], [16, 1.5], [20, 0.3],
        ],
        0x0c2340,
        -9.6,
      ),
      createMountain(
        [
          [-20, 0.15], [-15, 0.9], [-11.5, 0.35], [-8, 1.55], [-5.6, 0.75], [-2.9, 1.7],
          [0.5, 0.52], [3.1, 1.45], [6.1, 0.62], [9.5, 1.35], [13, 0.48], [17.5, 1.05], [21, 0.2],
        ],
        0x081a30,
        -7.1,
      ),
    );

    const lakeMaterial = new THREE.MeshStandardMaterial({
      color: 0x07162b,
      roughness: 0.16,
      metalness: 0.34,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    this.lakeOverlay = new THREE.Mesh(new THREE.PlaneGeometry(42, 27), lakeMaterial);
    this.lakeOverlay.rotation.x = -Math.PI / 2;
    this.lakeOverlay.position.y = 0.018;
    this.lakeOverlay.renderOrder = 2;
    this.scene.add(this.lakeOverlay);

    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(2.05, 2.34, 0.44, 64, 1),
      new THREE.MeshStandardMaterial({
        color: 0xc5dfeb,
        roughness: 0.9,
        metalness: 0.02,
        emissive: 0x10263f,
        emissiveIntensity: 0.28,
      }),
    );
    island.position.y = 0.22;
    this.turntable.add(island);

    const snowCap = new THREE.Mesh(
      new THREE.SphereGeometry(1.86, 40, 16),
      new THREE.MeshStandardMaterial({ color: 0xe2f1fa, roughness: 0.88 }),
    );
    snowCap.scale.y = 0.09;
    snowCap.position.set(0, 0.42, 0);
    this.turntable.add(snowCap);
    this.turntable.add(createBlobShadow(4.4, 3.9, 0.48));

    const foliageData = buildTreeFoliage(TREE_FOLIAGE_COUNT);
    this.foliage = createPointCloud({
      ...foliageData,
      map: this.glowTexture,
      opacity: 0.94,
      twinkle: 0.17,
      additive: false,
    });
    this.turntable.add(this.foliage);

    const lightData = buildTreeLights(TREE_LIGHT_COUNT);
    this.treeLights = createPointCloud({
      ...lightData,
      map: this.glowTexture,
      opacity: 1,
      twinkle: 0.88,
      additive: true,
    });
    this.turntable.add(this.treeLights);

    this.starMesh = createStarMesh(0.72);
    this.starMesh.position.set(0, 4.22, 0);
    this.turntable.add(this.starMesh);
    this.starGlow = createGlowSprite(0xffcb67, 1.8, 0.72, this.glowTexture);
    this.starGlow.position.set(0, 4.22, -0.05);
    this.turntable.add(this.starGlow);

    const ornamentMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.18,
      metalness: 0.48,
      emissive: 0xffaa42,
      emissiveIntensity: 0.18,
    });
    this.ornaments = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.07, 12, 9),
      ornamentMaterial,
      ORNAMENT_COUNT,
    );
    const random = createRandom(0x3125);
    const colors = [new THREE.Color('#d93945'), new THREE.Color('#ffd36b'), new THREE.Color('#f4f7ff')];
    const matrix = new THREE.Matrix4();
    for (let index = 0; index < ORNAMENT_COUNT; index += 1) {
      const t = random.range(0.04, 0.9);
      const angle = random.range(0, Math.PI * 2);
      const radius = 1.46 * Math.pow(1 - t, 0.86) + 0.03;
      matrix.makeTranslation(Math.cos(angle) * radius, 0.55 + t * 3.1, Math.sin(angle) * radius);
      this.ornaments.setMatrixAt(index, matrix);
      this.ornaments.setColorAt(index, colors[index % colors.length]!);
    }
    this.ornaments.instanceMatrix.needsUpdate = true;
    if (this.ornaments.instanceColor) this.ornaments.instanceColor.needsUpdate = true;
    this.turntable.add(this.ornaments);

    const giftSpecs = [
      [-1.02, 0.59, 0.82, 0.5, 0.36, 0.42, '#ad2634', '#f5d278', -0.18],
      [-0.36, 0.57, 1.16, 0.45, 0.33, 0.39, '#21785e', '#f0e0b3', 0.1],
      [0.65, 0.58, 1.02, 0.58, 0.38, 0.44, '#c32735', '#ffe5a7', -0.08],
      [1.13, 0.54, 0.58, 0.36, 0.27, 0.34, '#315d91', '#e8bd65', 0.28],
    ] as const;
    for (const [x, y, z, width, height, depth, color, ribbon, rotation] of giftSpecs) {
      const gift = createGift(width, height, depth, color, ribbon);
      gift.position.set(x, y, z);
      gift.rotation.y = rotation;
      this.turntable.add(gift);
    }

    const perimeterData = buildPerimeterLights(PERIMETER_LIGHT_COUNT);
    this.perimeterLights = createPointCloud({
      ...perimeterData,
      map: this.glowTexture,
      opacity: 0.96,
      twinkle: 0.85,
      additive: true,
    });
    this.turntable.add(this.perimeterLights);

    const pineSpecs = [
      [-2.68, 0.02, 0.35, 2.15, 0.72],
      [2.7, 0.02, 0.3, 2.4, 0.8],
      [-2.35, 0.02, -1.65, 1.72, 0.63],
      [2.1, 0.02, -1.75, 1.58, 0.58],
      [3.65, 0.01, -0.65, 1.35, 0.5],
    ] as const;
    for (const [x, y, z, height, radius] of pineSpecs) {
      const pine = createPine(height, radius, 0x0b4938, 0.72);
      pine.position.set(x, y, z);
      this.turntable.add(pine);
    }

    this.reflectionClone = this.turntable.clone(true);
    this.reflectionClone.scale.y = -1;
    this.reflectionClone.position.y = -0.02;
    this.reflectionClone.visible = context.quality !== 'high';
    this.scene.add(this.reflectionClone);

    this.scene.add(this.turntable);

    if (context.quality === 'high') this.ensureReflector();

    this.sleigh = createSleigh();
    this.sleigh.position.set(-12, 6.2, -5.4);
    this.scene.add(this.sleigh);

    const ambient = new THREE.HemisphereLight(0x8db7e6, 0x06101a, 2.2);
    const moonLight = new THREE.DirectionalLight(0x91b8ff, 2.4);
    moonLight.position.set(4, 7, 5);
    const treeWarm = new THREE.PointLight(0xffad5e, 42, 9, 2);
    treeWarm.position.set(0, 2.6, 2.2);
    const lakeTeal = new THREE.PointLight(0x54e1c1, 24, 10, 2);
    lakeTeal.position.set(-3, 1.1, -0.8);
    this.scene.add(ambient, moonLight, treeWarm, lakeTeal);

    this.snow = new Snowfall(
      760,
      { xMin: -9, xMax: 9, yMin: 0.15, yMax: 8.5, zMin: -4.5, zMax: 4.5 },
      0x7a001,
      0.92,
    );
    this.scene.add(this.snow.points);

    this.setQuality(context.quality);
    this.setReducedMotion(context.reducedMotion);
    this.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 1.5));
  }

  update(frame: SceneFrame): void {
    this.elapsed += frame.dt;
    const motionScale = this.reducedMotion ? 0.18 : 1;
    this.pointerSmoothX = damp(this.pointerSmoothX, frame.pointerX, 3.1, frame.dt);
    this.pointerSmoothY = damp(this.pointerSmoothY, frame.pointerY, 3.1, frame.dt);

    if (!this.reducedMotion) this.autoYaw += frame.dt * 0.023;
    this.turntable.rotation.y = this.autoYaw + frame.viewYaw * 0.72;
    this.reflectionClone.rotation.y = this.turntable.rotation.y;

    const aspect = this.camera.aspect;
    const portraitBoost = aspect < 0.82 ? 1.28 : aspect < 1.1 ? 1.1 : 1;
    this.camera.position.x = this.pointerSmoothX * 0.34;
    this.camera.position.y = 3.0 + this.pointerSmoothY * 0.16;
    this.camera.position.z = 10.5 * portraitBoost;
    this.camera.lookAt(0, 2.08, 0);

    if (this.sky.material instanceof THREE.ShaderMaterial) {
      this.sky.material.uniforms.uTime.value = this.elapsed;
      this.sky.material.uniforms.uPointer.value.set(this.pointerSmoothX, this.pointerSmoothY);
      this.sky.material.uniforms.uIntensity.value = this.reducedMotion ? 0.72 : 1;
    }

    setPointCloudTime(this.foliage, this.elapsed, this.pixelRatio);
    setPointCloudTime(this.treeLights, this.elapsed, this.pixelRatio);
    setPointCloudTime(this.perimeterLights, this.elapsed, this.pixelRatio);
    setPointCloudTime(this.stars, this.elapsed * 0.28, this.pixelRatio);
    setPointCloudTime(this.snow.points, this.elapsed, this.pixelRatio);

    this.starGlow.scale.setScalar(1.72 + Math.sin(this.elapsed * 2.2) * 0.13);
    this.starMesh.rotation.z = Math.sin(this.elapsed * 0.5) * 0.05;

    this.snow.update(
      frame.dt * motionScale,
      this.elapsed,
      this.pointerSmoothX * 0.25,
      0.04,
    );

    const cycle = this.elapsed % 27;
    const sleighProgress = cycle / 15;
    this.sleigh.visible = sleighProgress < 1;
    if (sleighProgress < 1) {
      this.sleigh.position.x = -12.5 + sleighProgress * 25;
      this.sleigh.position.y = 6.25 + Math.sin(sleighProgress * Math.PI * 3) * 0.25;
      this.sleigh.rotation.z = Math.sin(sleighProgress * Math.PI * 2) * 0.04;
    }

    this.updateRipples(frame.dt);
  }

  pulse(ndcX: number, ndcY: number): void {
    const material = new THREE.MeshBasicMaterial({
      color: Math.abs(ndcX) > 0.35 ? 0xffd06a : 0x74efd3,
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.21, 64), material);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(clamp(ndcX * 4.3, -5, 5), 0.04, clamp(2.4 - ndcY * 2.5, 0.4, 5.1));
    ring.renderOrder = 6;
    this.scene.add(ring);
    this.ripples.push({ mesh: ring, age: 0, life: 1.9 });
  }

  setQuality(quality: QualityTier): void {
    const profile = QUALITY_PROFILES[quality];
    this.foliage.geometry.setDrawRange(0, particleCount(TREE_FOLIAGE_COUNT, quality));
    this.treeLights.geometry.setDrawRange(0, particleCount(TREE_LIGHT_COUNT, quality));
    this.perimeterLights.geometry.setDrawRange(0, particleCount(PERIMETER_LIGHT_COUNT, quality));
    this.stars.geometry.setDrawRange(0, particleCount(STAR_COUNT, quality));
    this.ornaments.count = Math.max(10, Math.round(ORNAMENT_COUNT * profile.particleScale));
    this.snow.setActiveFraction(profile.particleScale);

    if (quality === 'high') {
      this.ensureReflector();
      this.reflectionClone.visible = false;
    } else {
      if (this.reflector) this.reflector.visible = false;
      this.reflectionClone.visible = true;
    }
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.viewportWidth = width;
    this.viewportHeight = height;
    this.pixelRatio = pixelRatio;
    this.camera.fov = width / Math.max(1, height) < 0.82 ? 48 : 42;
    applyResponsiveCamera(
      this.camera,
      width,
      height,
      { x: 0, y: 3.0, z: 10.5 },
      { x: 0, y: 2.08, z: 0 },
    );
    if (this.reflector) {
      const widthPx = Math.max(512, Math.min(1280, Math.round(width * pixelRatio * 0.7)));
      const heightPx = Math.max(384, Math.min(1024, Math.round(height * pixelRatio * 0.7)));
      this.reflector.getRenderTarget().setSize(widthPx, heightPx);
    }
  }

  dispose(): void {
    this.reflector?.dispose();
    disposeObject(this.scene);
  }

  private ensureReflector(): void {
    if (this.reflector) {
      this.reflector.visible = true;
      return;
    }
    const reflector = new Reflector(new THREE.PlaneGeometry(42, 27), {
      clipBias: 0.003,
      textureWidth: Math.max(512, Math.round(this.viewportWidth * this.pixelRatio * 0.7)),
      textureHeight: Math.max(384, Math.round(this.viewportHeight * this.pixelRatio * 0.7)),
      color: 0x1a3048,
      multisample: 0,
    });
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.y = 0.002;
    reflector.renderOrder = 1;
    this.scene.add(reflector);
    this.reflector = reflector;
    (this.lakeOverlay.material as THREE.MeshStandardMaterial).color.set(0x0a1e37);
    (this.lakeOverlay.material as THREE.MeshStandardMaterial).opacity = 0.23;
  }

  private updateRipples(dt: number): void {
    for (let index = this.ripples.length - 1; index >= 0; index -= 1) {
      const ripple = this.ripples[index]!;
      ripple.age += dt;
      const progress = ripple.age / ripple.life;
      const scale = 1 + progress * 8.5;
      ripple.mesh.scale.setScalar(scale);
      const material = ripple.mesh.material as THREE.MeshBasicMaterial;
      material.opacity = Math.pow(1 - Math.min(1, progress), 1.5) * 0.82;
      if (progress >= 1) {
        this.scene.remove(ripple.mesh);
        ripple.mesh.geometry.dispose();
        material.dispose();
        this.ripples.splice(index, 1);
      }
    }
  }
}

export const createAuroraScene: SceneFactory = (context) => new AuroraScene(context);
export default createAuroraScene;
