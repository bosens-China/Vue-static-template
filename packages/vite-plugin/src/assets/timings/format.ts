import type { BuildTimingsSummary } from '../../types.js'

export function formatDuration(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${ms.toFixed(1)} ms`
}

/** Renders a compact, column-aligned breakdown table (no trailing newline). */
export function formatTimings(summary: BuildTimingsSummary, title = 'timings'): string {
  const rows = summary.phases.map((item) => ({
    phase: item.phase,
    time: formatDuration(item.durationMs),
    count: item.count === undefined ? '' : String(item.count),
    detail: item.detail ?? '',
  }))
  const total = { phase: 'total', time: formatDuration(summary.totalMs), count: '', detail: '' }
  const all = [...rows, total]
  const phaseWidth = Math.max(...all.map((row) => row.phase.length))
  const timeWidth = Math.max(...all.map((row) => row.time.length))
  const countWidth = Math.max(...all.map((row) => row.count.length))
  const line = (row: (typeof all)[number]): string =>
    `  ${row.phase.padEnd(phaseWidth)}  ${row.time.padStart(timeWidth)}  ${row.count.padStart(countWidth)}  ${row.detail}`.trimEnd()
  return [`[vue-static] ${title}`, ...rows.map(line), line(total)].join('\n')
}
