import { ROUTE_OPTIONS, type RouteMode } from './display.js';

type Props = {
  mode: RouteMode;
  disabled: boolean;
  onChange: (mode: RouteMode) => void;
};

// 原生 radio 组：方向键切换由浏览器提供，语义即 radiogroup。
export function RouteSelector({ mode, disabled, onChange }: Props) {
  const selected = ROUTE_OPTIONS.find((option) => option.mode === mode) ?? ROUTE_OPTIONS[0];
  return (
    <fieldset className="route-selector">
      <legend>模拟路由状态（下一次提交生效）</legend>
      <div className="segmented" role="presentation">
        {ROUTE_OPTIONS.map((option) => (
          <label
            key={option.mode}
            className={`segment${option.mode === mode ? ' segment-active' : ''}`}
          >
            <input
              type="radio"
              name="route-mode"
              value={option.mode}
              checked={option.mode === mode}
              disabled={disabled}
              onChange={() => onChange(option.mode)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      <p className="route-hint">{selected ? selected.hint : ''}</p>
    </fieldset>
  );
}
