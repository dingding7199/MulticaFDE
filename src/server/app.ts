import Fastify, { type FastifyInstance } from 'fastify';

export function buildServer(options: { logger?: boolean } = {}): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? false });

  app.get('/api/health', async () => ({
    status: 'ok',
    service: 'feedback-demo-server',
  }));

  return app;
}
