export type RouteControl = {
  primary: 'normal' | 'overloaded';
  fallback: 'normal' | 'failed';
};

export type Quality = 'passed' | 'failed' | 'not_evaluated';

export type PathAttempt = {
  path: 'primary' | 'fallback';
  status: 'success' | 'overloaded' | 'failed';
  computeMs: number;
};

export type Ratio = {
  numerator: number;
  denominator: number;
  value: number | null;
};

export type MetricsSnapshot = {
  validSubmissions: number;
  availability: Ratio;
  quality: Ratio & { notEvaluated: number };
  simulatedGoodput: {
    effectiveMs: number;
    totalMs: number;
    value: number | null;
  };
};

export type SubmissionResult = {
  requestId: string;
  /** Trimmed feedback text, so records can show what was submitted. */
  input: string;
  outcome: 'success' | 'failed';
  category?: string;
  advice?: string;
  attempts: PathAttempt[];
  ttftMs: number | null;
  quality: Quality;
  metrics: MetricsSnapshot;
};

export type SubmitInput = {
  text: string;
  routes: RouteControl;
};

export interface DemoEngine {
  submit(input: SubmitInput): Promise<SubmissionResult>;
  snapshot(): {
    records: SubmissionResult[];
    metrics: MetricsSnapshot;
  };
  reset(): void;
}
