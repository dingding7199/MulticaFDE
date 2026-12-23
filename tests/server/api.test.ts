import type { FastifyInstance } from 'fastify';
import { describe, expect, it } from 'vitest';
import { createDemoEngine, type DemoEngine } from '../../src/core/index.js';
import { buildServer } from '../../src/server/app.js';

const NORMAL_ROUTES = { primary: 'normal', fallback: 'normal' } as const;
const FALLBACK_ROUTES = { primary: 'overloaded', fallback: 'normal' } as const;
const FAILED_ROUTES = { primary: 'overloaded', fallback: 'failed' } as const;

const EMPTY_METRICS = {
  validSubmissions: 0,
  availability: { numerator: 0, denominator: 0, value: null },
  quality: { numerator: 0, denominator: 0, value: null, notEvaluated: 0 },
  simulatedGoodput: { effectiveMs: 0, totalMs: 0, value: null },
};

async function withApp(run: (app: FastifyInstance) => Promise<void>, engine?: DemoEngine) {
  const app = engine ? buildServer({ engine }) : buildServer();
  try {
    await run(app);
  } finally {
    await app.close();
  }
}

async function submit(
  app: FastifyInstance,
  text: string,
  routes: { primary: 'normal' | 'overloaded'; fallback: 'normal' | 'failed' } = NORMAL_ROUTES,
) {
  return app.inject({
    method: 'POST',
    url: '/api/feedback',
    payload: { text, routes },
  });
}

