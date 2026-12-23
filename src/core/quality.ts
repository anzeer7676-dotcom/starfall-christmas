import type { QualityPreference, QualityTier } from './types';

export interface QualityProfile {
  particleScale: number;
  maxPixelRatio: number;
  bloom: boolean;
  reflection: boolean;
  targetFps: number;
}

export const QUALITY_PROFILES: Record<QualityTier, QualityProfile> = {
  low: {
    particleScale: 0.45,
    maxPixelRatio: 1,
    bloom: false,
    reflection: false,
    targetFps: 30,
  },
  balanced: {
    particleScale: 0.7,
    maxPixelRatio: 1.5,
    bloom: false,
    reflection: false,
    targetFps: 60,
  },
  high: {
    particleScale: 1,
    maxPixelRatio: 2,
    bloom: true,
    reflection: true,
    targetFps: 60,
  },
};

const NEXT_TIER: Record<QualityTier, QualityTier> = {
  high: 'balanced',
  balanced: 'low',
  low: 'low',
};

export function initialAutoQuality(isCoarsePointer: boolean): QualityTier {
  return isCoarsePointer ? 'balanced' : 'high';
}

export function effectiveQuality(
  preference: QualityPreference,
  isCoarsePointer: boolean,
): QualityTier {
  return preference === 'auto' ? initialAutoQuality(isCoarsePointer) : preference;
}

export function downgradeTier(tier: QualityTier): QualityTier {
  return NEXT_TIER[tier];
}

export function percentile(values: readonly number[], percentileValue: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(percentileValue * sorted.length) - 1),
  );
  return sorted[index] ?? 0;
}

export class AutoQualityGovernor {
  private durations: number[] = [];
  private evaluateAfterFrames = 0;

  record(frameMs: number): boolean {
    if (frameMs <= 0 || frameMs > 250) return false;
    this.durations.push(frameMs);
    if (this.durations.length > 70) this.durations.shift();

    if (this.durations.length < 50 || this.evaluateAfterFrames < 50) {
      this.evaluateAfterFrames += 1;
      return false;
    }

    const p95 = percentile(this.durations, 0.95);
    if (p95 <= 25) {
      this.evaluateAfterFrames = Math.floor(this.evaluateAfterFrames / 2);
      return false;
    }

    this.reset();
    return true;
  }

  reset(): void {
    this.durations = [];
    this.evaluateAfterFrames = 0;
  }
}
