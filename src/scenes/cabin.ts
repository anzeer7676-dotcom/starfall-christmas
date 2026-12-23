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
  clamp,
  createBackdrop,
  createDecoratedPine,
  createGift,
  createGlowSprite,
  createGlowTexture,
  createMoon,
  createPine,
  createPointCloud,
  createRandom,
  damp,
  disposeObject,
  particleCount,
  setPointCloudTime,
} from './shared';

interface PathLamp {
  group: THREE.Group;
  bulbMaterial: THREE.MeshStandardMaterial;
  glow: THREE.Sprite;
  level: number;
  target: number;
}

interface SmokePuff {
  sprite: THREE.Sprite;
  speed: number;
  phase: number;
  baseX: number;
  baseZ: number;
}

const STAR_COUNT = 1_100;
const STRING_LIGHT_COUNT = 130;

function terrainHeight(x: number, z: number): number {
  const distance = Math.hypot(x * 0.68, z + 0.4);
  const edge = THREE.MathUtils.smoothstep(distance, 3.4, 10.5);
  const rolling = Math.sin(x * 0.45 + 0.7) * 0.09 + Math.cos(z * 0.5 - 0.4) * 0.08;
  const backHill = Math.max(0, -z - 3) * 0.075;
  return edge * (rolling + 0.16) + backHill * edge;
}

function buildStars(count: number): {
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  phases: Float32Array;
} {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const random = createRandom(0xcab1);
  for (let index = 0; index < count; index += 1) {
    const offset = index * 3;
    positions[offset] = random.range(-15, 15);
    positions[offset + 1] = random.range(1.8, 10.5);
    positions[offset + 2] = random.range(-14, -5);
    const warm = random.next() > 0.82;
    colors[offset] = warm ? 1 : 0.69;
    colors[offset + 1] = warm ? 0.8 : 0.84;
    colors[offset + 2] = warm ? 0.5 : 1;
    sizes[index] = random.range(0.7, 2.55);
    phases[index] = random.range(0, Math.PI * 2);
  }
  return { positions, colors, sizes, phases };
}

function buildStringLights(count: number): {
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  phases: Float32Array;
} {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const palette = [
    new THREE.Color('#ffd46f'),
    new THREE.Color('#ff6868'),
    new THREE.Color('#66e0bd'),
    new THREE.Color('#fff1c6'),
  ];
  const random = createRandom(0x11a7c);

  for (let index = 0; index < count; index += 1) {
    const offset = index * 3;
    const x = -2.15 + (index / Math.max(1, count - 1)) * 4.3;
    const roofLine = 3.0 + Math.cos(x * 1.62) * 0.26;
    positions[offset] = x;
    positions[offset + 1] = roofLine + random.range(-0.02, 0.02);
    positions[offset + 2] = 1.76 + Math.sin(index * 0.7) * 0.035;
    const color = palette[index % palette.length] ?? palette[0]!;
    colors[offset] = color.r;
    colors[offset + 1] = color.g;
    colors[offset + 2] = color.b;
    sizes[index] = random.range(2.4, 4.0);
    phases[index] = random.range(0, Math.PI * 2);
  }
  return { positions, colors, sizes, phases };
}

function createWindow(): THREE.Group {
  const group = new THREE.Group();
  const glowTexture = createGlowTexture();
  const glassMaterial = new THREE.MeshStandardMaterial({
    color: 0xffd48a,
    emissive: 0xff9e3d,
    emissiveIntensity: 2.45,
    roughness: 0.38,
    metalness: 0.05,
  });
  const trimMaterial = new THREE.MeshStandardMaterial({
    color: 0x2b1916,
    roughness: 0.78,
  });
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.66, 0.05), glassMaterial);
  glass.position.z = 0.02;
  group.add(glass);

  const top = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.075, 0.12), trimMaterial);
  top.position.set(0, 0.36, 0.05);
  const bottom = top.clone();
  bottom.position.y = -0.36;
  const left = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.72, 0.12), trimMaterial);
  left.position.set(-0.32, 0, 0.05);
  const right = left.clone();
  right.position.x = 0.32;
  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.66, 0.09), trimMaterial);
  mullionV.position.z = 0.065;
  const mullionH = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.045, 0.09), trimMaterial);
  mullionH.position.z = 0.065;
  const glow = createGlowSprite(0xffa64a, 1.55, 0.22, glowTexture);
  glow.position.z = 0.16;
  group.add(top, bottom, left, right, mullionV, mullionH, glow);
  return group;
}

