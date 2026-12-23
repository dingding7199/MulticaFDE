import goldenData from '../../fixtures/golden-samples.json';

export type SimulationTimings = {
  primaryNormalMs: number;
  primaryOverloadMs: number;
  fallbackSuccessMs: number;
  fallbackFailureMs: number;
};

export const DEFAULT_TIMINGS: SimulationTimings = { ...goldenData.timings };

export const DEFAULT_GOLDEN_EXPECTATIONS: Readonly<Record<string, string>> = {
  ...goldenData.expectedCategories,
};
