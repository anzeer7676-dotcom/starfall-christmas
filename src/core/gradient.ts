import type { QualityPreference, QualityTier } from './types';

export const QUALITY_OPTIONS: Array<{ value: QualityPreference; label: string }> = [
  { value: 'auto', label: '自动' },
  { value: 'low', label: '流畅' },
  { value: 'balanced', label: '均衡' },
  { value: 'high', label: '精细' },
];

export function isQualityPreference(value: unknown): value is QualityPreference {
  return value === 'auto' || value === 'low' || value === 'balanced' || value === 'high';
}

export function isQualityTier(value: unknown): value is QualityTier {
  return value === 'low' || value === 'balanced' || value === 'high';
}
