import type { BuildTimingsSummary, PhaseTiming } from '../../types.js'

export interface PhaseTimingInfo {
  count?: number
  detail?: string
}

export interface TimingRecorder {
  readonly enabled: boolean
  /** Starts timing `phase`; call the returned function to stop and record it. */
  start: (phase: string) => (info?: PhaseTimingInfo) => void
  /** Clears all recorded phases (watch-mode rebuilds). */
  reset: () => void
  /** Phases in first-recorded order, or `undefined` when timing is disabled. */
  summary: () => BuildTimingsSummary | undefined
}

const NOOP_STOP = (): void => {}

const DISABLED_RECORDER: TimingRecorder = {
  enabled: false,
  start: () => NOOP_STOP,
  reset: NOOP_STOP,
  summary: () => undefined,
}

/** `VUE_STATIC_TIMINGS=1` (or `true`) turns build timings on without touching the config. */
export function isTimingsEnvEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const value = env.VUE_STATIC_TIMINGS?.trim().toLowerCase()
  return value === '1' || value === 'true'
}

/**
 * Creates a phase timing recorder. A disabled recorder never calls `performance.now()` and
 * allocates nothing, so leaving the hooks in hot paths costs only a no-op call.
 * Repeated phases accumulate: durations and counts are summed, the last `detail` wins.
 */
export function createTimingRecorder(enabled: boolean): TimingRecorder {
  if (!enabled) return DISABLED_RECORDER
  const phases = new Map<string, PhaseTiming>()
  return {
    enabled: true,
    start(phase) {
      const startedAt = performance.now()
      return (info) => {
        const durationMs = performance.now() - startedAt
        const prev = phases.get(phase)
        const count = info?.count === undefined ? prev?.count : (prev?.count ?? 0) + info.count
        const next: PhaseTiming = { phase, durationMs: (prev?.durationMs ?? 0) + durationMs }
        if (count !== undefined) next.count = count
        const detail = info?.detail ?? prev?.detail
        if (detail !== undefined) next.detail = detail
        phases.set(phase, next)
      }
    },
    reset() {
      phases.clear()
    },
    summary() {
      const list = [...phases.values()].map((item) => ({ ...item }))
      return { phases: list, totalMs: list.reduce((sum, item) => sum + item.durationMs, 0) }
    },
  }
}
