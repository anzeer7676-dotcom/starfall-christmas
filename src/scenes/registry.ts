import type { SceneFactory, SceneId, SceneMeta } from '../core/types';

export interface SceneRegistryEntry {
  meta: SceneMeta;
  load: () => Promise<{ default: SceneFactory }>;
}

export const SCENE_REGISTRY: Record<SceneId, SceneRegistryEntry> = {
  tree: {
    meta: {
      id: 'tree',
      index: '01',
      title: '星屑圣诞树',
      kicker: 'SCENE 01 · STARFALL FIR',
      description: '万众星屑汇成一棵圣诞树，顶星亮起时，金色的祝愿从树梢落向雪地。',
      hint: '拖拽轻转 · 点击树梢释放烟花',
      accent: '#f4c56a',
      accentRgb: '244 197 106',
      background: '#040915',
    },
    load: () => import('./tree'),
  },
  aurora: {
    meta: {
      id: 'aurora',
      index: '02',
      title: '极光圣诞湖',
      kicker: 'SCENE 02 · AURORA NOEL',
      description: '极光在冰湖上空流动，圣诞树与礼物倒映成双，远处的雪橇划过静谧夜空。',
      hint: '移动影响极光 · 点击冰面唤起涟漪',
      accent: '#67e6c5',
      accentRgb: '103 230 197',
      background: '#020611',
    },
    load: () => import('./aurora'),
  },
  cabin: {
    meta: {
      id: 'cabin',
      index: '03',
      title: '雪夜圣诞屋',
      kicker: 'SCENE 03 · HOME FOR CHRISTMAS',
      description: '花环挂在门楣，暖灯映亮雪径，烟囱升起柔软的雾，圣诞树在屋旁安静闪烁。',
      hint: '移动吹动飘雪 · 点击逐盏点亮雪径',
      accent: '#ffb963',
      accentRgb: '255 185 99',
      background: '#040812',
    },
    load: () => import('./cabin'),
  },
  globe: {
    meta: {
      id: 'globe',
      index: '04',
      title: '水晶圣诞球',
      kicker: 'SCENE 04 · CRYSTAL WONDER',
      description: '把一座微缩圣诞村庄收进水晶球：树、木屋、雪橇与礼物，在掌心倾转间落成一场雪。',
      hint: '拖拽倾斜雪景球 · 点击卷起一场雪',
      accent: '#e7b861',
      accentRgb: '231 184 97',
      background: '#030307',
    },
    load: () => import('./globe'),
  },
};

export const SCENE_ORDER: SceneId[] = ['tree', 'aurora', 'cabin', 'globe'];
