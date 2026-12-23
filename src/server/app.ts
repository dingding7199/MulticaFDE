import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import {
  createDefaultDemoEngine,
  EmptyFeedbackError,
  type DemoEngine,
  type RouteControl,
} from '../core/index.js';

export type BuildServerOptions = {
  logger?: boolean;
  engine?: DemoEngine;
};

const PRIMARY_VALUES: readonly RouteControl['primary'][] = ['normal', 'overloaded'];
const FALLBACK_VALUES: readonly RouteControl['fallback'][] = ['normal', 'failed'];

function isRouteControl(value: unknown): value is RouteControl {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    PRIMARY_VALUES.includes(candidate.primary as RouteControl['primary']) &&
    FALLBACK_VALUES.includes(candidate.fallback as RouteControl['fallback'])
  );
}

export function buildServer(options: BuildServerOptions = {}): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? false });
  const engine = options.engine ?? createDefaultDemoEngine();

  app.get('/api/health', async () => ({
    status: 'ok',
    service: 'feedback-demo-server',
  }));

  app.post('/api/feedback', async (request, reply) => {
    const body = request.body;
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return reply.status(400).send({ error: 'invalid_body', message: '请求体格式无效' });
    }

    const { text, routes } = body as { text?: unknown; routes?: unknown };
    if (typeof text !== 'string') {
      return reply.status(400).send({ error: 'invalid_text', message: '反馈内容必须是文本' });
    }
    if (text.trim() === '') {
      return reply.status(400).send({ error: 'empty_input', message: '请输入反馈内容' });
    }
    if (!isRouteControl(routes)) {
      return reply.status(400).send({ error: 'invalid_routes', message: '路由状态无效' });
    }

    try {
      const result = await engine.submit({ text, routes });
      return reply.status(200).send(result);
    } catch (error) {
      if (error instanceof EmptyFeedbackError) {
        return reply.status(400).send({ error: 'empty_input', message: error.message });
      }
      throw error;
    }
  });

  app.get('/api/demo-state', async () => engine.snapshot());

  app.post('/api/reset', async () => {
    engine.reset();
    return engine.snapshot();
  });

  app.setErrorHandler((error: FastifyError, _request, reply) => {
    const statusCode = typeof error.statusCode === 'number' ? error.statusCode : 500;
    if (statusCode === 400) {
      reply.status(400).send({ error: 'invalid_body', message: '请求体格式无效' });
      return;
    }
    if (statusCode >= 400 && statusCode < 500) {
      reply.status(statusCode).send({ error: 'invalid_request', message: error.message });
      return;
    }
    reply.status(500).send({ error: 'internal_error', message: '本地服务内部错误' });
  });

  return app;
}
