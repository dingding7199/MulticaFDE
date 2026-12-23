import type { MetricsSnapshot, Ratio, SubmissionResult } from './contracts.js';

export type MetricRecord = Pick<SubmissionResult, 'outcome' | 'quality' | 'attempts'>;

export function ratio(numerator: number, denominator: number): Ratio {
  return {
    numerator,
    denominator,
    value: denominator === 0 ? null : numerator / denominator,
  };
}

export function computeMetrics(records: readonly MetricRecord[]): MetricsSnapshot {
  const validSubmissions = records.length;
  const successCount = records.filter((record) => record.outcome === 'success').length;
  const evaluated = records.filter((record) => record.quality !== 'not_evaluated');
  const passedCount = evaluated.filter((record) => record.quality === 'passed').length;

  let totalMs = 0;
  let effectiveMs = 0;
  for (const record of records) {
    totalMs += record.attempts.reduce((sum, attempt) => sum + attempt.computeMs, 0);
    if (record.outcome === 'success' && record.quality === 'passed') {
      const finalAttempt = record.attempts.at(-1);
      if (finalAttempt?.status === 'success') {
        effectiveMs += finalAttempt.computeMs;
      }
    }
  }

  return {
    validSubmissions,
    availability: ratio(successCount, validSubmissions),
    quality: {
      ...ratio(passedCount, evaluated.length),
      notEvaluated: validSubmissions - evaluated.length,
    },
    simulatedGoodput: {
      effectiveMs,
      totalMs,
      value: totalMs === 0 ? null : effectiveMs / totalMs,
    },
  };
}