function createWreath(): THREE.Group {
  const group = new THREE.Group();
  const green = new THREE.MeshStandardMaterial({
    color: 0x0d573b,
    roughness: 0.86,
    emissive: 0x092b1e,
    emissiveIntensity: 0.35,
  });
  const red = new THREE.MeshStandardMaterial({
    color: 0xd52f3e,
    roughness: 0.38,
    emissive: 0x7c1421,
    emissiveIntensity: 0.7,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xffcb67,
    roughness: 0.3,
    metalness: 0.35,
    emissive: 0xb57015,
    emissiveIntensity: 0.75,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.07, 12, 36), green);
  group.add(ring);

  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * Math.PI * 2;
    const berry = new THREE.Mesh(new THREE.SphereGeometry(0.038, 9, 7), red);
    berry.position.set(Math.cos(angle) * 0.27, Math.sin(angle) * 0.27, 0.075);
    group.add(berry);
    if (index % 2 === 0) {
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), gold);
      light.position.set(Math.cos(angle + 0.35) * 0.31, Math.sin(angle + 0.35) * 0.31, 0.08);
      group.add(light);
    }
  }
  const bowLeft = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), red);
  bowLeft.scale.set(1.35, 0.62, 0.5);
  bowLeft.position.set(-0.11, -0.33, 0.09);
  const bowRight = bowLeft.clone();
  bowRight.position.x = 0.11;
  group.add(bowLeft, bowRight);
  return group;
}

function createSnowman(): THREE.Group {
  const group = new THREE.Group();
  const snow = new THREE.MeshStandardMaterial({
    color: 0xf0f6fb,
    roughness: 0.92,
    emissive: 0x1b2a3b,
    emissiveIntensity: 0.18,
  });
  const coal = new THREE.MeshStandardMaterial({ color: 0x10131a, roughness: 0.7 });
  const scarf = new THREE.MeshStandardMaterial({ color: 0xb3212f, roughness: 0.72 });
  const carrot = new THREE.MeshStandardMaterial({ color: 0xf38b32, roughness: 0.68 });

  const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 15), snow);
  bottom.position.y = 0.5;
  bottom.scale.set(1, 0.92, 1);
  const middle = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 13), snow);
  middle.position.y = 1.17;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 18, 13), snow);
  head.position.y = 1.68;
  group.add(bottom, middle, head);

  for (const eyeX of [-0.095, 0.095]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), coal);
    eye.position.set(eyeX, 1.73, 0.245);
    group.add(eye);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.24, 10), carrot);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.67, 0.36);
  group.add(nose);
  for (const buttonY of [1.03, 1.2, 1.36]) {
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), coal);
    button.position.set(0, buttonY, 0.34);
    group.add(button);
  }
  const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.055, 9, 24), scarf);
  scarfRing.rotation.x = Math.PI / 2;
  scarfRing.position.y = 1.46;
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.58, 0.055), scarf);
  scarfTail.position.set(0.22, 1.15, 0.23);
  scarfTail.rotation.z = -0.2;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 24), coal);
  brim.position.y = 1.9;
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.36, 20), coal);
  hat.position.y = 2.1;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.07, 22), scarf);
  band.position.y = 1.95;
  group.add(scarfRing, scarfTail, brim, hat, band);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.025, 1.0, 6), coal);
    arm.rotation.z = side * 1.07;
    arm.position.set(side * 0.56, 1.18, 0);
    group.add(arm);
  }
  return group;
}

