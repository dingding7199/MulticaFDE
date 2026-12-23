import type { MetricsSnapshot } from '../core/contracts.js';
import { formatMs, formatPercent } from './display.js';

type Props = {
  metrics: MetricsSnapshot | null;
};

type RatioRowProps = {
  label: string;
  numerator: string;
  denominator: string;
  percent: string;
  note?: string;
};

function RatioRow({ label, numerator, denominator, percent, note }: RatioRowProps) {
  return (
    <div className="metric-row">
      <span className="metric-label">{label}</span>
      <span className="metric-value">
        {numerator} / {denominator} = <strong>{percent}</strong>
        {note ? <span className="metric-note">{note}</span> : null}
      </span>
    </div>
  );
}

// metrics 为 null 表示尚未取得快照（初始 / 重置后），各零分母位显示「无数据」。
export function MetricsPanel({ metrics }: Props) {
  const validSubmissions = metrics?.validSubmissions ?? 0;
  const successCount = metrics?.availability.numerator ?? 0;
  const failedCount = validSubmissions - successCount;
  const availability = metrics?.availability ?? { numerator: 0, denominator: 0, value: null };
  const quality = metrics?.quality ?? { numerator: 0, denominator: 0, value: null, notEvaluated: 0 };
  const goodput = metrics?.simulatedGoodput ?? { effectiveMs: 0, totalMs: 0, value: null };

  return (
    <section className="panel metrics-panel" aria-label="指标（重置以来，模拟）">
      <h3>指标（重置以来 · 模拟）</h3>
      <div className="metric-counts">
        <span>有效提交 <strong>{validSubmissions}</strong> 次</span>
        <span>成功 <strong>{successCount}</strong> 次</span>
        <span>失败 <strong>{failedCount}</strong> 次</span>
      </div>
      <RatioRow
        label="可用性（成功数 / 有效提交数）"
        numerator={String(availability.numerator)}
        denominator={String(availability.denominator)}
        percent={formatPercent(availability.value)}
      />
      <RatioRow
        label="质量通过率（通过数 / 已评估数）"
        numerator={String(quality.numerator)}
        denominator={String(quality.denominator)}
        percent={formatPercent(quality.value)}
        note={`未评估 ${quality.notEvaluated} 条`}
      />
      <RatioRow
        label="模拟 goodput（有效计算 / 总计算）"
        numerator={formatMs(goodput.effectiveMs)}
        denominator={formatMs(goodput.totalMs)}
        percent={formatPercent(goodput.value)}
      />
    </section>
  );
}
