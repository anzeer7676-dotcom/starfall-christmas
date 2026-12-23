import { describe, expect, it } from 'vitest';
import {
  AutoQualityGovernor,
  downgradeTier,
  effectiveQuality,
  initialAutoQuality,
  percentile,
  QUALITY_PROFILES,
} from '../src/core/quality';

describe('adaptive quality', () => {
  it('starts high on desktop and balanced on touch devices', () => {
    expect(initialAutoQuality(false)).toBe('high');
    expect(initialAutoQuality(true)).toBe('balanced');
    expect(effectiveQuality('auto', false)).toBe('high');
    expect(effectiveQuality('low', false)).toBe('low');
  });

  it('degrades in one direction only', () => {
    expect(downgradeTier('high')).toBe('balanced');
    expect(downgradeTier('balanced')).toBe('low');
    expect(downgradeTier('low')).toBe('low');
  });

  it('keeps quality profiles within their declared budgets', () => {
    expect(QUALITY_PROFILES.low.maxPixelRatio).toBe(1);
    expect(QUALITY_PROFILES.low.particleScale).toBeLessThan(
      QUALITY_PROFILES.balanced.particleScale,
    );
    expect(QUALITY_PROFILES.high.bloom).toBe(true);
    expect(QUALITY_PROFILES.low.reflection).toBe(false);
  });

  it('computes p95 from frame durations', () => {
    const frames = Array.from({ length: 100 }, (_, index) => index + 1);
    expect(percentile(frames, 0.95)).toBe(95);
    expect(percentile([], 0.95)).toBe(0);
  });

  it('suggests a downgrade after sustained slow frames and not after healthy frames', () => {
    const slow = new AutoQualityGovernor();
    let shouldDowngrade = false;
    for (let index = 0; index < 55; index += 1) {
      shouldDowngrade = slow.record(31) || shouldDowngrade;
    }
    expect(shouldDowngrade).toBe(true);

    const healthy = new AutoQualityGovernor();
    for (let index = 0; index < 100; index += 1) {
      expect(healthy.record(16.7)).toBe(false);
    }
  });
});
