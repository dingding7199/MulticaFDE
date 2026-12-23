// 固定 DTO 夹具与有状态的 /api 拦截 mock：数值来自 G1–G6 黄金样例口径，
// 前端测试只消费这些 DTO，不在浏览器侧重算业务规则。
import type { Page } from '@playwright/test';
import type {
  MetricsSnapshot,
  PathAttempt,
  Ratio,
  RouteControl,
  SubmissionResult,
} from '../../src/core/contracts.js';

function ratio(numerator: number, denominator: number): Ratio {
  return { numerator, denominator, value: denominator === 0 ? null : numerator / denominator };
}

function snapshot(
  valid: number,
  success: number,
  passed: number,
  evaluated: number,
  notEvaluated: number,
  effectiveMs: number,
  totalMs: number,
): MetricsSnapshot {
  return {
    validSubmissions: valid,
    availability: ratio(success, valid),
    quality: { ...ratio(passed, evaluated), notEvaluated },
    simulatedGoodput: {
      effectiveMs,
      totalMs,
      value: totalMs === 0 ? null : effectiveMs / totalMs,
    },
  };
}

export const EMPTY_METRICS: MetricsSnapshot = snapshot(0, 0, 0, 0, 0, 0, 0);

const PRIMARY_SUCCESS: PathAttempt[] = [{ path: 'primary', status: 'success', computeMs: 30 }];
const FALLBACK_SUCCESS: PathAttempt[] = [
  { path: 'primary', status: 'overloaded', computeMs: 20 },
  { path: 'fallback', status: 'success', computeMs: 30 },
];
const BOTH_FAILED: PathAttempt[] = [
  { path: 'primary', status: 'overloaded', computeMs: 20 },
  { path: 'fallback', status: 'failed', computeMs: 30 },
];

export const PERF_TEXT = '导出报表太慢';
export const UNKNOWN_TEXT = '编号 ALPHA-001';
export const PERF_ADVICE = '检查导出耗时并定位瓶颈';
export const GENERIC_ADVICE = '请人工查看该反馈并补充处理建议';

export const ROUTES_NORMAL: RouteControl = { primary: 'normal', fallback: 'normal' };
export const ROUTES_FALLBACK: RouteControl = { primary: 'overloaded', fallback: 'normal' };
export const ROUTES_BOTH_FAILED: RouteControl = { primary: 'overloaded', fallback: 'failed' };

// 单项样例（每次先重置，指标只含本次提交）。
export const G1_SINGLE: SubmissionResult = {
  requestId: 'req-g1',
  input: PERF_TEXT,
  outcome: 'success',
  category: '性能',
  advice: PERF_ADVICE,
  attempts: PRIMARY_SUCCESS,
  ttftMs: 30,
  quality: 'passed',
  metrics: snapshot(1, 1, 1, 1, 0, 30, 30),
};

export const G2_SINGLE: SubmissionResult = {
  requestId: 'req-g2',
  input: PERF_TEXT,
  outcome: 'success',
  category: '性能',
  advice: PERF_ADVICE,
  attempts: FALLBACK_SUCCESS,
  ttftMs: 50,
  quality: 'passed',
  metrics: snapshot(1, 1, 1, 1, 0, 30, 50),
};

export const G3_SINGLE: SubmissionResult = {
  requestId: 'req-g3',
  input: PERF_TEXT,
  outcome: 'failed',
  attempts: BOTH_FAILED,
  ttftMs: null,
  quality: 'not_evaluated',
  metrics: snapshot(1, 0, 0, 0, 1, 0, 50),
};

export const G4_SINGLE: SubmissionResult = {
  requestId: 'req-g4',
  input: UNKNOWN_TEXT,
  outcome: 'success',
  category: '其他',
  advice: GENERIC_ADVICE,
  attempts: PRIMARY_SUCCESS,
  ttftMs: 30,
  quality: 'not_evaluated',
  metrics: snapshot(1, 1, 0, 0, 1, 0, 30),
};

// 混合聚合：重置后依次 G1、G2、G3、G4，指标为累计快照。
export const MIXED_SEQUENCE: SubmissionResult[] = [
  { ...G1_SINGLE, requestId: 'req-m1', metrics: snapshot(1, 1, 1, 1, 0, 30, 30) },
  { ...G2_SINGLE, requestId: 'req-m2', metrics: snapshot(2, 2, 2, 2, 0, 60, 80) },
  { ...G3_SINGLE, requestId: 'req-m3', metrics: snapshot(3, 2, 2, 2, 1, 60, 130) },
  { ...G4_SINGLE, requestId: 'req-m4', metrics: snapshot(4, 3, 2, 2, 2, 60, 160) },
];

export type MockApi = {
  queue: SubmissionResult[];
  records: SubmissionResult[];
  submissions: { text: string; routes: RouteControl }[];
  submitDelayMs: number;
  failNextSubmit: 'abort' | 'http500' | 'http400' | null;
  failNextReset: boolean;
};

export async function installMockApi(page: Page): Promise<MockApi> {
  const mock: MockApi = {
    queue: [],
    records: [],
    submissions: [],
    submitDelayMs: 0,
    failNextSubmit: null,
    failNextReset: false,
  };

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;

    if (pathname === '/api/demo-state') {
      const last = mock.records[mock.records.length - 1];
      await route.fulfill({
        json: { records: mock.records, metrics: last ? last.metrics : EMPTY_METRICS },
      });
      return;
    }

    if (pathname === '/api/feedback') {
      if (mock.submitDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, mock.submitDelayMs));
      }
      const failure = mock.failNextSubmit;
      mock.failNextSubmit = null;
      if (failure === 'abort') {
        await route.abort('connectionrefused');
        return;
      }
      if (failure === 'http500') {
        await route.fulfill({ status: 500, json: { message: '模拟服务错误' } });
        return;
      }
      if (failure === 'http400') {
        await route.fulfill({ status: 400, json: { message: '请输入反馈内容' } });
        return;
      }
      const body = request.postDataJSON() as { text: string; routes: RouteControl };
      mock.submissions.push(body);
      const next = mock.queue.shift();
      if (!next) {
        await route.fulfill({ status: 500, json: { message: '测试夹具未排队' } });
        return;
      }
      mock.records.push(next);
      await route.fulfill({ json: next });
      return;
    }

    if (pathname === '/api/reset') {
      if (mock.failNextReset) {
        mock.failNextReset = false;
        await route.abort('connectionrefused');
        return;
      }
      mock.records = [];
      await route.fulfill({ json: { records: [], metrics: EMPTY_METRICS } });
      return;
    }

    await route.fulfill({ status: 404, json: { message: 'not found' } });
  });

  return mock;
}
