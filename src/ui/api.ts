// HTTP 客户端：只调用后端 API 并返回 DTO；业务双失败是 200 的 outcome: failed。
import type { MetricsSnapshot, RouteControl, SubmissionResult } from '../core/contracts.js';

export type DemoState = {
  records: SubmissionResult[];
  metrics: MetricsSnapshot;
};

// 传输层失败（网络不通或 5xx），与业务失败严格区分。
export class TransportError extends Error {
  constructor(message = '本地服务未响应') {
    super(message);
    this.name = 'TransportError';
  }
}

// 服务端 400：空输入校验，与前端校验使用同一文案。
export class EmptyInputError extends Error {
  constructor() {
    super('请输入反馈内容');
    this.name = 'EmptyInputError';
  }
}

async function requestJson(path: string, init?: RequestInit): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new TransportError();
  }
  if (response.status === 400) {
    throw new EmptyInputError();
  }
  if (!response.ok) {
    throw new TransportError(`本地服务未响应（HTTP ${response.status}）`);
  }
  try {
    return await response.json();
  } catch {
    throw new TransportError('本地服务返回了无法解析的响应');
  }
}

function isDemoState(value: unknown): value is DemoState {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as { records?: unknown; metrics?: unknown };
  return Array.isArray(candidate.records) && typeof candidate.metrics === 'object' && candidate.metrics !== null;
}

export async function fetchDemoState(): Promise<DemoState> {
  const body = await requestJson('/api/demo-state');
  if (!isDemoState(body)) {
    throw new TransportError('本地服务返回了不符合契约的状态快照');
  }
  return body;
}

export async function submitFeedback(text: string, routes: RouteControl): Promise<SubmissionResult> {
  const body = await requestJson('/api/feedback', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text, routes }),
  });
  if (typeof body !== 'object' || body === null || !('outcome' in body)) {
    throw new TransportError('本地服务返回了不符合契约的提交结果');
  }
  return body as SubmissionResult;
}

export async function resetDemo(): Promise<void> {
  await requestJson('/api/reset', { method: 'POST' });
}
