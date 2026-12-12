/** 1234 → "1,234" · 0.5 → "0.5" */
export function formatNumber(value: number, fractionDigits = 0) {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

/** 95 → "1m 35s" · 3700 → "1h 01m" · 12 → "12s" */
export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m`;
}

/** 0.934 → "93.4%" */
export function formatPercent(ratio: number, fractionDigits = 0) {
  return `${(ratio * 100).toFixed(fractionDigits)}%`;
}
