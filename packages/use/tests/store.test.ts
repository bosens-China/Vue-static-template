import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  _createScope,
  computed,
  effect,
  nextTick,
  ref,
  shallowRef,
  watch,
} from '@vue-static-template/core/reactivity'
import { defineStore } from '../src/index.js'

class MemoryStorage implements Storage {
  private readonly store = new Map<string, string>()
  get length(): number {
    return this.store.size
  }
  clear(): void {
    this.store.clear()
  }
  getItem(key: string): string | null {
    return this.store.get(key) ?? null
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null
  }
  removeItem(key: string): void {
    this.store.delete(key)
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value))
  }
}

class FakeHtmlElement {
  readonly attrs = new Map<string, string>()
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value)
  }
  removeAttribute(name: string): void {
    this.attrs.delete(name)
  }
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null
  }
}

function stubBrowserEnv() {
  const localStorage = new MemoryStorage()
  const sessionStorage = new MemoryStorage()
  const fakeWindow = Object.assign(new EventTarget(), { localStorage, sessionStorage })
  const documentElement = new FakeHtmlElement()
  vi.stubGlobal('window', fakeWindow)
  vi.stubGlobal('document', { documentElement })
  const dispatchStorage = (
    key: string | null,
    newValue: string | null,
    area: Storage = localStorage,
  ): void => {
    fakeWindow.dispatchEvent(
      Object.assign(new Event('storage'), { key, newValue, storageArea: area }),
    )
  }
  return { fakeWindow, localStorage, sessionStorage, documentElement, dispatchStorage }
}

const activeStores: Array<{ $dispose: () => void }> = []

afterEach(() => {
  while (activeStores.length > 0) activeStores.pop()?.$dispose()
  vi.unstubAllGlobals()
})

