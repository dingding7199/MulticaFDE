import type { SubmissionResult } from '../core/contracts.js';
import {
  attemptStatusLabel,
  fallbackReason,
  formatMs,
  formatTrace,
  formatTtft,
  outcomeLabel,
  pathLabel,
  qualityLabel,
} from './display.js';

type Props = {
  records: SubmissionResult[];
};

export function RecordsPanel({ records }: Props) {
  // 服务端按提交顺序保存；展示倒序（最新在上）。
  const ordered = [...records].reverse();
  return (
    <section className="panel records-panel" aria-label="提交记录">
      <h3>提交记录</h3>
      {ordered.length === 0 ? (
        <p className="muted">暂无记录。提交一条反馈后，这里会按最新在上的顺序列出每次有效提交。</p>
      ) : (
        <ol className="record-list">
          {ordered.map((record, index) => {
            const seq = records.length - index;
            const reason = fallbackReason(record.attempts);
            return (
              <li key={record.requestId} className={`record record-${record.outcome}`}>
                <details>
                  <summary>
                    <span className="record-seq">#{seq}</span>
                    <span className="record-text">{record.input}</span>
                    <span className={`record-outcome outcome-${record.outcome}`}>
                      {outcomeLabel(record.outcome)}
                    </span>
                    <span className="record-ttft">首输出 {formatTtft(record.ttftMs)}</span>
                    <span className={`quality quality-${record.quality}`}>
                      质量 {qualityLabel(record.quality)}
                    </span>
                  </summary>
                  <div className="record-detail">
                    <p>
                      <span className="field-label">路径轨迹（模拟）</span>
                      {formatTrace(record.attempts)}
                    </p>
                    {reason ? (
                      <p>
                        <span className="field-label">回退原因</span>
                        {reason}
                      </p>
                    ) : null}
                    <ul className="attempt-list">
                      {record.attempts.map((attempt, attemptIndex) => (
                        <li key={`${record.requestId}-${attemptIndex}`}>
                          {pathLabel(attempt.path)} · {attemptStatusLabel(attempt.status)} ·
                          模拟计算 {formatMs(attempt.computeMs)}
                        </li>
                      ))}
                    </ul>
                    {record.outcome === 'success' ? (
                      <p>
                        <span className="field-label">类别 / 建议</span>
                        {record.category} ／ {record.advice}
                      </p>
                    ) : null}
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
