import { useEffect, useRef, useState } from 'react';

type Props = {
  onReset: () => Promise<{ ok: boolean; error?: string }>;
};

const CONFIRM_TIMEOUT_MS = 5000;

// 两步确认：首次点击进入「确认重置」，5 秒无操作自动恢复；Esc 取消，Enter 确认。
export function ResetControl({ onReset }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasBusy = useRef(false);

  useEffect(() => {
    if (!confirming) {
      return;
    }
    const timer = window.setTimeout(() => setConfirming(false), CONFIRM_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [confirming]);

  // 请求结束、按钮重新可用后再归还焦点；禁用期间 focus() 不生效。
  useEffect(() => {
    if (wasBusy.current && !busy) {
      buttonRef.current?.focus();
    }
    wasBusy.current = busy;
  }, [busy]);

  async function handleClick() {
    if (!confirming) {
      setError(null);
      setConfirming(true);
      return;
    }
    setConfirming(false);
    setBusy(true);
    const outcome = await onReset();
    setBusy(false);
    setError(outcome.ok ? null : (outcome.error ?? '重置未生效'));
  }

  return (
    <div className="reset-control">
      <button
        ref={buttonRef}
        type="button"
        className={`button button-reset${confirming ? ' button-danger' : ''}`}
        disabled={busy}
        aria-busy={busy}
        onClick={handleClick}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && confirming) {
            event.preventDefault();
            setConfirming(false);
          }
        }}
      >
        {busy ? '重置中…' : confirming ? '确认重置' : '重置记录与指标'}
      </button>
      {error ? (
        <p className="reset-error" role="alert">
          重置未生效：{error}。记录与指标保持原样。
        </p>
      ) : null}
    </div>
  );
}
