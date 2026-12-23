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
  applyResponsiveCamera,
  clamp,
  createBackdrop,
  createCanvasLabel,
  createDecoratedPine,
  createGift,
  createGlowSprite,
  createGlowTexture,
  createPointCloud,
  createRandom,
  damp,
  disposeObject,
  particleCount,
  setPointCloudTime,
} from './shared';

const GLOBE_RADIUS = 1.9;
const GLOBE_CENTER_Y = 3.45;
const SNOW_COUNT = 1_050;
const BOKEH_COUNT = 190;
const DUST_COUNT = 120;

class GlobeSnow {
  readonly points: THREE.Points;
  private readonly positions: Float32Array;
  private readonly angles: Float32Array;
  private readonly radii: Float32Array;
  private readonly heights: Float32Array;
  private readonly speeds: Float32Array;
  private readonly maxCount: number;
  private activeCount: number;

  constructor(count: number, texture: THREE.Texture) {
    this.maxCount = count;
    this.activeCount = count;
    this.positions = new Float32Array(count * 3);
    this.angles = new Float32Array(count);
    this.radii = new Float32Array(count);
    this.heights = new Float32Array(count);
    this.speeds = new Float32Array(count);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const random = createRandom(0x6010be);
    const tint = new THREE.Color('#e4f3ff');

    for (let index = 0; index < count; index += 1) {
      this.angles[index] = random.range(0, Math.PI * 2);
      this.radii[index] = Math.sqrt(random.next()) * 0.94;
      this.heights[index] = random.range(-1.62, 1.3);
      this.speeds[index] = random.range(0.1, 0.33);
      const offset = index * 3;
      const brightness = random.range(0.76, 1.18);
      colors[offset] = tint.r * brightness;
      colors[offset + 1] = tint.g * brightness;
      colors[offset + 2] = tint.b * brightness;
      sizes[index] = random.range(1.25, 3.25);
      phases[index] = random.range(0, Math.PI * 2);
    }

    this.points = createPointCloud({
      positions: this.positions,
      colors,
      sizes,
      phases,
      map: texture,
      opacity: 0.84,
      twinkle: 0.18,
      additive: false,
    });
    this.points.renderOrder = 3;
    this.update(0, 0, 0, 1);
  }

  setActiveFraction(fraction: number): void {
    this.activeCount = Math.max(30, Math.round(this.maxCount * fraction));
    this.points.geometry.setDrawRange(0, this.activeCount);
  }

  update(dt: number, elapsed: number, swirl: number, motionScale: number): void {
    const safeRadius = GLOBE_RADIUS * 0.91;
    for (let index = 0; index < this.activeCount; index += 1) {
      const offset = index * 3;
      let y = (this.heights[index] ?? 0) - (this.speeds[index] ?? 0.2) * dt * motionScale;
      if (y < -1.64) y = 1.32;
      this.heights[index] = y;
      this.angles[index]! += dt * (0.055 * motionScale + swirl * (0.68 + (this.speeds[index] ?? 0.2))) * (0.55 + (this.speeds[index] ?? 0.2) * 1.5);
      const verticalRadius = Math.sqrt(Math.max(0.02, safeRadius * safeRadius - y * y));
      const radius = (this.radii[index] ?? 0.5) * verticalRadius;
      const angle = this.angles[index] ?? 0;
      this.positions[offset] = Math.cos(angle) * radius + Math.sin(elapsed * 0.4 + index * 0.13) * 0.025;
      this.positions[offset + 1] = y;
      this.positions[offset + 2] = Math.sin(angle) * radius + Math.cos(elapsed * 0.34 + index * 0.17) * 0.022;
    }
    const positionAttribute = this.points.geometry.getAttribute('position');
    positionAttribute.needsUpdate = true;
  }
}

function buildBokeh(count: number): {
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  phases: Float32Array;
} {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const random = createRandom(0xb0cee);
  const palette = [
    new THREE.Color('#f6c271'),
    new THREE.Color('#f08c8f'),
    new THREE.Color('#7fa4ef'),
    new THREE.Color('#fff1cc'),
  ];

  for (let index = 0; index < count; index += 1) {
    const offset = index * 3;
    const side = random.next() > 0.5 ? 1 : -1;
    positions[offset] = side * random.range(2.8, 10.5);
    positions[offset + 1] = random.range(0.8, 8.3);
    positions[offset + 2] = random.range(-10, -3.8);
    const color = palette[index % palette.length] ?? palette[0]!;
    const brightness = random.range(0.45, 0.95);
    colors[offset] = color.r * brightness;
    colors[offset + 1] = color.g * brightness;
    colors[offset + 2] = color.b * brightness;
    sizes[index] = random.range(4.5, 11.5);
    phases[index] = random.range(0, Math.PI * 2);
  }
  return { positions, colors, sizes, phases };
}

