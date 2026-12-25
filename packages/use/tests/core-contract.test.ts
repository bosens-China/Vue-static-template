import {
  _createScope,
  _onScopeDispose,
  batch,
  computed,
  effect,
  isRef,
  nextTick,
  onWatcherCleanup,
  ref,
  shallowRef,
  toValue,
  unref,
  watch,
} from '@vue-static-template/core/reactivity'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineStore } from '../src/index.js'

class MemoryStorage implements Storage {
  private readonly map = new Map<string, string>()
  get length(): number {
    return this.map.size
  }
  clear(): void {
    this.map.clear()
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null
  }
  removeItem(key: string): void {
    this.map.delete(key)
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value))
  }
}

const activeStores: Array<{ $dispose: () => void }> = []

afterEach(() => {
  while (activeStores.length > 0) activeStores.pop()?.$dispose()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('@vue-static-template/core reactivity contract for independent @vue-static-template/use', () => {
  it('exposes the stable 0.x reactivity exports and detached scope + batch semantics', () => {
    for (const fn of [
      _createScope,
      _onScopeDispose,
      batch,
      computed,
      effect,
      isRef,
      nextTick,
      onWatcherCleanup,
      ref,
      shallowRef,
      toValue,
      unref,
      watch,
    ]) {
      expect(typeof fn).toBe('function')
    }

    const parent = _createScope()
    let detachedDisposed = false
    const detached = parent.run(() => {
      const inner = _createScope(true)
      inner.run(() => {
        _onScopeDispose(() => {
          detachedDisposed = true
        })
      })
      return inner
    })!

    parent.stop()
    expect(detachedDisposed).toBe(false)
    detached.stop()
    expect(detachedDisposed).toBe(true)

    const a = ref(1)
    const b = ref(2)
    let runs = 0
    const stop = effect(() => {
      void (a.value + b.value)
      runs++
    })
    runs = 0
    batch(() => {
      a.value = 10
      b.value = 20
    })
    expect(runs).toBe(1)
    stop()
  })

  it('flushes pending default post writes on pagehide and visibilitychange(hidden) without data loss', () => {
    const localStorage = new MemoryStorage()
    const fakeWindow = Object.assign(new EventTarget(), {
      localStorage,
      sessionStorage: new MemoryStorage(),
    })
    const fakeDocument = Object.assign(new EventTarget(), {
      visibilityState: 'visible',
    })
    vi.stubGlobal('window', fakeWindow)
    vi.stubGlobal('document', fakeDocument)

    const store = defineStore('leave-flush', () => ({ step: ref(1) }), { persist: 'local' })()
    activeStores.push(store)

    store.step.value = 2
    expect(localStorage.getItem('vst:store:leave-flush')).toBeNull()
    fakeWindow.dispatchEvent(new Event('pagehide'))
    expect(localStorage.getItem('vst:store:leave-flush')).toBe(JSON.stringify({ step: 2 }))

    store.step.value = 3
    fakeDocument.visibilityState = 'hidden'
    fakeDocument.dispatchEvent(new Event('visibilitychange'))
    expect(localStorage.getItem('vst:store:leave-flush')).toBe(JSON.stringify({ step: 3 }))
  })

  it('warns once per field when persisting non-JSON values (Set/Map/Date) with default serializer', async () => {
    const localStorage = new MemoryStorage()
    vi.stubGlobal('window', Object.assign(new EventTarget(), { localStorage }))
    vi.stubGlobal('document', {})
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const store = defineStore(
      'non-json',
      () => ({
        tags: ref(new Set(['a'])),
        meta: ref({ updatedAt: new Date(0) }),
        map: ref(new Map([['k', 1]])),
      }),
      { persist: 'local' },
    )()
    activeStores.push(store)

    store.tags.value.add('b')
    await nextTick()
    expect(warnSpy).toHaveBeenCalledTimes(3)
    expect(warnSpy.mock.calls.map((c) => String(c[0])).join('\n')).toContain('Set')
    expect(warnSpy.mock.calls.map((c) => String(c[0])).join('\n')).toContain('Date')
    expect(warnSpy.mock.calls.map((c) => String(c[0])).join('\n')).toContain('Map')

    // Subsequent writes for the same paths do not spam console.warn
    store.tags.value.add('c')
    await nextTick()
    expect(warnSpy).toHaveBeenCalledTimes(3)
  })

  it('does not swallow subscriber errors or reset valid state during cross-tab sync', () => {
    const localStorage = new MemoryStorage()
    const listeners = new Set<(event: StorageEvent) => void>()
    vi.stubGlobal('window', {
      localStorage,
      sessionStorage: new MemoryStorage(),
      addEventListener: (type: string, fn: (event: StorageEvent) => void) => {
        if (type === 'storage') listeners.add(fn)
      },
      removeEventListener: (type: string, fn: (event: StorageEvent) => void) => {
        if (type === 'storage') listeners.delete(fn)
      },
    })
    vi.stubGlobal('document', {})

    const onError = vi.fn()
    const store = defineStore('sub-err', () => ({ n: ref(1) }), { persist: 'local', onError })()
    activeStores.push(store)

    const stop = watch(
      store.n,
      (val) => {
        if (val === 7) throw new Error('subscriber failed')
      },
      { flush: 'sync' },
    )
    try {
      const event = Object.assign(new Event('storage'), {
        key: 'vst:store:sub-err',
        newValue: JSON.stringify({ n: 7 }),
        storageArea: localStorage,
      }) as unknown as StorageEvent
      expect(() => {
        for (const fn of listeners) fn(event)
      }).toThrow('subscriber failed')
      expect(onError).not.toHaveBeenCalled()
      expect(store.n.value).toBe(7)
    } finally {
      stop()
    }
  })
})