describe('server API', () => {
  it('keeps the health endpoint', async () => {
    await withApp(async (app) => {
      const response = await app.inject({ method: 'GET', url: '/api/health' });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ status: 'ok', service: 'feedback-demo-server' });
    });
  });

  it('G1: primary path success, recorded once with 30ms TTFT and 30/30 goodput', async () => {
    await withApp(async (app) => {
      const response = await submit(app, '导出报表太慢');
      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body).toMatchObject({
        input: '导出报表太慢',
        outcome: 'success',
        category: '性能',
        attempts: [{ path: 'primary', status: 'success', computeMs: 30 }],
        ttftMs: 30,
        quality: 'passed',
        metrics: {
          validSubmissions: 1,
          availability: { numerator: 1, denominator: 1, value: 1 },
          quality: { numerator: 1, denominator: 1, value: 1, notEvaluated: 0 },
          simulatedGoodput: { effectiveMs: 30, totalMs: 30, value: 1 },
        },
      });
      expect(typeof body.advice).toBe('string');
      expect(body.advice.trim().length).toBeGreaterThan(0);

      const state = await app.inject({ method: 'GET', url: '/api/demo-state' });
      expect(state.statusCode).toBe(200);
      expect(state.json().records).toHaveLength(1);
      expect(state.json().metrics).toEqual(body.metrics);
    });
  });

  it('G2: primary overloaded falls back automatically and still counts one submission', async () => {
    await withApp(async (app) => {
      const response = await submit(app, '导出报表太慢', FALLBACK_ROUTES);
      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body).toMatchObject({
        outcome: 'success',
        category: '性能',
        attempts: [
          { path: 'primary', status: 'overloaded', computeMs: 20 },
          { path: 'fallback', status: 'success', computeMs: 30 },
        ],
        ttftMs: 50,
        quality: 'passed',
        metrics: {
          validSubmissions: 1,
          availability: { numerator: 1, denominator: 1, value: 1 },
          quality: { numerator: 1, denominator: 1, value: 1, notEvaluated: 0 },
          simulatedGoodput: { effectiveMs: 30, totalMs: 50, value: 0.6 },
        },
      });

      const state = (await app.inject({ method: 'GET', url: '/api/demo-state' })).json();
      expect(state.records).toHaveLength(1);
      expect(state.metrics.validSubmissions).toBe(1);
    });
  });

  it('G3: both paths fail returns handled outcome failed without category, advice or TTFT', async () => {
    await withApp(async (app) => {
      const response = await submit(app, '导出报表太慢', FAILED_ROUTES);
      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.outcome).toBe('failed');
      expect(body.category).toBeUndefined();
      expect(body.advice).toBeUndefined();
      expect(body.attempts).toEqual([
        { path: 'primary', status: 'overloaded', computeMs: 20 },
        { path: 'fallback', status: 'failed', computeMs: 30 },
      ]);
      expect(body.ttftMs).toBeNull();
      expect(body.quality).toBe('not_evaluated');
      expect(body.metrics).toEqual({
        validSubmissions: 1,
        availability: { numerator: 0, denominator: 1, value: 0 },
        quality: { numerator: 0, denominator: 0, value: null, notEvaluated: 1 },
        simulatedGoodput: { effectiveMs: 0, totalMs: 50, value: 0 },
      });
    });
  });

  it('G4: unknown input returns 其他 with a generic advice and no quality evaluation', async () => {
    await withApp(async (app) => {
      const response = await submit(app, '编号 ALPHA-001');
      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.outcome).toBe('success');
      expect(body.category).toBe('其他');
      expect(body.advice.trim().length).toBeGreaterThan(0);
      expect(body.ttftMs).toBe(30);
      expect(body.quality).toBe('not_evaluated');
      expect(body.metrics).toEqual({
        validSubmissions: 1,
        availability: { numerator: 1, denominator: 1, value: 1 },
        quality: { numerator: 0, denominator: 0, value: null, notEvaluated: 1 },
        simulatedGoodput: { effectiveMs: 0, totalMs: 30, value: 0 },
      });
    });
  });

  it('G6: quality failure injected through the engine is reported without changing outcome', async () => {
    const engine = createDemoEngine({
      classifier: () => ({ category: '其他', advice: '测试注入：强制错误类别' }),
    });

    await withApp(async (app) => {
      const response = await submit(app, '导出报表太慢');
      expect(response.statusCode).toBe(200);

      const body = response.json();
      expect(body.outcome).toBe('success');
      expect(body.category).toBe('其他');
      expect(body.advice).toBe('测试注入：强制错误类别');
      expect(body.quality).toBe('failed');
      expect(body.metrics.quality).toEqual({ numerator: 0, denominator: 1, value: 0, notEvaluated: 0 });
      expect(body.metrics.simulatedGoodput).toEqual({ effectiveMs: 0, totalMs: 30, value: 0 });
    }, engine);
  });

  it('G5: empty or whitespace-only input returns 400 and leaves state untouched', async () => {
    await withApp(async (app) => {
      for (const text of ['', '   ']) {
        const response = await submit(app, text);
        expect(response.statusCode).toBe(400);
        expect(response.json()).toEqual({ error: 'empty_input', message: '请输入反馈内容' });
      }

      const emptyState = (await app.inject({ method: 'GET', url: '/api/demo-state' })).json();
      expect(emptyState).toEqual({ records: [], metrics: EMPTY_METRICS });

      await submit(app, '导出报表太慢');
      const before = (await app.inject({ method: 'GET', url: '/api/demo-state' })).json();

      const invalid = await submit(app, '  ');
      expect(invalid.statusCode).toBe(400);
      const after = (await app.inject({ method: 'GET', url: '/api/demo-state' })).json();
      expect(after).toEqual(before);
      expect(after.records).toHaveLength(1);
    });
  });

  it('rejects malformed payloads with 400 and structured errors', async () => {
    await withApp(async (app) => {
      const missingText = await app.inject({
        method: 'POST',
        url: '/api/feedback',
        payload: { routes: NORMAL_ROUTES },
      });
      expect(missingText.statusCode).toBe(400);
      expect(missingText.json()).toEqual({ error: 'invalid_text', message: '反馈内容必须是文本' });

      const badRoutes = await app.inject({
        method: 'POST',
        url: '/api/feedback',
        payload: { text: '导出报表太慢', routes: { primary: 'down', fallback: 'normal' } },
      });
      expect(badRoutes.statusCode).toBe(400);
      expect(badRoutes.json()).toEqual({ error: 'invalid_routes', message: '路由状态无效' });

      const missingRoutes = await app.inject({
        method: 'POST',
        url: '/api/feedback',
        payload: { text: '导出报表太慢' },
      });
      expect(missingRoutes.statusCode).toBe(400);
      expect(missingRoutes.json()).toEqual({ error: 'invalid_routes', message: '路由状态无效' });

      const malformed = await app.inject({
        method: 'POST',
        url: '/api/feedback',
        headers: { 'content-type': 'application/json' },
        payload: '{"text":',
      });
      expect(malformed.statusCode).toBe(400);
      expect(malformed.json()).toEqual({ error: 'invalid_body', message: '请求体格式无效' });

      const state = (await app.inject({ method: 'GET', url: '/api/demo-state' })).json();
      expect(state).toEqual({ records: [], metrics: EMPTY_METRICS });
    });
  });

  it('trims submitted text before classification and stores the trimmed input', async () => {
    await withApp(async (app) => {
      const response = await submit(app, '  导出报表太慢  ');
      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.input).toBe('导出报表太慢');
      expect(body.category).toBe('性能');
      expect(body.quality).toBe('passed');
    });
  });

  it('aggregates G1-G4 via API, supports reset, and only counts submissions after reset', async () => {
    await withApp(async (app) => {
      await submit(app, '导出报表太慢', NORMAL_ROUTES);
      await submit(app, '导出报表太慢', FALLBACK_ROUTES);
      await submit(app, '导出报表太慢', FAILED_ROUTES);
      await submit(app, '编号 ALPHA-001', NORMAL_ROUTES);

      const mixed = (await app.inject({ method: 'GET', url: '/api/demo-state' })).json();
      expect(mixed.records).toHaveLength(4);
      expect(mixed.metrics.validSubmissions).toBe(4);
      expect(mixed.metrics.availability).toEqual({ numerator: 3, denominator: 4, value: 0.75 });
      expect(mixed.metrics.quality).toEqual({
        numerator: 2,
        denominator: 2,
        value: 1,
        notEvaluated: 2,
      });
      expect(mixed.metrics.simulatedGoodput).toEqual({ effectiveMs: 60, totalMs: 160, value: 0.375 });

      const reset = await app.inject({ method: 'POST', url: '/api/reset' });
      expect(reset.statusCode).toBe(200);
      expect(reset.json()).toEqual({ records: [], metrics: EMPTY_METRICS });

      const afterReset = (await app.inject({ method: 'GET', url: '/api/demo-state' })).json();
      expect(afterReset).toEqual({ records: [], metrics: EMPTY_METRICS });

      await submit(app, '导出报表太慢', NORMAL_ROUTES);
      const single = (await app.inject({ method: 'GET', url: '/api/demo-state' })).json();
      expect(single.records).toHaveLength(1);
      expect(single.metrics).toEqual({
        validSubmissions: 1,
        availability: { numerator: 1, denominator: 1, value: 1 },
        quality: { numerator: 1, denominator: 1, value: 1, notEvaluated: 0 },
        simulatedGoodput: { effectiveMs: 30, totalMs: 30, value: 1 },
      });
    });
  });

  it('keeps state isolated between server instances', async () => {
    await withApp(async (first) => {
      await submit(first, '导出报表太慢');
    });

    await withApp(async (second) => {
      const state = (await second.inject({ method: 'GET', url: '/api/demo-state' })).json();
      expect(state).toEqual({ records: [], metrics: EMPTY_METRICS });
    });
  });
});
