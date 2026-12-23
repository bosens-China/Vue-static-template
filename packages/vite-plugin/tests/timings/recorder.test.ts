import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatDuration, formatTimings } from '../../src/assets/timings/format.js'
import { createTimingRecorder, isTimingsEnvEnabled } from '../../src/assets/timings/recorder.js'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('timing recorder', () => {
  it('never touches performance.now() and reports nothing when disabled', () => {
    const now = vi.spyOn(performance, 'now')
    const recorder = createTimingRecorder(false)
    const stop = recorder.start('scanPages')
    stop({ count: 3 })
    recorder.reset()
    expect(recorder.enabled).toBe(false)
    expect(recorder.summary()).toBeUndefined()
    expect(now).not.toHaveBeenCalled()
  })

  it('records phases in first-seen order and accumulates repeated phases', () => {
    let clock = 0
    vi.spyOn(performance, 'now').mockImplementation(() => clock)
    const recorder = createTimingRecorder(true)
    const stopA = recorder.start('scanPages')
    clock = 10
    stopA({ count: 2, detail: 'first' })
    const stopB = recorder.start('compileRoutes')
    clock = 35
    stopB({ count: 4 })
    const stopC = recorder.start('scanPages')
    clock = 40
    stopC({ count: 1 })

    expect(recorder.summary()).toEqual({
      phases: [
        { phase: 'scanPages', durationMs: 15, count: 3, detail: 'first' },
        { phase: 'compileRoutes', durationMs: 25, count: 4 },
      ],
      totalMs: 40,
    })
    recorder.reset()
    expect(recorder.summary()).toEqual({ phases: [], totalMs: 0 })
  })

  it('omits count and detail when a phase never supplied them', () => {
    const recorder = createTimingRecorder(true)
    recorder.start('bundleCss')()
    const [phase] = recorder.summary()!.phases
    expect(phase).toBeDefined()
    expect(Object.keys(phase!).sort()).toEqual(['durationMs', 'phase'])
  })

  it('returns a defensive summary copy', () => {
    const recorder = createTimingRecorder(true)
    recorder.start('scanPages')({ count: 1 })
    recorder.summary()!.phases[0]!.count = 99
    expect(recorder.summary()!.phases[0]!.count).toBe(1)
  })
})

describe('VUE_STATIC_TIMINGS env parsing', () => {
  it.each([
    ['1', true],
    ['true', true],
    ['TRUE', true],
    [' true ', true],
    ['0', false],
    ['false', false],
    ['', false],
    [undefined, false],
  ])('%j -> %s', (value, expected) => {
    expect(isTimingsEnvEnabled({ VUE_STATIC_TIMINGS: value })).toBe(expected)
  })
})

describe('timing table formatting', () => {
  it('formats durations in ms and s', () => {
    expect(formatDuration(12.34)).toBe('12.3 ms')
    expect(formatDuration(999.94)).toBe('999.9 ms')
    expect(formatDuration(1500)).toBe('1.50 s')
  })

  it('renders aligned rows with counts, details and a total line', () => {
    const text = formatTimings(
      {
        phases: [
          { phase: 'scanPages', durationMs: 5, count: 12 },
          { phase: 'compileRoutes', durationMs: 1250, count: 3, detail: 'concurrency 8' },
          { phase: 'bundleCss', durationMs: 7.5 },
        ],
        totalMs: 1262.5,
      },
      'build timings',
    )
    const lines = text.split('\n')
    expect(lines[0]).toBe('[vue-static] build timings')
    expect(lines).toHaveLength(5)
    expect(lines[1]).toMatch(/^ {2}scanPages {6}5\.0 ms {2}12$/)
    expect(lines[2]).toMatch(/^ {2}compileRoutes {2}1\.25 s {2} 3 {2}concurrency 8$/)
    expect(lines[3]).toMatch(/^ {2}bundleCss {6}7\.5 ms$/)
    expect(lines[4]).toMatch(/^ {2}total {10}1\.26 s$/)
    for (const line of lines) expect(line).toBe(line.trimEnd())
  })
})
