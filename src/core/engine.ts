import type {
  DemoEngine,
  PathAttempt,
  Quality,
  SubmissionResult,
  SubmitInput,
} from './contracts.js';
import {
  DEFAULT_GOLDEN_EXPECTATIONS,
  DEFAULT_TIMINGS,
  type SimulationTimings,
} from './golden.js';
import { computeMetrics } from './metrics.js';
import { classifyFeedback, type Classification, type Classifier } from './rules.js';

export { DEFAULT_GOLDEN_EXPECTATIONS, DEFAULT_TIMINGS, type SimulationTimings } from './golden.js';

export const PRIMARY_OVERLOADED_REASON = '主路径过载';

export class EmptyFeedbackError extends Error {
  constructor() {
    super('请输入反馈内容');
    this.name = 'EmptyFeedbackError';
  }
}

export type DemoEngineOptions = {
  timings?: Partial<SimulationTimings>;
  classifier?: Classifier;
  expectedCategories?: Readonly<Record<string, string>>;
};

export function createDemoEngine(options: DemoEngineOptions = {}): DemoEngine {
  const timings: SimulationTimings = { ...DEFAULT_TIMINGS, ...options.timings };
  const classifier = options.classifier ?? classifyFeedback;
  const expectedCategories = options.expectedCategories ?? DEFAULT_GOLDEN_EXPECTATIONS;

  const records: SubmissionResult[] = [];
  let nextRequestNumber = 1;

  async function submit(input: SubmitInput): Promise<SubmissionResult> {
    const text = typeof input?.text === 'string' ? input.text.trim() : '';
    if (text === '') {
      throw new EmptyFeedbackError();
    }

    const routes = input.routes;
    const attempts: PathAttempt[] = [];
    let outcome: SubmissionResult['outcome'] = 'failed';
    let output: Classification | undefined;
    let ttftMs: number | null = null;

    if (routes.primary === 'normal') {
      attempts.push({ path: 'primary', status: 'success', computeMs: timings.primaryNormalMs });
      output = classifier(text);
      ttftMs = timings.primaryNormalMs;
      outcome = 'success';
    } else {
      attempts.push({
        path: 'primary',
        status: 'overloaded',
        computeMs: timings.primaryOverloadMs,
      });
      if (routes.fallback === 'normal') {
        attempts.push({
          path: 'fallback',
          status: 'success',
          computeMs: timings.fallbackSuccessMs,
        });
        output = classifier(text);
        ttftMs = timings.primaryOverloadMs + timings.fallbackSuccessMs;
        outcome = 'success';
      } else {
        attempts.push({
          path: 'fallback',
          status: 'failed',
          computeMs: timings.fallbackFailureMs,
        });
      }
    }

    const quality = evaluateQuality(text, outcome, output, expectedCategories);

    const base: Omit<SubmissionResult, 'metrics'> = {
      requestId: `req-${nextRequestNumber++}`,
      input: text,
      outcome,
      ...(output ? { category: output.category, advice: output.advice } : {}),
      attempts,
      ttftMs,
      quality,
    };

    const metrics = computeMetrics([...records, base]);
    const record: SubmissionResult = { ...base, metrics };
    records.push(record);
    return structuredClone(record);
  }

  function snapshot(): { records: SubmissionResult[]; metrics: SubmissionResult['metrics'] } {
    return {
      records: records.map((record) => structuredClone(record)),
      metrics: structuredClone(computeMetrics(records)),
    };
  }

  function reset(): void {
    records.length = 0;
  }

  return { submit, snapshot, reset };
}

export function createDefaultDemoEngine(): DemoEngine {
  return createDemoEngine();
}

function evaluateQuality(
  text: string,
  outcome: SubmissionResult['outcome'],
  output: Classification | undefined,
  expectedCategories: Readonly<Record<string, string>>,
): Quality {
  if (outcome !== 'success' || !output) {
    return 'not_evaluated';
  }
  const expected = expectedCategories[text];
  if (expected === undefined) {
    return 'not_evaluated';
  }
  return output.category === expected && output.advice.trim() !== '' ? 'passed' : 'failed';
}