function buildDust(count: number): {
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  phases: Float32Array;
} {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const random = createRandom(0xd057);
  for (let index = 0; index < count; index += 1) {
    const offset = index * 3;
    const angle = random.range(0, Math.PI * 2);
    const radius = random.range(2.3, 5.7);
    positions[offset] = Math.cos(angle) * radius;
    positions[offset + 1] = random.range(0.5, 6.1);
    positions[offset + 2] = Math.sin(angle) * radius * 0.55 - 0.5;
    const warm = random.next() > 0.35;
    colors[offset] = warm ? 1 : 0.62;
    colors[offset + 1] = warm ? 0.79 : 0.78;
    colors[offset + 2] = warm ? 0.45 : 1;
    sizes[index] = random.range(1.1, 3.4);
    phases[index] = random.range(0, Math.PI * 2);
  }
  return { positions, colors, sizes, phases };
}

function createMiniCottage(): THREE.Group {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b3b28, roughness: 0.78 });
  const roofMaterial = new THREE.MeshStandardMaterial({ color: 0xa32632, roughness: 0.7 });
  const snow = new THREE.MeshStandardMaterial({ color: 0xf1f7fc, roughness: 0.9 });
  const warm = new THREE.MeshStandardMaterial({
    color: 0xffd27e,
    emissive: 0xff9c3b,
    emissiveIntensity: 2.8,
    roughness: 0.35,
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.48, 0.56), wood);
  base.position.y = 0.24;
  const roofLeft = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.09, 0.68), roofMaterial);
  roofLeft.position.set(-0.2, 0.57, 0);
  roofLeft.rotation.z = 0.72;
  const roofRight = roofLeft.clone();
  roofRight.position.x = 0.2;
  roofRight.rotation.z = -0.72;
  const snowLeft = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.065, 0.7), snow);
  snowLeft.position.set(-0.2, 0.64, 0.015);
  snowLeft.rotation.z = 0.72;
  const snowRight = snowLeft.clone();
  snowRight.position.x = 0.2;
  snowRight.rotation.z = -0.72;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.26, 0.03), roofMaterial);
  door.position.set(-0.14, 0.16, 0.292);
  const windowPane = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.15, 0.035), warm);
  windowPane.position.set(0.17, 0.28, 0.292);
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.35, 0.1), snow);
  chimney.position.set(0.2, 0.78, -0.12);
  group.add(base, roofLeft, roofRight, snowLeft, snowRight, door, windowPane, chimney);
  return group;
}

function createMiniSleigh(): THREE.Group {
  const group = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({
    color: 0xb32633,
    emissive: 0x5c1018,
    emissiveIntensity: 0.8,
    roughness: 0.45,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xf4c562,
    emissive: 0xa86b13,
    emissiveIntensity: 1,
    metalness: 0.42,
    roughness: 0.25,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.12), red);
  body.position.y = 0.15;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.22, 0.12), red);
  back.position.set(0.2, 0.28, 0);
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.12, 9, 7), red);
  sack.position.set(-0.14, 0.3, 0);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.28, -0.01, 0),
    new THREE.Vector3(-0.1, -0.09, 0),
    new THREE.Vector3(0.17, -0.09, 0),
    new THREE.Vector3(0.29, 0, 0),
  ]);
  const runner = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.018, 6, false), gold);
  group.add(body, back, sack, runner);

  for (let index = 0; index < 2; index += 1) {
    const deer = new THREE.Group();
    const deerMaterial = new THREE.MeshStandardMaterial({ color: 0x6b4631, roughness: 0.85 });
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), deerMaterial);
    torso.scale.set(1.7, 0.65, 0.7);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.13, 6), deerMaterial);
    neck.position.set(0.09, 0.08, 0);
    neck.rotation.z = -0.4;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.045, 7, 6), deerMaterial);
    head.position.set(0.15, 0.14, 0);
    deer.add(torso, neck, head);
    deer.position.set(0.55 + index * 0.28, 0.17 + Math.sin(index) * 0.03, 0);
    group.add(deer);
  }
  return group;
}