function createPathLamp(): THREE.Group {
  const group = new THREE.Group();
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.05, 0.62, 8),
    new THREE.MeshStandardMaterial({ color: 0x272020, roughness: 0.82 }),
  );
  post.position.y = 0.31;
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.14, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: 0x2d2422, roughness: 0.88 }),
  );
  base.position.y = 0.04;
  group.add(post, base);
  return group;
}

export class CabinScene implements SceneInstance {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);

  private readonly snow: Snowfall;
  private readonly stars: THREE.Points;
  private readonly stringLights: THREE.Points;
  private readonly glowTexture: THREE.CanvasTexture;
  private readonly windowMaterials: THREE.MeshStandardMaterial[] = [];
  private readonly pathLamps: PathLamp[] = [];
  private readonly smoke: SmokePuff[] = [];
  private readonly smokeSprites: THREE.Sprite[] = [];
  private readonly ripples: Array<{ mesh: THREE.Mesh; age: number; life: number }> = [];
  private reducedMotion: boolean;
  private elapsed = 0;
  private pointerSmoothX = 0;
  private pointerSmoothY = 0;
  private cameraZ = 12.4;
  private pixelRatio = 1;
  private litPathCount = 1;

  constructor(context: SceneContext) {
    this.reducedMotion = context.reducedMotion;
    this.scene.background = new THREE.Color('#040812');
    this.scene.fog = new THREE.FogExp2('#081326', 0.017);
    this.glowTexture = createGlowTexture();

    this.scene.add(createBackdrop('#08172d', '#02040b', '#57708f', 0.7, 0.42));
    const moon = createMoon();
    moon.position.set(-5.2, 7.1, -12.2);
    moon.scale.setScalar(0.66);
    this.scene.add(moon);

    const starData = buildStars(STAR_COUNT);
    this.stars = createPointCloud({
      ...starData,
      map: this.glowTexture,
      opacity: 0.92,
      twinkle: 0.75,
      additive: true,
      depthTest: true,
    });
    this.scene.add(this.stars);

    const terrainGeometry = new THREE.PlaneGeometry(34, 27, 72, 56);
    terrainGeometry.rotateX(-Math.PI / 2);
    const terrainPositions = terrainGeometry.getAttribute('position') as THREE.BufferAttribute;
    for (let index = 0; index < terrainPositions.count; index += 1) {
      const x = terrainPositions.getX(index);
      const z = terrainPositions.getZ(index);
      terrainPositions.setY(index, terrainHeight(x, z));
    }
    terrainPositions.needsUpdate = true;
    terrainGeometry.computeVertexNormals();
    const terrain = new THREE.Mesh(
      terrainGeometry,
      new THREE.MeshStandardMaterial({
        color: 0xd4e4f0,
        roughness: 0.93,
        metalness: 0.02,
        emissive: 0x0b1a2e,
        emissiveIntensity: 0.36,
      }),
    );
    this.scene.add(terrain);

    const world = new THREE.Group();
    this.scene.add(world);

    const wood = new THREE.MeshStandardMaterial({
      color: 0x4c2b20,
      roughness: 0.83,
      metalness: 0.03,
    });
    const darkWood = new THREE.MeshStandardMaterial({
      color: 0x281a18,
      roughness: 0.84,
    });
    const snowMaterial = new THREE.MeshStandardMaterial({
      color: 0xe9f4fb,
      roughness: 0.9,
      emissive: 0x15253b,
      emissiveIntensity: 0.3,
    });

    const foundation = new THREE.Mesh(
      new THREE.BoxGeometry(3.58, 0.34, 2.92),
      new THREE.MeshStandardMaterial({ color: 0x34363d, roughness: 0.9 }),
    );
    foundation.position.set(0, 0.16, 0);
    world.add(foundation);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.35, 2.28, 2.7), wood);
    cabin.position.set(0, 1.36, 0);
    world.add(cabin);

    for (const x of [-1.58, -0.8, 0, 0.8, 1.58]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.085, 2.34, 0.08), darkWood);
      beam.position.set(x, 1.36, 1.365);
      world.add(beam);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(3.42, 0.1, 0.09), darkWood);
    crossBeam.position.set(0, 2.3, 1.37);
    world.add(crossBeam);

    const roofLeft = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.17, 3.24), darkWood);
    roofLeft.position.set(-1.0, 3.55, 0);
    roofLeft.rotation.z = 0.583;
    const roofRight = new THREE.Mesh(new THREE.BoxGeometry(2.52, 0.17, 3.24), darkWood);
    roofRight.position.set(1.0, 3.55, 0);
    roofRight.rotation.z = -0.583;
    const snowLeft = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.13, 3.2), snowMaterial);
    snowLeft.position.set(-1.0, 3.69, 0.02);
    snowLeft.rotation.z = 0.583;
    const snowRight = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.13, 3.2), snowMaterial);
    snowRight.position.set(1.0, 3.69, 0.02);
    snowRight.rotation.z = -0.583;
    world.add(roofLeft, roofRight, snowLeft, snowRight);

    const gableShape = new THREE.Shape();
    gableShape.moveTo(-1.67, 0);
    gableShape.lineTo(0, 1.32);
    gableShape.lineTo(1.67, 0);
    gableShape.closePath();
    const frontGable = new THREE.Mesh(new THREE.ShapeGeometry(gableShape), wood);
    frontGable.position.set(0, 2.5, 1.36);
    const backGable = frontGable.clone();
    backGable.position.z = -1.36;
    backGable.rotation.y = Math.PI;
    world.add(frontGable, backGable);

    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.74, 1.48, 0.085),
      new THREE.MeshStandardMaterial({
        color: 0x6e1d26,
        roughness: 0.68,
        metalness: 0.04,
      }),
    );
    door.position.set(0.04, 1.22, 1.41);
    const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.93, 0.08, 0.11), darkWood);
    doorFrameTop.position.set(0.04, 1.98, 1.43);
    const doorFrameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.56, 0.11), darkWood);
    doorFrameLeft.position.set(-0.4, 1.22, 1.43);
    const doorFrameRight = doorFrameLeft.clone();
    doorFrameRight.position.x = 0.48;
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xf5c25e, metalness: 0.6, roughness: 0.22 }),
    );
    knob.position.set(0.26, 1.2, 1.47);
    world.add(door, doorFrameTop, doorFrameLeft, doorFrameRight, knob);

    const wreath = createWreath();
    wreath.position.set(0.04, 1.57, 1.49);
    wreath.scale.setScalar(0.9);
    world.add(wreath);

    for (const [x, y] of [[-1.02, 1.62], [1.04, 1.62]] as const) {
      const windowGroup = createWindow();
      windowGroup.position.set(x, y, 1.4);
      windowGroup.traverse((object) => {
        if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial && object.material.emissiveIntensity > 2) {
          this.windowMaterials.push(object.material);
        }
      });
      world.add(windowGroup);
    }

    const gableWindow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.055, 28),
      new THREE.MeshStandardMaterial({
        color: 0xffcf7e,
        emissive: 0xff9c3e,
        emissiveIntensity: 2.25,
        roughness: 0.42,
      }),
    );
    gableWindow.rotation.x = Math.PI / 2;
    gableWindow.position.set(0, 3.03, 1.4);
    this.windowMaterials.push(gableWindow.material as THREE.MeshStandardMaterial);
    world.add(gableWindow);
    const gableGlow = createGlowSprite(0xffa44e, 1.25, 0.2, this.glowTexture);
    gableGlow.position.set(0, 3.03, 1.54);
    world.add(gableGlow);

    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.12, 0.82), darkWood);
    porchRoof.position.set(0.05, 2.42, 1.73);
    porchRoof.rotation.x = -0.09;
    const porchSnow = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.09, 0.82), snowMaterial);
    porchSnow.position.set(0.05, 2.51, 1.73);
    porchSnow.rotation.x = -0.09;
    for (const x of [-0.66, 0.76]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.3, 8), darkWood);
      post.position.set(x, 1.7, 2.0);
      world.add(post);
    }
    const stepA = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.13, 0.62), snowMaterial);
    stepA.position.set(0.05, 0.17, 1.68);
    const stepB = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.12, 0.48), snowMaterial);
    stepB.position.set(0.05, 0.06, 2.11);
    world.add(porchRoof, porchSnow, stepA, stepB);

    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 1.15, 0.63),
      new THREE.MeshStandardMaterial({ color: 0x4a4651, roughness: 0.92 }),
    );
    chimney.position.set(1.0, 4.34, -0.55);
    const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.81, 0.13, 0.77), snowMaterial);
    chimneyCap.position.set(1.0, 4.96, -0.55);
    world.add(chimney, chimneyCap);

    const tree = createDecoratedPine(3.5, 0.92, 1.2);
    tree.position.set(3.25, terrainHeight(3.25, 0.5) - 0.02, 0.5);
    tree.rotation.y = 0.2;
    world.add(tree);

    const porchTree = createPine(1.55, 0.44, 0x11553f, 0.18);
    porchTree.position.set(-1.86, 0.02, 1.35);
    world.add(porchTree);

    const giftSpecs = [
      [2.45, 0.26, 1.25, 0.62, 0.46, 0.52, '#b72435', '#f8d16b', -0.12],
      [3.15, 0.23, 1.43, 0.5, 0.4, 0.45, '#1c7b5d', '#f2e0ae', 0.18],
      [3.84, 0.22, 1.15, 0.56, 0.38, 0.48, '#c49635', '#a91e30', -0.2],
      [-1.05, 0.24, 2.58, 0.46, 0.36, 0.4, '#e2e8e8', '#b62335', 0.2],
    ] as const;
    for (const [x, y, z, width, height, depth, color, ribbon, rotation] of giftSpecs) {
      const gift = createGift(width, height, depth, color, ribbon);
      gift.position.set(x, y + terrainHeight(x, z), z);
      gift.rotation.y = rotation;
      world.add(gift);
    }

    const snowman = createSnowman();
    snowman.position.set(-3.1, terrainHeight(-3.1, 1.7), 1.7);
    snowman.rotation.y = 0.12;
    snowman.scale.setScalar(0.82);
    world.add(snowman);

    const pineSpecs = [
      [-4.6, -1.8, 3.2, 1.0],
      [5.1, -1.35, 3.4, 1.06],
      [-5.6, 1.3, 2.45, 0.82],
      [5.8, 1.8, 2.55, 0.84],
      [-3.9, -3.6, 2.8, 0.88],
      [4.2, -3.7, 2.7, 0.86],
      [1.6, -4.3, 2.35, 0.74],
      [-1.25, -4.65, 2.2, 0.7],
    ] as const;
    for (const [x, z, height, radius] of pineSpecs) {
      const pine = createPine(height, radius, 0x0b4738, 0.76);
      pine.position.set(x, terrainHeight(x, z) - 0.02, z);
      pine.rotation.y = x * 0.7;
      world.add(pine);
    }

    const stoneMaterial = new THREE.MeshStandardMaterial({
      color: 0x9eb6c9,
      roughness: 0.82,
      metalness: 0.06,
      emissive: 0x142033,
      emissiveIntensity: 0.25,
    });
    for (let index = 0; index < 6; index += 1) {
      const progress = index / 5;
      const x = 0.05 + progress * 0.8 + Math.sin(index * 1.4) * 0.2;
      const z = 2.25 + progress * 3.15;
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.08, 16), stoneMaterial);
      stone.scale.z = 0.68 + index * 0.045;
      stone.position.set(x, terrainHeight(x, z) + 0.055, z);
      stone.rotation.y = index * 0.7;
      world.add(stone);

      if (index < 6) {
        const lampGroup = createPathLamp();
        const lampX = x + (index % 2 === 0 ? -0.42 : 0.42);
        const lampZ = z + 0.08;
        lampGroup.position.set(lampX, terrainHeight(lampX, lampZ) + 0.02, lampZ);
        const bulbMaterial = new THREE.MeshStandardMaterial({
          color: 0x3c322c,
          emissive: 0xffad4f,
          emissiveIntensity: 0,
          roughness: 0.25,
        });
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 9), bulbMaterial);
        bulb.position.y = 0.72;
        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(0.14, 0.13, 10),
          new THREE.MeshStandardMaterial({ color: 0x1d1617, roughness: 0.75 }),
        );
        cap.position.y = 0.85;
        const glow = createGlowSprite(0xffb85f, 1.05, 0, this.glowTexture);
        glow.position.y = 0.72;
        lampGroup.add(bulb, cap, glow);
        world.add(lampGroup);
        this.pathLamps.push({
          group: lampGroup,
          bulbMaterial,
          glow,
          level: index === 0 ? 1 : 0,
          target: index === 0 ? 1 : 0,
        });
      }
    }

    const stringData = buildStringLights(STRING_LIGHT_COUNT);
    this.stringLights = createPointCloud({
      ...stringData,
      map: this.glowTexture,
      opacity: 0.98,
      twinkle: 0.9,
      additive: true,
    });
    world.add(this.stringLights);

    const ambient = new THREE.HemisphereLight(0x9ebbe1, 0x0b111c, 1.95);
    const moonLight = new THREE.DirectionalLight(0xa7c2ff, 2.1);
    moonLight.position.set(-5, 8, 5);
    const windowWarm = new THREE.PointLight(0xffaa57, 44, 9, 2);
    windowWarm.position.set(0.05, 1.9, 2.5);
    const treeWarm = new THREE.PointLight(0xff9440, 25, 7, 2);
    treeWarm.position.set(3.2, 2.1, 1.7);
    this.scene.add(ambient, moonLight, windowWarm, treeWarm);

    const smokeMaterial = new THREE.SpriteMaterial({
      map: this.glowTexture,
      color: 0x8998ad,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: THREE.NormalBlending,
      toneMapped: false,
    });
    const smokeRandom = createRandom(0x5a0ce);
    for (let index = 0; index < 14; index += 1) {
      const sprite = new THREE.Sprite(smokeMaterial);
      const baseX = 1.0 + smokeRandom.range(-0.12, 0.12);
      const baseZ = -0.55 + smokeRandom.range(-0.08, 0.08);
      sprite.position.set(baseX, 4.92 + index * 0.15, baseZ);
      sprite.scale.setScalar(smokeRandom.range(0.4, 0.86));
      world.add(sprite);
      this.smoke.push({
        sprite,
        speed: smokeRandom.range(0.15, 0.31),
        phase: smokeRandom.range(0, Math.PI * 2),
        baseX,
        baseZ,
      });
      this.smokeSprites.push(sprite);
    }

    this.snow = new Snowfall(
      820,
      { xMin: -10, xMax: 10, yMin: 0.1, yMax: 9, zMin: -4, zMax: 5 },
      0xca81,
      1.0,
    );
    this.scene.add(this.snow.points);

    this.setQuality(context.quality);
    this.setReducedMotion(context.reducedMotion);
    this.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 1.5));
  }

  update(frame: SceneFrame): void {
    this.elapsed += frame.dt;
    const motionScale = this.reducedMotion ? 0.2 : 1;
    this.pointerSmoothX = damp(this.pointerSmoothX, frame.pointerX, 3.1, frame.dt);
    this.pointerSmoothY = damp(this.pointerSmoothY, frame.pointerY, 3.1, frame.dt);

    const parallax = this.reducedMotion ? 0.08 : 0.3;
    this.camera.position.x = this.pointerSmoothX * parallax + frame.viewYaw * 1.65;
    this.camera.position.y = 3.02 + this.pointerSmoothY * (this.reducedMotion ? 0.04 : 0.15);
    this.camera.position.z = this.cameraZ;
    this.camera.lookAt(0.05, 2.18, 0.35);

    setPointCloudTime(this.stars, this.elapsed * 0.28, this.pixelRatio);
    setPointCloudTime(this.stringLights, this.elapsed, this.pixelRatio);
    setPointCloudTime(this.snow.points, this.elapsed, this.pixelRatio);

    this.snow.update(
      frame.dt * motionScale,
      this.elapsed,
      this.pointerSmoothX * 0.46,
      0.03,
    );

    const flicker = 2.22 + Math.sin(this.elapsed * 1.8) * 0.13 + Math.sin(this.elapsed * 4.3) * 0.06;
    for (const material of this.windowMaterials) material.emissiveIntensity = flicker;

    for (const puff of this.smoke) {
      puff.sprite.position.y += puff.speed * frame.dt * motionScale;
      puff.sprite.position.x = puff.baseX + Math.sin(this.elapsed * 0.55 + puff.phase) * 0.26;
      puff.sprite.position.z = puff.baseZ + Math.cos(this.elapsed * 0.42 + puff.phase) * 0.1;
      if (puff.sprite.position.y > 7.3) {
        puff.sprite.position.y = 4.95;
      }
    }

    for (const lamp of this.pathLamps) {
      lamp.level = damp(lamp.level, lamp.target, 5, frame.dt);
      lamp.bulbMaterial.emissiveIntensity = lamp.level * (2.4 + Math.sin(this.elapsed * 3 + lamp.group.position.x) * 0.16);
      lamp.bulbMaterial.color.setRGB(0.24 + lamp.level * 0.76, 0.2 + lamp.level * 0.72, 0.16 + lamp.level * 0.42);
      lamp.glow.material.opacity = lamp.level * 0.68;
      lamp.glow.scale.setScalar(0.9 + lamp.level * 0.25);
    }

    this.updateRipples(frame.dt);
  }

  pulse(ndcX: number, ndcY: number): void {
    this.litPathCount = (this.litPathCount % this.pathLamps.length) + 1;
    this.pathLamps.forEach((lamp, index) => {
      lamp.target = index < this.litPathCount ? 1 : 0;
    });

    const material = new THREE.MeshBasicMaterial({
      color: 0xffc86a,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.15, 42), material);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(clamp(ndcX * 3.7, -4.3, 4.3), 0.12, clamp(2.0 - ndcY * 1.4, 0.4, 4.7));
    ring.renderOrder = 8;
    this.scene.add(ring);
    this.ripples.push({ mesh: ring, age: 0, life: 1.35 });
  }

  setQuality(quality: QualityTier): void {
    const profile = QUALITY_PROFILES[quality];
    this.stars.geometry.setDrawRange(0, particleCount(STAR_COUNT, quality));
    this.stringLights.geometry.setDrawRange(0, particleCount(STRING_LIGHT_COUNT, quality));
    this.snow.setActiveFraction(profile.particleScale);
    const smokeCount = quality === 'low' ? 8 : 14;
    this.smokeSprites.forEach((sprite, index) => {
      sprite.visible = index < smokeCount;
    });
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  resize(width: number, height: number, pixelRatio: number): void {
    const aspect = width / Math.max(1, height);
    const portrait = aspect < 0.82;
    const compact = aspect < 1.1;
    this.pixelRatio = pixelRatio;
    this.camera.aspect = aspect;
    this.camera.fov = portrait ? 49 : compact ? 44 : 40;
    this.cameraZ = 12.4 * (portrait ? 1.55 : compact ? 1.12 : 1);
    this.camera.position.set(0, 3.02, this.cameraZ);
    this.camera.lookAt(0.05, 2.18, 0.35);
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    disposeObject(this.scene);
  }

  private updateRipples(dt: number): void {
    for (let index = this.ripples.length - 1; index >= 0; index -= 1) {
      const ripple = this.ripples[index]!;
      ripple.age += dt;
      const progress = ripple.age / ripple.life;
      ripple.mesh.scale.setScalar(1 + progress * 5.8);
      const material = ripple.mesh.material as THREE.MeshBasicMaterial;
      material.opacity = Math.pow(1 - Math.min(1, progress), 1.25) * 0.7;
      if (progress >= 1) {
        this.scene.remove(ripple.mesh);
        ripple.mesh.geometry.dispose();
        material.dispose();
        this.ripples.splice(index, 1);
      }
    }
  }
}

export const createCabinScene: SceneFactory = (context) => new CabinScene(context);
export default createCabinScene;
