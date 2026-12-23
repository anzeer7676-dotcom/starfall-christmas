import { describe, expect, it } from 'vitest';
import { fallbackMarkup } from '../src/fallback';
import { SCENE_IDS } from '../src/core/types';
import { SCENE_REGISTRY } from '../src/scenes/registry';

describe('Christmas scene content', () => {
  it('names every scene explicitly as a Christmas scene', () => {
    for (const id of SCENE_IDS) {
      expect(SCENE_REGISTRY[id].meta.title).toContain('圣诞');
      expect(SCENE_REGISTRY[id].meta.description.length).toBeGreaterThan(20);
    }
  });

  it('keeps recognisable Christmas motifs in every 2D fallback', () => {
    expect(fallbackMarkup('tree')).toContain('星屑圣诞树');
    expect(fallbackMarkup('aurora')).toContain('极光下的圣诞树、礼物和冰湖');
    expect(fallbackMarkup('cabin')).toContain('雪夜里的圣诞木屋、花环、雪人和圣诞树');
    expect(fallbackMarkup('globe')).toContain('水晶圣诞球里的圣诞树、木屋、雪橇和礼物');
    for (const id of SCENE_IDS) {
      const markup = fallbackMarkup(id);
      expect(markup).toContain('<svg');
      expect(markup).toContain('aria-label=');
    }
  });
});
