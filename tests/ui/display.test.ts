import { describe, expect, it } from 'vitest';
import type { PathAttempt } from '../../src/core/contracts.js';
import {
  fallbackReason,
  formatFraction,
  formatMs,
  formatPercent,
  formatTrace,
  formatTtft,
  outcomeLabel,
  qualityLabel,
  ROUTE_OPTIONS,
} from '../../src/ui/display.js';

describe('formatPercent', () => {
  it('把比值渲染为百分比并保留一位小数精度', () => {
    expect(formatPercent(1)).toBe('100%');
    expect(formatPercent(0.75)).toBe('75%');
    expect(formatPercent(0.375)).toBe('37.5%');
    expect(formatPercent(0.6)).toBe('60%');
    expect(formatPercent(0)).toBe('0%');
  });

  it('value 为 null（零分母）时显示「无数据」', () => {
    expect(formatPercent(null)).toBe('无数据');
  });
});

describe('formatTtft', () => {
  it('数值渲染为 ms，null 渲染为「不适用」', () => {
    expect(formatTtft(30)).toBe('30ms');
    expect(formatTtft(50)).toBe('50ms');
    expect(formatTtft(null)).toBe('不适用');
  });
});

describe('qualityLabel', () => {
  it('三值映射为固定中文文案', () => {
    expect(qualityLabel('passed')).toBe('通过');
    expect(qualityLabel('failed')).toBe('不通过');
    expect(qualityLabel('not_evaluated')).toBe('未评估');
  });
});

describe('formatTrace / fallbackReason', () => {
  const g1: PathAttempt[] = [{ path: 'primary', status: 'success', computeMs: 30 }];
  const g2: PathAttempt[] = [
    { path: 'primary', status: 'overloaded', computeMs: 20 },
    { path: 'fallback', status: 'success', computeMs: 30 },
  ];
  const g3: PathAttempt[] = [
    { path: 'primary', status: 'overloaded', computeMs: 20 },
    { path: 'fallback', status: 'failed', computeMs: 30 },
  ];

  it('按固定夹具渲染轨迹文本', () => {
    expect(formatTrace(g1)).toBe('主路径 成功 30ms');
    expect(formatTrace(g2)).toBe('主路径 过载 20ms → 回退 成功 30ms');
    expect(formatTrace(g3)).toBe('主路径 过载 20ms → 回退 失败 30ms');
  });

  it('主路径过载后进入回退时给出回退原因，否则为 null', () => {
    expect(fallbackReason(g1)).toBeNull();
    expect(fallbackReason(g2)).toBe('主路径过载');
    expect(fallbackReason(g3)).toBe('主路径过载');
    expect(fallbackReason([])).toBeNull();
  });
});

describe('ROUTE_OPTIONS', () => {
  it('三个选项映射到冻结契约的 RouteControl', () => {
    expect(ROUTE_OPTIONS.map((option) => option.routes)).toEqual([
      { primary: 'normal', fallback: 'normal' },
      { primary: 'overloaded', fallback: 'normal' },
      { primary: 'overloaded', fallback: 'failed' },
    ]);
  });

  it('默认选项为主路径正常', () => {
    expect(ROUTE_OPTIONS[0]?.mode).toBe('primary-normal');
  });
});

describe('其余展示映射', () => {
  it('分子分母与单位保持可复核', () => {
    expect(formatFraction({ numerator: 3, denominator: 4, value: 0.75 })).toBe('3 / 4');
    expect(formatFraction({ numerator: 0, denominator: 0, value: null })).toBe('0 / 0');
    expect(formatMs(160)).toBe('160ms');
    expect(outcomeLabel('success')).toBe('成功');
    expect(outcomeLabel('failed')).toBe('失败');
  });
});