export class GlobeScene implements SceneInstance {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);

  private readonly globePivot = new THREE.Group();
  private readonly globeMaterial: THREE.MeshPhysicalMaterial;
  private readonly globeSnow: GlobeSnow;
  private readonly bokeh: THREE.Points;
  private readonly dust: THREE.Points;
  private readonly glowTexture: THREE.CanvasTexture;
  private readonly snowHighlightA: THREE.Sprite;
  private readonly snowHighlightB: THREE.Sprite;
  private readonly starGlow: THREE.Sprite;
  private readonly ringPulses: Array<{ mesh: THREE.Mesh; age: number; life: number }> = [];
  private reducedMotion: boolean;
  private elapsed = 0;
  private pointerSmoothX = 0;
  private pointerSmoothY = 0;
  private swirl = 0;
  private pixelRatio = 1;

  constructor(context: SceneContext) {
    this.reducedMotion = context.reducedMotion;
    this.scene.background = new THREE.Color('#030307');
    this.scene.fog = new THREE.FogExp2('#080812', 0.02);
    this.scene.environment = context.envMap;
    this.glowTexture = createGlowTexture();

    this.scene.add(createBackdrop('#111425', '#020204', '#633452', 0.5, 0.55));

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(44, 32),
      new THREE.MeshStandardMaterial({
        color: 0x080810,
        roughness: 0.23,
        metalness: 0.68,
        envMapIntensity: 0.78,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    this.scene.add(floor);

    const floorGlowMaterial = new THREE.MeshBasicMaterial({
      map: this.glowTexture,
      color: 0xf1ae55,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 6.2), floorGlowMaterial);
    floorGlow.rotation.x = -Math.PI / 2;
    floorGlow.position.set(0, 0.015, 0.2);
    this.scene.add(floorGlow);

    const bokehData = buildBokeh(BOKEH_COUNT);
    this.bokeh = createPointCloud({
      ...bokehData,
      map: this.glowTexture,
      opacity: 0.46,
      twinkle: 0.62,
      additive: true,
      depthTest: true,
    });
    this.scene.add(this.bokeh);

    const dustData = buildDust(DUST_COUNT);
    this.dust = createPointCloud({
      ...dustData,
      map: this.glowTexture,
      opacity: 0.62,
      twinkle: 0.76,
      additive: true,
    });
    this.scene.add(this.dust);

    const obsidian = new THREE.MeshStandardMaterial({
      color: 0x15131d,
      roughness: 0.22,
      metalness: 0.68,
      envMapIntensity: 0.86,
    });
    const gold = new THREE.MeshStandardMaterial({
      color: 0xc89a43,
      roughness: 0.2,
      metalness: 0.86,
      emissive: 0x4d2b08,
      emissiveIntensity: 0.26,
      envMapIntensity: 1.25,
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.22, 0.72, 64), obsidian);
    base.position.y = 0.72;
    const baseFoot = new THREE.Mesh(new THREE.CylinderGeometry(2.28, 2.38, 0.15, 64), obsidian);
    baseFoot.position.y = 0.36;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.58, 0.38, 48), obsidian);
    neck.position.y = 1.25;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.115, 16, 72), gold);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.47;
    const goldBandTop = new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.045, 12, 72), gold);
    goldBandTop.rotation.x = Math.PI / 2;
    goldBandTop.position.y = 1.09;
    const goldBandBottom = new THREE.Mesh(new THREE.TorusGeometry(2.26, 0.045, 12, 72), gold);
    goldBandBottom.rotation.x = Math.PI / 2;
    goldBandBottom.position.y = 0.42;
    this.scene.add(base, baseFoot, neck, collar, goldBandTop, goldBandBottom);

    const labelTexture = createCanvasLabel('MERRY CHRISTMAS');
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.52),
      new THREE.MeshBasicMaterial({
        map: labelTexture,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    label.position.set(0, 0.78, 2.09);
    label.rotation.x = -0.03;
    this.scene.add(label);

    this.globePivot.position.set(0, GLOBE_CENTER_Y, 0);
    this.scene.add(this.globePivot);

    const glassGeometry = new THREE.SphereGeometry(GLOBE_RADIUS, 64, 44);
    this.globeMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xd8ecff,
      metalness: 0,
      roughness: 0.035,
      transmission: 0.94,
      thickness: 0.8,
      ior: 1.46,
      clearcoat: 1,
      clearcoatRoughness: 0.035,
      transparent: false,
      opacity: 1,
      depthWrite: false,
      envMapIntensity: 1.65,
      side: THREE.FrontSide,
    });
    const glass = new THREE.Mesh(glassGeometry, this.globeMaterial);
    glass.renderOrder = 5;
    this.globePivot.add(glass);

    const globeInner = new THREE.Group();
    this.globePivot.add(globeInner);

    const snowFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.24, 0.18, 56),
      new THREE.MeshStandardMaterial({
        color: 0xe6f1fa,
        roughness: 0.91,
        emissive: 0x1c3048,
        emissiveIntensity: 0.32,
        envMapIntensity: 0.5,
      }),
    );
    snowFloor.position.y = -1.74;
    globeInner.add(snowFloor);

    const snowMound = new THREE.Mesh(
      new THREE.SphereGeometry(1.08, 32, 14),
      new THREE.MeshStandardMaterial({ color: 0xf2f7fb, roughness: 0.9 }),
    );
    snowMound.scale.y = 0.18;
    snowMound.position.y = -1.61;
    globeInner.add(snowMound);

    const tree = createDecoratedPine(1.48, 0.45, 0.55);
    tree.position.set(-0.4, -1.59, -0.12);
    tree.rotation.y = 0.18;
    globeInner.add(tree);

    const cottage = createMiniCottage();
    cottage.position.set(0.66, -1.58, -0.22);
    cottage.rotation.y = -0.12;
    cottage.scale.setScalar(0.94);
    globeInner.add(cottage);

    const cottageGlow = createGlowSprite(0xffb14d, 0.82, 0.42, this.glowTexture);
    cottageGlow.position.set(0.82, -1.13, 0.16);
    globeInner.add(cottageGlow);

    const giftSpecs = [
      [-0.1, -1.47, 0.45, 0.28, 0.2, 0.24, '#c22b3a', '#f8d16d', -0.16],
      [0.23, -1.49, 0.53, 0.22, 0.18, 0.2, '#1b795d', '#f3e1af', 0.2],
      [0.95, -1.47, 0.33, 0.24, 0.19, 0.21, '#ca9a38', '#9e1d2c', -0.05],
    ] as const;
    for (const [x, y, z, width, height, depth, color, ribbon, rotation] of giftSpecs) {
      const gift = createGift(width, height, depth, color, ribbon);
      gift.position.set(x, y, z);
      gift.rotation.y = rotation;
      globeInner.add(gift);
    }

    const miniSnowman = new THREE.Group();
    const snowmanSnow = new THREE.MeshStandardMaterial({ color: 0xf5f8fb, roughness: 0.9 });
    const coal = new THREE.MeshStandardMaterial({ color: 0x16161c, roughness: 0.75 });
    const scarf = new THREE.MeshStandardMaterial({ color: 0xc42b39, roughness: 0.7 });
    const snowBody = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), snowmanSnow);
    snowBody.position.y = 0.15;
    const snowHead = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 9), snowmanSnow);
    snowHead.position.y = 0.39;
    const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.024, 8, 18), scarf);
    scarfRing.rotation.x = Math.PI / 2;
    scarfRing.position.y = 0.3;
    const snowmanHat = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.13, 14), coal);
    snowmanHat.position.y = 0.5;
    const snowmanNose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.08, 7), new THREE.MeshStandardMaterial({ color: 0xee8433 }));
    snowmanNose.rotation.x = Math.PI / 2;
    snowmanNose.position.set(0, 0.39, 0.115);
    miniSnowman.add(snowBody, snowHead, scarfRing, snowmanHat, snowmanNose);
    miniSnowman.position.set(-0.96, -1.58, 0.35);
    miniSnowman.scale.setScalar(0.72);
    globeInner.add(miniSnowman);

    const sleigh = createMiniSleigh();
    sleigh.position.set(0.04, 0.22, 0.32);
    sleigh.rotation.y = -0.15;
    sleigh.scale.setScalar(0.78);
    globeInner.add(sleigh);

    const littleTree = createDecoratedPine(0.76, 0.24, 0.4);
    littleTree.position.set(1.0, -1.59, -0.4);
    globeInner.add(littleTree);

    const lampGroup = new THREE.Group();
    for (const x of [-0.62, 0.18]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.017, 0.36, 6),
        new THREE.MeshStandardMaterial({ color: 0x1d1a20, roughness: 0.6 }),
      );
      post.position.set(x, 0.18, 0.42);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 10, 8),
        new THREE.MeshStandardMaterial({
          color: 0xffd17a,
          emissive: 0xffa33b,
          emissiveIntensity: 2.8,
          roughness: 0.2,
        }),
      );
      bulb.position.set(x, 0.39, 0.42);
      const halo = createGlowSprite(0xffb451, 0.54, 0.52, this.glowTexture);
      halo.position.set(x, 0.39, 0.43);
      lampGroup.add(post, bulb, halo);
    }
    lampGroup.position.y = -1.57;
    globeInner.add(lampGroup);

    this.starGlow = createGlowSprite(0xffcb67, 0.92, 0.74, this.glowTexture);
    this.starGlow.position.set(-0.4, -0.13, -0.08);
    globeInner.add(this.starGlow);

    this.globeSnow = new GlobeSnow(SNOW_COUNT, this.glowTexture);
    this.globeSnow.points.position.set(0, 0, 0);
    this.globePivot.add(this.globeSnow.points);

    this.snowHighlightA = createGlowSprite(0xe5f4ff, 0.9, 0.36, this.glowTexture);
    this.snowHighlightA.position.set(-0.92, 1.04, 1.28);
    this.snowHighlightA.scale.set(0.95, 0.27, 1);
    this.globePivot.add(this.snowHighlightA);
    this.snowHighlightB = createGlowSprite(0xffffff, 0.42, 0.5, this.glowTexture);
    this.snowHighlightB.position.set(0.74, 1.19, 1.23);
    this.snowHighlightB.scale.set(0.38, 0.18, 1);
    this.globePivot.add(this.snowHighlightB);

    const warmInside = new THREE.PointLight(0xffa64e, 17, 4.2, 2);
    warmInside.position.set(0.45, -1.3, 0.45);
    const coolInside = new THREE.PointLight(0x9dccff, 9, 4.5, 2);
    coolInside.position.set(-0.9, 0.45, 0.8);
    this.globePivot.add(warmInside, coolInside);

    const ambient = new THREE.HemisphereLight(0x9cb3e6, 0x0c0a12, 1.75);
    const key = new THREE.SpotLight(0xffe3bd, 95, 18, Math.PI / 5.8, 0.74, 2);
    key.position.set(2.6, 8.3, 6.8);
    key.target.position.set(0, 2.75, 0);
    const rim = new THREE.PointLight(0x7f8eff, 42, 12, 2);
    rim.position.set(-4.2, 4.6, -2.8);
    const warmRim = new THREE.PointLight(0xff9d5a, 34, 10, 2);
    warmRim.position.set(4.6, 2.3, 1.2);
    this.scene.add(ambient, key, key.target, rim, warmRim);

    this.setQuality(context.quality);
    this.setReducedMotion(context.reducedMotion);
    this.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 1.5));
  }

  update(frame: SceneFrame): void {
    this.elapsed += frame.dt;
    const motionScale = this.reducedMotion ? 0.2 : 1;
    this.pointerSmoothX = damp(this.pointerSmoothX, frame.pointerX, 3, frame.dt);
    this.pointerSmoothY = damp(this.pointerSmoothY, frame.pointerY, 3, frame.dt);

    const dragEnergy = (Math.abs(frame.dragDeltaX) + Math.abs(frame.dragDeltaY)) * 3.2;
    this.swirl = clamp(this.swirl + dragEnergy * (this.reducedMotion ? 0.25 : 1), 0, 1.55);
    this.swirl *= Math.exp(-frame.dt * 1.3);

    this.globePivot.rotation.z = damp(
      this.globePivot.rotation.z,
      -frame.viewYaw * 0.82 + Math.sin(this.elapsed * 0.24) * (this.reducedMotion ? 0 : 0.006),
      6,
      frame.dt,
    );
    this.globePivot.rotation.x = damp(
      this.globePivot.rotation.x,
      frame.viewPitch * 0.9 + Math.cos(this.elapsed * 0.2) * (this.reducedMotion ? 0 : 0.004),
      6,
      frame.dt,
    );
    this.globePivot.position.y = GLOBE_CENTER_Y + Math.sin(this.elapsed * 0.75) * (this.reducedMotion ? 0.01 : 0.035);

    const aspect = this.camera.aspect;
    const portraitBoost = aspect < 0.82 ? 1.42 : aspect < 1.1 ? 1.1 : 1;
    this.camera.position.x = this.pointerSmoothX * 0.2;
    this.camera.position.y = 2.92 + this.pointerSmoothY * 0.1;
    this.camera.position.z = 10.8 * portraitBoost;
    this.camera.lookAt(0, 2.62, 0);

    setPointCloudTime(this.bokeh, this.elapsed * 0.2, this.pixelRatio);
    setPointCloudTime(this.dust, this.elapsed * 0.4, this.pixelRatio);
    setPointCloudTime(this.globeSnow.points, this.elapsed, this.pixelRatio);
    this.globeSnow.update(frame.dt * motionScale, this.elapsed, this.swirl * (this.reducedMotion ? 0.3 : 1), motionScale);

    const glowPulse = 0.66 + Math.sin(this.elapsed * 2.1) * 0.08;
    this.starGlow.material.opacity = glowPulse;
    this.starGlow.scale.setScalar(0.88 + Math.sin(this.elapsed * 2.1) * 0.06);
    this.snowHighlightA.material.opacity = 0.31 + Math.sin(this.elapsed * 0.9) * 0.04;
    this.snowHighlightB.material.opacity = 0.42 + Math.sin(this.elapsed * 1.3 + 1) * 0.05;

    this.updateRings(frame.dt);
  }

  pulse(ndcX: number, ndcY: number): void {
    this.swirl = clamp(this.swirl + 1.15 + Math.abs(ndcX) * 0.24 + Math.abs(ndcY) * 0.16, 0, 1.7);
    const material = new THREE.MeshBasicMaterial({
      color: 0xffcf75,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.16, 48), material);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, -1.58, 0);
    this.globePivot.add(ring);
    this.ringPulses.push({ mesh: ring, age: 0, life: 1.55 });
  }

  setQuality(quality: QualityTier): void {
    const profile = QUALITY_PROFILES[quality];
    this.bokeh.geometry.setDrawRange(0, particleCount(BOKEH_COUNT, quality));
    this.dust.geometry.setDrawRange(0, particleCount(DUST_COUNT, quality));
    this.globeSnow.setActiveFraction(profile.particleScale);

    if (quality === 'high') {
      this.globeMaterial.transmission = 0.94;
      this.globeMaterial.transparent = false;
      this.globeMaterial.opacity = 1;
      this.globeMaterial.roughness = 0.035;
      this.globeMaterial.clearcoat = 1;
      this.globeMaterial.envMapIntensity = 1.65;
    } else if (quality === 'balanced') {
      this.globeMaterial.transmission = 0;
      this.globeMaterial.transparent = true;
      this.globeMaterial.opacity = 0.13;
      this.globeMaterial.roughness = 0.075;
      this.globeMaterial.clearcoat = 0.72;
      this.globeMaterial.envMapIntensity = 1;
    } else {
      this.globeMaterial.transmission = 0;
      this.globeMaterial.transparent = true;
      this.globeMaterial.opacity = 0.085;
      this.globeMaterial.roughness = 0.12;
      this.globeMaterial.clearcoat = 0.42;
      this.globeMaterial.envMapIntensity = 0.65;
    }
    this.globeMaterial.needsUpdate = true;
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.pixelRatio = pixelRatio;
    this.camera.fov = width / Math.max(1, height) < 0.82 ? 44 : 38;
    applyResponsiveCamera(
      this.camera,
      width,
      height,
      { x: 0, y: 2.92, z: 10.8 },
      { x: 0, y: 2.62, z: 0 },
    );
  }

  dispose(): void {
    disposeObject(this.scene);
  }

  private updateRings(dt: number): void {
    for (let index = this.ringPulses.length - 1; index >= 0; index -= 1) {
      const pulse = this.ringPulses[index]!;
      pulse.age += dt;
      const progress = pulse.age / pulse.life;
      pulse.mesh.scale.setScalar(1 + progress * 8);
      const material = pulse.mesh.material as THREE.MeshBasicMaterial;
      material.opacity = Math.pow(1 - Math.min(1, progress), 1.4) * 0.62;
      if (progress >= 1) {
        this.globePivot.remove(pulse.mesh);
        pulse.mesh.geometry.dispose();
        material.dispose();
        this.ringPulses.splice(index, 1);
      }
    }
  }
}

export const createGlobeScene: SceneFactory = (context) => new GlobeScene(context);
export default createGlobeScene;
