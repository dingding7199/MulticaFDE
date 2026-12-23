import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  classifyFeedback,
  createDefaultDemoEngine,
  createDemoEngine,
  EmptyFeedbackError,
  type DemoEngine,
  type MetricsSnapshot,
  type PathAttempt,
  type Quality,
  type RouteControl,
  type SubmissionResult,
} from '../../src/core/index.js';

type FixtureExpectation = {
  outcome: 'success' | 'failed';
  category: string | null;
  adviceNonEmpty: boolean;
  attempts: PathAttempt[];
  ttftMs: number | null;
  quality: Quality;
  metrics: MetricsSnapshot;
};

type SubmitSample = {
  id: string;
  kind: 'submit' | 'injected';
  description: string;
  input: string;
  routes: RouteControl;
  inject?: { category: string; advice: string };
  expect: FixtureExpectation;
};

type RejectedSample = {
  id: string;
  kind: 'rejected';
  description: string;
  input: string;
  routes: RouteControl;
  expect: { error: string; message: string; metrics: MetricsSnapshot };
};

type GoldenFixtures = {
  version: number;
  timings: {
    primaryNormalMs: number;
    primaryOverloadMs: number;
    fallbackSuccessMs: number;
    fallbackFailureMs: number;
  };
  expectedCategories: Record<string, string>;
  samples: Array<SubmitSample | RejectedSample>;
  mixedAggregation: {
    sampleIds: string[];
    expect: {
      validSubmissions: number;
      success: number;
      failed: number;
      availability: MetricsSnapshot['availability'];
      quality: MetricsSnapshot['quality'];
      simulatedGoodput: MetricsSnapshot['simulatedGoodput'];
    };
  };
};

const fixtures = JSON.parse(
  readFileSync(new URL('../../fixtures/golden-samples.json', import.meta.url), 'utf8'),
) as GoldenFixtures;

const isRejected = (sample: SubmitSample | RejectedSample): sample is RejectedSample =>
  sample.kind === 'rejected';

const submitSamples = fixtures.samples.filter((sample): sample is SubmitSample => !isRejected(sample));
const rejectedSample = fixtures.samples.find(isRejected);

function sampleById(id: string): SubmitSample {
  const sample = submitSamples.find((candidate) => candidate.id === id);
  if (!sample) {
    throw new Error(`fixture sample not found: ${id}`);
  }
  return sample;
}

function engineForSample(sample: SubmitSample): DemoEngine {
  if (sample.kind === 'injected') {
    const injected = sample.inject;
    if (!injected) {
      throw new Error(`injected sample ${sample.id} has no inject payload`);
    }
    return createDemoEngine({ classifier: () => ({ ...injected }) });
  }
  return createDefaultDemoEngine();
}

function expectResult(result: SubmissionResult, expected: FixtureExpectation): void {
  expect(result.outcome).toBe(expected.outcome);
  expect(result.category).toBe(expected.category ?? undefined);
  if (expected.adviceNonEmpty) {
    expect(typeof result.advice).toBe('string');
    expect((result.advice ?? '').trim().length).toBeGreaterThan(0);
  } else {
    expect(result.advice).toBeUndefined();
  }
  expect(result.attempts).toEqual(expected.attempts);
  expect(result.ttftMs).toBe(expected.ttftMs);
  expect(result.quality).toBe(expected.quality);
  expect(result.metrics).toEqual(expected.metrics);
}

