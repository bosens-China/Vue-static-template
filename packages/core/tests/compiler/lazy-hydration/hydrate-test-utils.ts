import { vi } from 'vitest'

export const flush = async (): Promise<void> => {
  for (let i = 0; i < 6; i++) await Promise.resolve()
}

export class MockNode extends EventTarget {
  isConnected = true
  submit = vi.fn()
}

export function stubIntersectionObserver(): {
  instances: Array<{ cb: IoCallback; observed: unknown[]; disconnected: boolean }>
} {
  const instances: Array<{ cb: IoCallback; observed: unknown[]; disconnected: boolean }> = []
  class MockIO {
    state: { cb: IoCallback; observed: unknown[]; disconnected: boolean }
    constructor(cb: IoCallback) {
      this.state = { cb, observed: [], disconnected: false }
      instances.push(this.state)
    }
    observe(target: unknown) {
      this.state.observed.push(target)
    }
    disconnect() {
      this.state.disconnected = true
    }
  }
  vi.stubGlobal('IntersectionObserver', MockIO)
  return { instances }
}

export function stubIdle(): { callbacks: Array<() => void> } {
  const callbacks: Array<() => void> = []
  vi.stubGlobal('requestIdleCallback', (cb: () => void) => callbacks.push(cb))
  return { callbacks }
}

export function stubMatchMedia(): {
  listeners: Array<(e: { matches: boolean }) => void>
  calls: () => number
} {
  const listeners: Array<(e: { matches: boolean }) => void> = []
  let calls = 0
  vi.stubGlobal('matchMedia', () => {
    calls++
    return {
      matches: false,
      addEventListener: (_t: string, fn: (e: { matches: boolean }) => void) => listeners.push(fn),
      removeEventListener: () => {},
    }
  })
  return { listeners, calls: () => calls }
}

export interface Child {
  update: (patch: Patch) => void
}

export function makeLoad(results: Array<'fail' | 'throw' | 'ok'>): {
  load: () => Promise<object>
  count: () => number
} {
  let n = 0
  return {
    load: () => {
      const outcome = results[Math.min(n++, results.length - 1)]
      if (outcome === 'throw') throw new Error('sync load failure')
      return outcome === 'fail' ? Promise.reject(new Error('chunk failed')) : Promise.resolve({})
    },
    count: () => n,
  }
}
