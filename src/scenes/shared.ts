import * as THREE from 'three';
import type { QualityTier } from '../core/types';

export interface SeededRandom {
  next(): number;
  range(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
}

export function createRandom(seed: number): SeededRandom {
  let state = seed >>> 0;
  const next = (): number => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    pick: (items) => items[Math.floor(next() * items.length)] ?? items[0],
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));
}

export function particleCount(base: number, quality: QualityTier): number {
  return Math.max(12, Math.round(base * (quality === 'low' ? 0.45 : quality === 'balanced' ? 0.7 : 1)));
}

export function createGlowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(48, 48, 0, 48, 48, 46);
    gradient.addColorStop(0, inner);
    gradient.addColorStop(0.18, 'rgba(255,255,255,0.95)');
    gradient.addColorStop(0.5, 'rgba(255,255,255,0.28)');
    gradient.addColorStop(1, outer);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 96, 96);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

export function createGlowSprite(
  color: THREE.ColorRepresentation,
  scale: number,
  opacity = 0.7,
  texture?: THREE.Texture,
): THREE.Sprite {
  const map = texture ?? createGlowTexture();
  const material = new THREE.SpriteMaterial({
    map,
    color,
    opacity,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.setScalar(scale);
  return sprite;
}

export interface PointCloudOptions {
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  phases?: Float32Array;
  map: THREE.Texture;
  opacity?: number;
  twinkle?: number;
  additive?: boolean;
  depthTest?: boolean;
}

export function createPointCloud(options: PointCloudOptions): THREE.Points {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(options.positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(options.colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(options.sizes, 1));
  geometry.setAttribute(
    'aPhase',
    new THREE.BufferAttribute(
      options.phases ?? new Float32Array(options.sizes.length).map((_, index) => index * 0.73),
      1,
    ),
  );

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(devicePixelRatio, 2) },
      uOpacity: { value: options.opacity ?? 1 },
      uTwinkle: { value: options.twinkle ?? 0.25 },
      uMap: { value: options.map },
      uSizeScale: { value: 1 },
    },
    vertexShader: `
      attribute float aSize;
      attribute vec3 aColor;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uTwinkle;
      uniform float uSizeScale;
      varying vec3 vColor;
      varying float vGlow;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float twinkle = mix(1.0, 0.62 + 0.38 * sin(uTime * 1.8 + aPhase), uTwinkle);
        gl_PointSize = aSize * uSizeScale * uPixelRatio * (8.0 / max(1.0, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
        vColor = aColor;
        vGlow = twinkle;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying vec3 vColor;
      varying float vGlow;
      void main() {
        float mask = texture2D(uMap, gl_PointCoord).a;
        if (mask < 0.015) discard;
        gl_FragColor = vec4(vColor * vGlow, mask * uOpacity * vGlow);
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: options.depthTest ?? true,
    blending: options.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    toneMapped: false,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

export function setPointCloudTime(points: THREE.Points, elapsed: number, pixelRatio: number): void {
  if (!(points.material instanceof THREE.ShaderMaterial)) return;
  points.material.uniforms.uTime.value = elapsed;
  points.material.uniforms.uPixelRatio.value = pixelRatio;
}

export interface Bounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  zMin: number;
  zMax: number;
}

export class Snowfall {
  readonly points: THREE.Points;
  private readonly positions: Float32Array;
  private readonly speeds: Float32Array;
  private readonly phases: Float32Array;
  private readonly bounds: Bounds;
  private readonly texture: THREE.CanvasTexture;
  private readonly maxCount: number;
  private activeCount: number;

  constructor(
    count: number,
    bounds: Bounds,
    seed: number,
    sizeScale = 1,
    color = 0xdcecff,
  ) {
    this.bounds = bounds;
    this.maxCount = count;
    this.activeCount = count;
    const random = createRandom(seed);
    this.positions = new Float32Array(count * 3);
    this.speeds = new Float32Array(count);
    this.phases = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const tint = new THREE.Color(color);

    for (let index = 0; index < count; index += 1) {
      const offset = index * 3;
      this.positions[offset] = random.range(bounds.xMin, bounds.xMax);
      this.positions[offset + 1] = random.range(bounds.yMin, bounds.yMax);
      this.positions[offset + 2] = random.range(bounds.zMin, bounds.zMax);
      this.speeds[index] = random.range(0.22, 0.72);
      this.phases[index] = random.range(0, Math.PI * 2);
      const brightness = random.range(0.75, 1.2);
      colors[offset] = tint.r * brightness;
      colors[offset + 1] = tint.g * brightness;
      colors[offset + 2] = tint.b * brightness;
      sizes[index] = random.range(1.4, 3.6) * sizeScale;
    }

    this.texture = createGlowTexture();
    this.points = createPointCloud({
      positions: this.positions,
      colors,
      sizes,
      phases: this.phases,
      map: this.texture,
      opacity: 0.76,
      twinkle: 0.12,
      additive: false,
      depthTest: true,
    });
  }

  setActiveFraction(fraction: number): void {
    this.activeCount = Math.max(12, Math.round(this.maxCount * Math.max(0.1, Math.min(1, fraction))));
    this.points.geometry.setDrawRange(0, this.activeCount);
  }

  update(dt: number, elapsed: number, windX = 0, windZ = 0, swirl = 0): void {
    const { xMin, xMax, yMin, yMax, zMin, zMax } = this.bounds;
    const width = xMax - xMin;
    const height = yMax - yMin;

    for (let index = 0; index < this.activeCount; index += 1) {
      const offset = index * 3;
      const phase = this.phases[index] ?? 0;
      const speed = this.speeds[index] ?? 0.4;
      this.positions[offset] += (windX + Math.sin(elapsed * 0.65 + phase) * 0.16 + swirl * Math.cos(phase)) * dt;
      this.positions[offset + 1] -= (speed + swirl * 0.25 * Math.sin(elapsed * 1.9 + phase)) * dt;
      this.positions[offset + 2] += (windZ + Math.cos(elapsed * 0.5 + phase) * 0.09) * dt;

      if (this.positions[offset]! < xMin) this.positions[offset] = xMax - ((xMin - this.positions[offset]!) % width);
      if (this.positions[offset]! > xMax) this.positions[offset] = xMin + ((this.positions[offset]! - xMax) % width);
      if (this.positions[offset + 2]! < zMin) this.positions[offset + 2] = zMax;
      if (this.positions[offset + 2]! > zMax) this.positions[offset + 2] = zMin;
      if (this.positions[offset + 1]! < yMin) this.positions[offset + 1] = yMax - ((yMin - this.positions[offset + 1]!) % height);
    }

    const positionAttribute = this.points.geometry.getAttribute('position');
    positionAttribute.needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
    this.texture.dispose();
  }
}

export function createStarMesh(scale = 1): THREE.Mesh {
  const shape = new THREE.Shape();
  const points = 5;
  const outer = 0.34;
  const inner = 0.15;
  for (let index = 0; index < points * 2; index += 1) {
    const radius = index % 2 === 0 ? outer : inner;
    const angle = Math.PI / 2 + (index * Math.PI) / points;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelSize: 0.025,
    bevelThickness: 0.025,
    bevelSegments: 2,
  });
  geometry.center();
  const material = new THREE.MeshStandardMaterial({
    color: 0xffd36a,
    emissive: 0xffa51f,
    emissiveIntensity: 2.6,
    metalness: 0.32,
    roughness: 0.24,
  });
  const star = new THREE.Mesh(geometry, material);
  star.scale.setScalar(scale);
  return star;
}

export function createGift(
  width: number,
  height: number,
  depth: number,
  boxColor: THREE.ColorRepresentation,
  ribbonColor: THREE.ColorRepresentation,
): THREE.Group {
  const group = new THREE.Group();
  const boxMaterial = new THREE.MeshStandardMaterial({
    color: boxColor,
    roughness: 0.56,
    metalness: 0.08,
  });
  const ribbonMaterial = new THREE.MeshStandardMaterial({
    color: ribbonColor,
    roughness: 0.34,
    metalness: 0.42,
    emissive: ribbonColor,
    emissiveIntensity: 0.12,
  });
  const box = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), boxMaterial);
  group.add(box);

  const ribbonA = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.14, height * 1.025, depth * 1.025),
    ribbonMaterial,
  );
  const ribbonB = new THREE.Mesh(
    new THREE.BoxGeometry(width * 1.025, height * 0.14, depth * 1.025),
    ribbonMaterial,
  );
  group.add(ribbonA, ribbonB);

  const bowLeft = new THREE.Mesh(new THREE.SphereGeometry(width * 0.12, 10, 8), ribbonMaterial);
  const bowRight = bowLeft.clone();
  bowLeft.position.set(-width * 0.11, height * 0.52, 0);
  bowRight.position.set(width * 0.11, height * 0.52, 0);
  bowLeft.scale.set(1.15, 0.7, 0.62);
  bowRight.scale.copy(bowLeft.scale);
  group.add(bowLeft, bowRight);

  return group;
}

export function createPine(
  height: number,
  radius: number,
  foliageColor = 0x0d3b2e,
  snowAmount = 0.52,
): THREE.Group {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.08, radius * 0.12, height * 0.28, 7),
    new THREE.MeshStandardMaterial({ color: 0x3d241c, roughness: 0.88 }),
  );
  trunk.position.y = height * 0.14;
  group.add(trunk);

  const foliageMaterial = new THREE.MeshStandardMaterial({
    color: foliageColor,
    roughness: 0.92,
  });
  const snowMaterial = new THREE.MeshStandardMaterial({
    color: 0xe9f5ff,
    roughness: 0.9,
    emissive: 0x14243a,
    emissiveIntensity: 0.18,
  });

  for (let tier = 0; tier < 3; tier += 1) {
    const progress = tier / 2;
    const tierHeight = height * 0.48;
    const tierRadius = radius * (1 - progress * 0.42);
    const tierY = height * (0.34 + progress * 0.28);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(tierRadius, tierHeight, 11), foliageMaterial);
    cone.position.y = tierY;
    group.add(cone);

    if (snowAmount > 0) {
      const snowRadius = tierRadius * (0.54 + snowAmount * 0.16);
      const snowCone = new THREE.Mesh(
        new THREE.ConeGeometry(snowRadius, tierHeight * 0.36, 11),
        snowMaterial,
      );
      snowCone.position.y = tierY + tierHeight * 0.31;
      group.add(snowCone);
    }
  }

  return group;
}

export function createDecoratedPine(
  height: number,
  radius: number,
  lightScale = 1,
): THREE.Group {
  const group = createPine(height, radius, 0x0c4a35, 0.25);
  const lights: THREE.Mesh[] = [];
  const colors = [0xffd36a, 0xff5a5f, 0x54e4be, 0xffe7ad];
  const random = createRandom(Math.round(height * 1000 + radius * 100));
  const lightMaterialCache = new Map<number, THREE.MeshStandardMaterial>();

  for (let index = 0; index < 14; index += 1) {
    const y = random.range(height * 0.27, height * 0.82);
    const localRadius = radius * (1 - (y - height * 0.25) / (height * 0.75)) * 0.86;
    const angle = random.range(0, Math.PI * 2);
    const color = colors[index % colors.length] ?? 0xffd36a;
    let material = lightMaterialCache.get(color);
    if (!material) {
      material = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 2.2,
        roughness: 0.25,
      });
      lightMaterialCache.set(color, material);
    }
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.045 * lightScale, 8, 6), material);
    light.position.set(Math.cos(angle) * localRadius, y, Math.sin(angle) * localRadius + radius * 0.2);
    group.add(light);
    lights.push(light);
  }

  const star = createStarMesh(Math.max(0.35, height * 0.11));
  star.position.set(0, height * 1.03, 0);
  group.add(star);
  return group;
}

export function createCanvasLabel(
  text: string,
  width = 1024,
  height = 192,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context) {
    context.clearRect(0, 0, width, height);
    const gradient = context.createLinearGradient(0, 0, width, 0);
    gradient.addColorStop(0, '#8c6422');
    gradient.addColorStop(0.22, '#ffe4a0');
    gradient.addColorStop(0.5, '#fff4cf');
    gradient.addColorStop(0.78, '#f0bd58');
    gradient.addColorStop(1, '#76511a');
    context.fillStyle = gradient;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = '600 74px Georgia, serif';
    context.shadowColor = 'rgba(255, 204, 96, 0.55)';
    context.shadowBlur = 18;
    context.fillText(text, width / 2, height / 2 + 4);
    context.strokeStyle = 'rgba(255, 235, 177, 0.55)';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(80, height - 28);
    context.lineTo(width - 80, height - 28);
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createMoon(color = 0xf4f2dc): THREE.Group {
  const group = new THREE.Group();
  const haloMap = createGlowTexture();
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloMap,
      color: 0x9bbaff,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  halo.scale.setScalar(5.6);
  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(0.64, 48),
    new THREE.MeshBasicMaterial({ color, toneMapped: false }),
  );
  moon.material.transparent = true;
  moon.material.opacity = 0.96;
  group.add(halo, moon);
  return group;
}

export function createBlobShadow(width: number, depth: number, opacity = 0.4): THREE.Mesh {
  const texture = createGlowTexture('rgba(0,0,0,0.95)', 'rgba(0,0,0,0)');
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    color: 0x000000,
    transparent: true,
    opacity,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  return mesh;
}

export function disposeObject(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Sprite)) return;
    if ('geometry' in object && object.geometry instanceof THREE.BufferGeometry) {
      geometries.add(object.geometry);
    }
    const material = object.material;
    const list = Array.isArray(material) ? material : [material];
    for (const entry of list) {
      materials.add(entry);
      if (entry instanceof THREE.ShaderMaterial) {
        const uniformMap = entry.uniforms.uMap?.value;
        if (uniformMap instanceof THREE.Texture) textures.add(uniformMap);
      }
      for (const key of ['map', 'alphaMap', 'emissiveMap', 'roughnessMap'] as const) {
        const texture = (entry as THREE.Material & Record<string, unknown>)[key];
        if (texture instanceof THREE.Texture) textures.add(texture);
      }
    }
  });

  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
}

export function applyResponsiveCamera(
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  desktop: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number },
): void {
  const aspect = width / Math.max(1, height);
  camera.aspect = aspect;
  const portraitBoost = aspect < 0.82 ? 1.28 : aspect < 1.1 ? 1.1 : 1;
  camera.position.set(desktop.x, desktop.y, desktop.z * portraitBoost);
  camera.lookAt(target.x, target.y, target.z);
  camera.updateProjectionMatrix();
}

export function createBackdrop(
  topColor: string,
  bottomColor: string,
  glowColor: string,
  glowX = 0.5,
  glowY = 0.42,
): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color(topColor) },
      uBottom: { value: new THREE.Color(bottomColor) },
      uGlow: { value: new THREE.Color(glowColor) },
      uGlowPos: { value: new THREE.Vector2(glowX, glowY) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uBottom;
      uniform vec3 uGlow;
      uniform vec2 uGlowPos;
      varying vec2 vUv;
      void main() {
        float heightMix = smoothstep(0.05, 0.95, vUv.y);
        vec3 base = mix(uBottom, uTop, heightMix);
        vec2 delta = (vUv - uGlowPos) * vec2(1.0, 1.45);
        float glow = exp(-dot(delta, delta) * 7.5);
        vec3 color = base + uGlow * glow * 0.22;
        float vignette = 1.0 - smoothstep(0.28, 0.82, distance(vUv, vec2(0.5)));
        color *= mix(0.72, 1.0, vignette);
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }
    `,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(62, 34), material);
  mesh.position.z = -18;
  mesh.renderOrder = -100;
  return mesh;
}