describe('core engine golden fixtures', () => {
  it('matches every submit fixture (G1-G4, G6) after a fresh reset', async () => {
    expect(submitSamples.map((sample) => sample.id)).toEqual(['G1', 'G2', 'G3', 'G4', 'G6']);

    for (const sample of submitSamples) {
      const engine = engineForSample(sample);
      const result = await engine.submit({ text: sample.input, routes: sample.routes });

      expectResult(result, sample.expect);
      expect(result.input).toBe(sample.input.trim());

      const state = engine.snapshot();
      expect(state.records).toHaveLength(1);
      expect(state.records[0]).toEqual(result);
      expect(state.metrics).toEqual(sample.expect.metrics);
    }
  });

  it('G5: rejects empty or whitespace-only input without records, counts or compute time', async () => {
    if (!rejectedSample) {
      throw new Error('missing rejected fixture sample');
    }

    const engine = createDefaultDemoEngine();

    for (const text of ['', '   ', '\n\t ']) {
      await expect(
        engine.submit({ text, routes: { primary: 'normal', fallback: 'normal' } }),
      ).rejects.toBeInstanceOf(EmptyFeedbackError);
      expect(engine.snapshot()).toEqual({ records: [], metrics: rejectedSample.expect.metrics });
    }

    await engine.submit({ text: '导出报表太慢', routes: { primary: 'normal', fallback: 'normal' } });
    const before = engine.snapshot();
    expect(before.records).toHaveLength(1);
    expect(before.metrics).toEqual(sampleById('G1').expect.metrics);

    await expect(
      engine.submit({ text: '   ', routes: { primary: 'normal', fallback: 'normal' } }),
    ).rejects.toBeInstanceOf(EmptyFeedbackError);
    expect(engine.snapshot()).toEqual(before);
  });

  it('marks quality as failed when a golden expectation exists but the injected advice is blank', async () => {
    const engine = createDemoEngine({
      classifier: () => ({ category: '性能', advice: '   ' }),
    });

    const result = await engine.submit({
      text: '导出报表太慢',
      routes: { primary: 'normal', fallback: 'normal' },
    });

    expect(result.outcome).toBe('success');
    expect(result.quality).toBe('failed');
    expect(result.metrics.quality).toEqual({ numerator: 0, denominator: 1, value: 0, notEvaluated: 0 });
    expect(result.metrics.simulatedGoodput).toEqual({ effectiveMs: 0, totalMs: 30, value: 0 });
  });

  it('trims surrounding whitespace before classification and golden lookup', async () => {
    const engine = createDefaultDemoEngine();
    const result = await engine.submit({
      text: '  导出报表太慢\t',
      routes: { primary: 'normal', fallback: 'normal' },
    });

    expect(result.input).toBe('导出报表太慢');
    expect(result.category).toBe('性能');
    expect(result.quality).toBe('passed');
    expectResult(result, sampleById('G1').expect);
  });

  it('only calls the fallback path when the primary path is overloaded', async () => {
    const engine = createDefaultDemoEngine();
    const result = await engine.submit({
      text: '导出报表太慢',
      routes: { primary: 'normal', fallback: 'failed' },
    });

    expect(result.outcome).toBe('success');
    expect(result.attempts).toEqual([{ path: 'primary', status: 'success', computeMs: 30 }]);
    expect(result.ttftMs).toBe(30);
    expect(result.quality).toBe('passed');
  });

  it('uses the default deterministic classifier rules', () => {
    expect(classifyFeedback('导出报表太慢')).toEqual({
      category: '性能',
      advice: '检查导出耗时并定位瓶颈',
    });
    const unknown = classifyFeedback('编号 ALPHA-001');
    expect(unknown.category).toBe('其他');
    expect(unknown.advice.trim().length).toBeGreaterThan(0);
  });

  it('accepts injected simulation timings for deterministic fixture tests', async () => {
    const engine = createDemoEngine({
      timings: {
        primaryNormalMs: 10,
        primaryOverloadMs: 5,
        fallbackSuccessMs: 7,
        fallbackFailureMs: 8,
      },
    });

    const normal = await engine.submit({
      text: '导出报表太慢',
      routes: { primary: 'normal', fallback: 'normal' },
    });
    expect(normal.attempts).toEqual([{ path: 'primary', status: 'success', computeMs: 10 }]);
    expect(normal.metrics.simulatedGoodput).toEqual({ effectiveMs: 10, totalMs: 10, value: 1 });

    engine.reset();
    const fallback = await engine.submit({
      text: '导出报表太慢',
      routes: { primary: 'overloaded', fallback: 'normal' },
    });
    expect(fallback.ttftMs).toBe(12);
    expect(fallback.metrics.simulatedGoodput).toEqual({ effectiveMs: 7, totalMs: 12, value: 7 / 12 });

    engine.reset();
    const failed = await engine.submit({
      text: '导出报表太慢',
      routes: { primary: 'overloaded', fallback: 'failed' },
    });
    expect(failed.ttftMs).toBeNull();
    expect(failed.metrics.simulatedGoodput).toEqual({ effectiveMs: 0, totalMs: 13, value: 0 });
  });
});

