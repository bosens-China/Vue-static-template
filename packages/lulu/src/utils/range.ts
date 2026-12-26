export function clampRangeValue(value: number, min: number, max: number, step = 1): number {
  const lo = Math.min(min, max)
  const hi = Math.max(min, max)
  const safeStep = step > 0 && Number.isFinite(step) ? step : 1
  if (!Number.isFinite(value)) {
    return lo
  }
  const bounded = Math.min(hi, Math.max(lo, value))
  const steps = Math.round((bounded - lo) / safeStep)
  const snapped = lo + steps * safeStep
  const clamped = Math.min(hi, Math.max(lo, snapped))
  return Number(clamped.toFixed(6))
}

export function computeRangePercent(value: number, min: number, max: number): number {
  const lo = Math.min(min, max)
  const hi = Math.max(min, max)
  if (hi === lo) {
    return 0
  }
  const clamped = Math.min(hi, Math.max(lo, Number.isFinite(value) ? value : lo))
  return Number((((clamped - lo) / (hi - lo)) * 100).toFixed(2))
}
