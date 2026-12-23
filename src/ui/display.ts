// 纯展示映射：只把后端 DTO 转成中文文案，不在浏览器重算业务规则或指标。
import type { PathAttempt, Quality, Ratio, RouteControl } from '../core/contracts.js';

export type RouteMode = 'primary-normal' | 'fallback-success' | 'both-failed';

export type RouteOption = {
  mode: RouteMode;
  label: string;
  hint: string;
  routes: RouteControl;
};

export const ROUTE_OPTIONS: RouteOption[] = [
  {
    mode: 'primary-normal',
    label: '主路径正常',
    hint: '主路径成功，记录 1 次尝试。',
    routes: { primary: 'normal', fallback: 'normal' },
  },
  {
    mode: 'fallback-success',
    label: '主路径过载（自动回退）',
    hint: '主路径过载后自动切至回退并成功，记录 2 次尝试，仍只算 1 次有效提交。',
    routes: { primary: 'overloaded', fallback: 'normal' },
  },
  {
    mode: 'both-failed',
    label: '主路径过载且回退失败',
    hint: '两条路径均无输出，展示明确错误，记录 2 次尝试，算 1 次失败。',
    routes: { primary: 'overloaded', fallback: 'failed' },
  },
];

export const NO_DATA_TEXT = '无数据';
export const TTFT_NA_TEXT = '不适用';
export const EMPTY_INPUT_TEXT = '请输入反馈内容';

export function formatMs(ms: number): string {
  return `${ms}ms`;
}

export function formatTtft(ttftMs: number | null): string {
  return ttftMs === null ? TTFT_NA_TEXT : formatMs(ttftMs);
}

export function qualityLabel(quality: Quality): string {
  switch (quality) {
    case 'passed':
      return '通过';
    case 'failed':
      return '不通过';
    case 'not_evaluated':
      return '未评估';
  }
}

export function pathLabel(path: PathAttempt['path']): string {
  return path === 'primary' ? '主路径' : '回退';
}

export function attemptStatusLabel(status: PathAttempt['status']): string {
  switch (status) {
    case 'success':
      return '成功';
    case 'overloaded':
      return '过载';
    case 'failed':
      return '失败';
  }
}

export function formatAttempt(attempt: PathAttempt): string {
  return `${pathLabel(attempt.path)} ${attemptStatusLabel(attempt.status)} ${formatMs(attempt.computeMs)}`;
}

export function formatTrace(attempts: PathAttempt[]): string {
  return attempts.map(formatAttempt).join(' → ');
}

// 回退原因是对尝试轨迹的展示映射：主路径过载后进入回退即视为「主路径过载」。
export function fallbackReason(attempts: PathAttempt[]): string | null {
  const first = attempts[0];
  if (first && first.path === 'primary' && first.status === 'overloaded' && attempts.length > 1) {
    return '主路径过载';
  }
  return null;
}

// value 为 numerator/denominator 的比值（0–1）；null 表示分母为 0。
export function formatPercent(value: number | null): string {
  if (value === null) {
    return NO_DATA_TEXT;
  }
  const rounded = Math.round(value * 1000) / 10;
  return `${rounded}%`;
}

export function formatFraction(ratio: Ratio): string {
  return `${ratio.numerator} / ${ratio.denominator}`;
}

export function outcomeLabel(outcome: 'success' | 'failed'): string {
  return outcome === 'success' ? '成功' : '失败';
}