describe('defineStore', () => {
  it('works safely in SSR without window/document and supports destructuring, $reset, and $dispose', () => {
    const useCounter = defineStore('ssr-counter', () => {
      const count = ref(1)
      const items = ref([{ id: 1 }])
      const doubled = computed(() => count.value * 2)
      const inc = () => {
        count.value++
      }
      return { count, items, doubled, inc }
    })

    const store = useCounter()
    activeStores.push(store)
    const { count, items, doubled, inc, $id } = store

    expect($id).toBe('ssr-counter')
    expect(useCounter()).toBe(store)

    inc()
    items.value.push({ id: 2 })
    expect([count.value, doubled.value]).toEqual([2, 4])
    expect(items.value).toEqual([{ id: 1 }, { id: 2 }])

    store.$reset()
    expect([count.value, doubled.value]).toEqual([1, 2])
    expect(items.value).toEqual([{ id: 1 }])

    items.value.push({ id: 3 })
    store.$reset()
    expect(items.value).toEqual([{ id: 1 }])

    store.$dispose()
    const fresh = useCounter()
    activeStores.push(fresh)
    expect(fresh).not.toBe(store)
    expect(fresh.count.value).toBe(1)
  })

  it('persists writable refs to localStorage by default under vst:store:<id>, skipping computed and actions', () => {
    const { localStorage } = stubBrowserEnv()
    localStorage.setItem('vst:store:cart', JSON.stringify({ count: 3, meta: { tag: 'vip' } }))

    const useCart = defineStore('cart', () => {
      const count = ref(0)
      const meta = shallowRef({ tag: 'default' })
      const doubled = computed(() => count.value * 2)
      const label = 'static'
      const add = (n = 1) => {
        count.value += n
      }
      return { count, meta, doubled, label, add }
    })

    const cart = useCart()
    activeStores.push(cart)
    expect(cart.count.value).toBe(3)
    expect(cart.meta.value).toEqual({ tag: 'vip' })
    expect(cart.doubled.value).toBe(6)

    cart.add(2)
    expect(JSON.parse(localStorage.getItem('vst:store:cart')!)).toEqual({
      count: 5,
      meta: { tag: 'vip' },
    })

    cart.meta.value = { tag: 'pro' }
    expect(JSON.parse(localStorage.getItem('vst:store:cart')!)).toEqual({
      count: 5,
      meta: { tag: 'pro' },
    })

    const setSpy = vi.spyOn(localStorage, 'setItem')
    cart.$reset()
    expect([cart.count.value, cart.meta.value]).toEqual([0, { tag: 'default' }])
    expect(setSpy).toHaveBeenCalledTimes(1)
    expect(JSON.parse(localStorage.getItem('vst:store:cart')!)).toEqual({
      count: 0,
      meta: { tag: 'default' },
    })
  })

  it('supports persist: session, persist: false, custom key, pick/omit, custom serializer, and onError', () => {
    const { localStorage, sessionStorage } = stubBrowserEnv()

    const useWizard = defineStore(
      'wizard',
      () => ({ step: ref(1), draft: ref('hello'), temp: ref('ephemeral') }),
      { persist: 'session', key: 'custom:wizard', pick: ['step', 'temp'], omit: ['temp'] },
    )
    const wizard = useWizard()
    activeStores.push(wizard)
    wizard.step.value = 2
    wizard.draft.value = 'changed'
    wizard.temp.value = 'ignored'
    expect(sessionStorage.getItem('custom:wizard')).toBe(JSON.stringify({ step: 2 }))
    expect(localStorage.getItem('custom:wizard')).toBeNull()

    const useMemory = defineStore('memory', () => ({ open: ref(false) }), { persist: false })
    const mem = useMemory()
    activeStores.push(mem)
    mem.open.value = true
    expect(localStorage.length).toBe(0)

    localStorage.setItem('vst:store:broken', '{not-json')
    const onError = vi.fn()
    const broken = defineStore('broken', () => ({ n: ref(7) }), { onError })()
    activeStores.push(broken)
    expect(broken.n.value).toBe(7)
    expect(onError).toHaveBeenCalledTimes(1)

    const ser = defineStore('ser', () => ({ v: ref('a') }), {
      serializer: {
        read: (raw) => ({ v: raw.slice(2) }),
        write: (obj) => `v:${String(obj.v)}`,
      },
    })()
    activeStores.push(ser)
    ser.v.value = 'ok'
    expect(localStorage.getItem('vst:store:ser')).toBe('v:ok')
  })

  it('runs inside a detached scope so disposing a child component keeps watchers and storage sync alive', () => {
    const { localStorage, documentElement, dispatchStorage } = stubBrowserEnv()
    const useTheme = defineStore(
      'theme',
      () => {
        const mode = ref<'light' | 'dark'>('light')
        const log: string[] = []
        watch(mode, (next) => log.push(next), { flush: 'sync' })
        return { mode, log }
      },
      { htmlAttrs: { mode: 'data-theme' } },
    )

    const childScope = _createScope()
    const store = childScope.run(() => useTheme())!
    activeStores.push(store)
    expect(documentElement.getAttribute('data-theme')).toBe('light')

    childScope.stop()

    store.mode.value = 'dark'
    expect(store.log).toEqual(['dark'])
    expect(documentElement.getAttribute('data-theme')).toBe('dark')
    expect(localStorage.getItem('vst:store:theme')).toBe(JSON.stringify({ mode: 'dark' }))

    dispatchStorage('vst:store:theme', JSON.stringify({ mode: 'light' }))
    expect(store.mode.value).toBe('light')
    expect(documentElement.getAttribute('data-theme')).toBe('light')

    store.$dispose()
    dispatchStorage('vst:store:theme', JSON.stringify({ mode: 'dark' }))
    expect(store.mode.value).toBe('light')
  })

  it('syncs htmlAttrs for refs and computed values, removing null/undefined/false attributes', () => {
    const { documentElement, localStorage } = stubBrowserEnv()
    localStorage.setItem('vst:store:ui', JSON.stringify({ mode: 'dark', compact: false }))

    const ui = defineStore(
      'ui',
      () => {
        const mode = ref<string | null>('light')
        const compact = ref(true)
        const accent = ref<string | undefined>(undefined)
        const isDark = computed(() => mode.value === 'dark')
        return { mode, compact, accent, isDark }
      },
      {
        htmlAttrs: {
          mode: 'data-theme',
          compact: 'data-compact',
          accent: 'data-accent',
          isDark: 'data-dark',
        },
      },
    )()
    activeStores.push(ui)

    expect(documentElement.getAttribute('data-theme')).toBe('dark')
    expect(documentElement.getAttribute('data-compact')).toBeNull()
    expect(documentElement.getAttribute('data-accent')).toBeNull()
    expect(documentElement.getAttribute('data-dark')).toBe('true')

    ui.compact.value = true
    ui.accent.value = 'indigo'
    expect(documentElement.getAttribute('data-compact')).toBe('true')
    expect(documentElement.getAttribute('data-accent')).toBe('indigo')

    ui.mode.value = null
    expect(documentElement.getAttribute('data-theme')).toBeNull()
    expect(documentElement.getAttribute('data-dark')).toBeNull()
  })

  it('batches cross-tab storage updates without echoing and coalesces flush: post writes', async () => {
    const { localStorage, dispatchStorage } = stubBrowserEnv()
    const setSpy = vi.spyOn(localStorage, 'setItem')

    const prefs = defineStore('prefs', () => ({ a: ref(1), b: ref(2) }), { flush: 'post' })()
    activeStores.push(prefs)

    const seen: Array<[number, number]> = []
    const stopEffect = effect(() => {
      seen.push([prefs.a.value, prefs.b.value])
    })
    expect(seen).toEqual([[1, 2]])

    prefs.a.value = 3
    prefs.b.value = 4
    expect(setSpy).not.toHaveBeenCalled()
    await nextTick()
    expect(setSpy).toHaveBeenCalledExactlyOnceWith(
      'vst:store:prefs',
      JSON.stringify({ a: 3, b: 4 }),
    )

    seen.length = 0
    setSpy.mockClear()
    prefs.a.value = 5
    dispatchStorage('vst:store:prefs', JSON.stringify({ a: 10, b: 20 }))
    await nextTick()
    expect(seen).toEqual([
      [5, 4],
      [10, 20],
    ])
    expect(setSpy).not.toHaveBeenCalled()

    dispatchStorage(null, null)
    await nextTick()
    expect([prefs.a.value, prefs.b.value]).toEqual([1, 2])
    expect(setSpy).not.toHaveBeenCalled()

    stopEffect()
  })

  it('flushes pending post writes on $dispose, cleans up failed setup, and recovers from corrupt cross-tab JSON', () => {
    const { localStorage, dispatchStorage } = stubBrowserEnv()

    const post = defineStore('post-dispose', () => ({ n: ref(0) }), { flush: 'post' })()
    post.n.value = 42
    expect(localStorage.getItem('vst:store:post-dispose')).toBeNull()
    post.$dispose()
    expect(localStorage.getItem('vst:store:post-dispose')).toBe(JSON.stringify({ n: 42 }))

    const onError = vi.fn()
    const corrupt = defineStore('corrupt', () => ({ n: ref(3) }), { onError })()
    activeStores.push(corrupt)
    corrupt.n.value = 9
    dispatchStorage('vst:store:corrupt', '{broken')
    expect(corrupt.n.value).toBe(3)
    expect(onError).toHaveBeenCalledTimes(1)

    let attempts = 0
    const cleaned = vi.fn()
    const useFlaky = defineStore('flaky', () => {
      attempts++
      const x = ref(1)
      watch(
        x,
        (_v, _o, onCleanup) => {
          onCleanup(cleaned)
        },
        { immediate: true, flush: 'sync' },
      )
      if (attempts === 1) throw new Error('boom')
      return { x }
    })
    expect(() => useFlaky()).toThrow('boom')
    expect(cleaned).toHaveBeenCalledTimes(1)
    const recovered = useFlaky()
    activeStores.push(recovered)
    expect(recovered.x.value).toBe(1)
  })

  it('does not swallow subscriber errors or reset valid state during cross-tab sync', () => {
    const localStorage = new MemoryStorage()
    const listeners = new Set<(event: StorageEvent) => void>()
    vi.stubGlobal('window', {
      localStorage,
      sessionStorage: new MemoryStorage(),
      addEventListener: (_type: string, fn: (event: StorageEvent) => void) => listeners.add(fn),
      removeEventListener: (_type: string, fn: (event: StorageEvent) => void) =>
        listeners.delete(fn),
    })
    vi.stubGlobal('document', { documentElement: new FakeHtmlElement() })

    const onError = vi.fn()
    const store = defineStore('sub-err', () => ({ n: ref(1) }), { onError })()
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
