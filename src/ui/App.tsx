import { useEffect, useRef, useState } from 'react';
import type { MetricsSnapshot, SubmissionResult } from '../core/contracts.js';
import { EmptyInputError, fetchDemoState, resetDemo, submitFeedback, TransportError } from './api.js';
import { EMPTY_INPUT_TEXT, ROUTE_OPTIONS, type RouteMode } from './display.js';
import { MetricsPanel } from './MetricsPanel.js';
import { RecordsPanel } from './RecordsPanel.js';
import { ResetControl } from './ResetControl.js';
import { ResultPanel, type ResultPhase } from './ResultPanel.js';
import { RouteSelector } from './RouteSelector.js';

function routesForMode(mode: RouteMode) {
  const option = ROUTE_OPTIONS.find((candidate) => candidate.mode === mode);
  return (option ?? ROUTE_OPTIONS[0]!).routes;
}

export function App() {
  const [text, setText] = useState('');
  const [routeMode, setRouteMode] = useState<RouteMode>('primary-normal');
  const [phase, setPhase] = useState<ResultPhase>('idle');
  const [lastResult, setLastResult] = useState<SubmissionResult | null>(null);
  const [transportMessage, setTransportMessage] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [records, setRecords] = useState<SubmissionResult[]>([]);
  const [metrics, setMetrics] = useState<MetricsSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let cancelled = false;
    fetchDemoState()
      .then((state) => {
        if (!cancelled) {
          setRecords(state.records);
          setMetrics(state.metrics);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError('本地服务未响应，暂无法读取已有记录与指标。');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function refreshState() {
    try {
      const state = await fetchDemoState();
      setRecords(state.records);
      setMetrics(state.metrics);
      setLoadError(null);
    } catch {
      // 快照刷新失败不影响本次结果展示；记录列表可能短暂滞后。
      setLoadError('本地服务未响应，记录列表可能不是最新。');
    }
  }

  async function handleSubmit() {
    if (phase === 'loading') {
      return;
    }
    if (text.trim() === '') {
      setValidationError(EMPTY_INPUT_TEXT);
      textareaRef.current?.focus();
      return;
    }
    setValidationError(null);
    setTransportMessage(null);
    setPhase('loading');
    try {
      const result = await submitFeedback(text, routesForMode(routeMode));
      setLastResult(result);
      setMetrics(result.metrics);
      setPhase('done');
      setRecords((previous) =>
        previous.some((record) => record.requestId === result.requestId)
          ? previous
          : [...previous, result],
      );
      await refreshState();
    } catch (error) {
      if (error instanceof EmptyInputError) {
        setValidationError(EMPTY_INPUT_TEXT);
        setPhase('idle');
        textareaRef.current?.focus();
        return;
      }
      setTransportMessage(
        error instanceof TransportError ? error.message : '本地服务未响应',
      );
      setPhase('transport-error');
    }
  }

  async function handleReset(): Promise<{ ok: boolean; error?: string }> {
    try {
      await resetDemo();
      setRecords([]);
      setMetrics(null);
      setLastResult(null);
      setPhase('idle');
      setTransportMessage(null);
      setLoadError(null);
      setAnnouncement('已重置，记录与指标已清空');
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : '本地服务未响应' };
    }
  }

  const loading = phase === 'loading';

  return (
    <main className="shell">
      <header className="shell-header">
        <h1>客户反馈分类 demo</h1>
        <span className="badge">本地 demo / 模拟</span>
      </header>
      <div className="columns">
        <div className="col col-left">
          <section className="panel input-panel" aria-label="反馈输入">
            <label className="input-label" htmlFor="feedback-input">
              反馈内容
            </label>
            <textarea
              id="feedback-input"
              ref={textareaRef}
              value={text}
              rows={3}
              placeholder="例如：导出报表太慢"
              aria-describedby={validationError ? 'feedback-error' : undefined}
              aria-invalid={validationError ? true : undefined}
              onChange={(event) => {
                setText(event.target.value);
                if (validationError) {
                  setValidationError(null);
                }
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void handleSubmit();
                }
              }}
            />
            {validationError ? (
              <p id="feedback-error" className="field-error" role="alert">
                {validationError}
              </p>
            ) : null}
            <button
              type="button"
              className="button button-primary"
              disabled={loading}
              aria-busy={loading}
              onClick={() => void handleSubmit()}
            >
              {loading ? '提交中…' : '提交'}
            </button>
          </section>
          <RouteSelector mode={routeMode} disabled={loading} onChange={setRouteMode} />
          <ResultPanel phase={phase} result={lastResult} transportMessage={transportMessage} />
        </div>
        <div className="col col-right">
          <div className="side-header">
            <h2>记录与指标</h2>
            <ResetControl onReset={handleReset} />
          </div>
          {loadError ? (
            <p className="notice notice-warning" role="status">
              {loadError}
            </p>
          ) : null}
          <MetricsPanel metrics={metrics} />
          <RecordsPanel records={records} />
        </div>
      </div>
      <section className="panel caliber-panel" aria-label="口径声明">
        <h2>口径声明（本地模拟）</h2>
        <ul>
          <li>首输出耗时（TTFT）为模拟首输出耗时代理，从接受有效提交计至首个模拟输出事件，不是真实模型 token 的 TTFT。</li>
          <li>模拟 goodput 为教学代理：模拟有效计算时间 / 模拟总计算时间，不代表真实硬件利用率或生产 ML goodput。</li>
          <li>质量判定为固定黄金样例的类别比较与建议非空结构检查，不是概率评估、幻觉率或语义质量判断。</li>
          <li>分类、路由、记录与指标均为本地虚构样例和可控模拟，不连接真实客户数据、模型或生产系统。</li>
        </ul>
      </section>
      <div className="visually-hidden" aria-live="polite">
        {announcement}
      </div>
    </main>
  );
}
