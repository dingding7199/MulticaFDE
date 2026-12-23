import type { SubmissionResult } from '../core/contracts.js';
import { fallbackReason, formatTtft, formatTrace, qualityLabel } from './display.js';

export type ResultPhase = 'idle' | 'loading' | 'done' | 'transport-error';

type Props = {
  phase: ResultPhase;
  result: SubmissionResult | null;
  transportMessage: string | null;
};

function AttemptTrace({ result }: { result: SubmissionResult }) {
  const reason = fallbackReason(result.attempts);
  return (
    <div className="trace">
      <span className="field-label">路径轨迹（模拟）</span>
      <span className="trace-text">{formatTrace(result.attempts)}</span>
      {reason ? <span className="trace-reason">回退原因：{reason}</span> : null}
    </div>
  );
}

function ResultFacts({ result }: { result: SubmissionResult }) {
  return (
    <dl className="result-facts">
      <div>
        <dt>模拟首输出耗时</dt>
        <dd>{formatTtft(result.ttftMs)}</dd>
      </div>
      <div>
        <dt>质量判定</dt>
        <dd className={`quality quality-${result.quality}`}>{qualityLabel(result.quality)}</dd>
      </div>
    </dl>
  );
}

export function ResultPanel({ phase, result, transportMessage }: Props) {
  return (
    <section className="panel result-panel" aria-live="polite" aria-label="本次结果">
      <h2>本次结果</h2>
      {phase === 'idle' ? (
        <p className="muted">选择路由状态并输入反馈后提交。</p>
      ) : null}
      {phase === 'loading' ? (
        <div className="loading">
          <p>本地模拟处理中…</p>
          <div className="skeleton skeleton-wide" aria-hidden="true" />
          <div className="skeleton" aria-hidden="true" />
          <div className="skeleton skeleton-narrow" aria-hidden="true" />
        </div>
      ) : null}
      {phase === 'transport-error' ? (
        <div className="notice notice-error">
          <p className="notice-title">本地服务未响应，无法提交</p>
          {transportMessage ? <p className="muted">{transportMessage}</p> : null}
          <p>请先启动本地服务：<code>npm run dev</code>（或 <code>npm run dev:server</code>），然后重试。已输入内容保留。</p>
        </div>
      ) : null}
      {phase === 'done' && result ? (
        result.outcome === 'success' ? (
          <div className="result-success">
            <p className="result-category">
              <span className="field-label">类别</span>
              <strong>{result.category}</strong>
            </p>
            <p className="result-advice">
              <span className="field-label">处理建议</span>
              {result.advice}
            </p>
            <AttemptTrace result={result} />
            <ResultFacts result={result} />
          </div>
        ) : (
          <div className="result-failed">
            <p className="notice-title">本次未得到分类结果</p>
            <AttemptTrace result={result} />
            <ResultFacts result={result} />
            <p className="muted">将路由状态切回正常后可重试。</p>
          </div>
        )
      ) : null}
    </section>
  );
}