describe('core metrics aggregation and reset', () => {
  it('aggregates mixed G1-G4: 4 valid, 3 success, availability 3/4, quality 2/2 with 2 not evaluated, goodput 60/160', async () => {
    const engine = createDefaultDemoEngine();

    for (const id of fixtures.mixedAggregation.sampleIds) {
      const sample = sampleById(id);
      await engine.submit({ text: sample.input, routes: sample.routes });
    }

    const state = engine.snapshot();
    const expected = fixtures.mixedAggregation.expect;

    expect(state.records).toHaveLength(4);
    expect(state.records.map((record) => record.input)).toEqual([
      '导出报表太慢',
      '导出报表太慢',
      '导出报表太慢',
      '编号 ALPHA-001',
    ]);
    expect(state.records.map((record) => record.quality)).toEqual([
      'passed',
      'passed',
      'not_evaluated',
      'not_evaluated',
    ]);
    expect(state.records.map((record) => record.outcome)).toEqual([
      'success',
      'success',
      'failed',
      'success',
    ]);

    expect(state.metrics.validSubmissions).toBe(expected.validSubmissions);
    expect(state.metrics.availability).toEqual(expected.availability);
    expect(state.metrics.validSubmissions - state.metrics.availability.numerator).toBe(
      expected.failed,
    );
    expect(state.metrics.quality).toEqual(expected.quality);
    expect(state.metrics.simulatedGoodput).toEqual(expected.simulatedGoodput);
    expect(state.records.at(-1)?.metrics).toEqual(state.metrics);

    for (const [index, id] of fixtures.mixedAggregation.sampleIds.entries()) {
      const record = state.records[index];
      expect(record?.attempts).toEqual(sampleById(id).expect.attempts);
    }
  });

  it('reset clears records and metrics; later submissions only count after the reset', async () => {
    if (!rejectedSample) {
      throw new Error('missing rejected fixture sample');
    }
    const engine = createDefaultDemoEngine();
    const g1 = await engine.submit({
      text: sampleById('G1').input,
      routes: sampleById('G1').routes,
    });
    await engine.submit({ text: sampleById('G2').input, routes: sampleById('G2').routes });

    engine.reset();
    expect(engine.snapshot()).toEqual({ records: [], metrics: rejectedSample.expect.metrics });

    const afterReset = await engine.submit({
      text: sampleById('G1').input,
      routes: sampleById('G1').routes,
    });
    expect(afterReset.metrics).toEqual(sampleById('G1').expect.metrics);
    expect(afterReset.requestId).not.toBe(g1.requestId);
    expect(engine.snapshot().records).toHaveLength(1);
    expect(engine.snapshot().metrics).toEqual(sampleById('G1').expect.metrics);
  });

  it('starts with zero denominators rendered as null values', () => {
    const engine = createDefaultDemoEngine();
    const metrics = engine.snapshot().metrics;

    expect(metrics).toEqual({
      validSubmissions: 0,
      availability: { numerator: 0, denominator: 0, value: null },
      quality: { numerator: 0, denominator: 0, value: null, notEvaluated: 0 },
      simulatedGoodput: { effectiveMs: 0, totalMs: 0, value: null },
    });
  });
});
