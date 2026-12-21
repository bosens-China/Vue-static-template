import vm from 'node:vm'
import { describe, expect, it, vi } from 'vitest'
import {
  computed,
  effect,
  isRef,
  nextTick,
  ref,
  watch,
  watchEffect,
  type Ref,
} from '../../../src/runtime/reactivity.js'

describe('deep reactivity: plain objects', () => {
  it('lazily wraps plain objects with stable proxy identity across accesses and shared refs', () => {
    const rawNested = { count: 1 }
    const rawRoot = { title: 'plan', nested: rawNested }
    const state = ref(rawRoot)
    const mirror = ref(rawRoot)

    expect(state.value).toBe(state.value)
    expect(state.value).not.toBe(rawRoot)
    expect(state.value.nested).toBe(state.value.nested)
    expect(state.value.nested).not.toBe(rawNested)
    expect(state.value).toBe(mirror.value)

    // Initializing a ref with an existing proxy or assigning proxy back unwraps cleanly
    const fromProxy = ref(state.value)
    expect(fromProxy.value).toBe(state.value)

    const watcher = vi.fn()
    const stop = watch(state, watcher)
    const currentRoot = state.value
    state.value = currentRoot
    expect(watcher).not.toHaveBeenCalled()

    const currentNested = state.value.nested
    state.value.nested = currentNested
    expect(state.value.nested).toBe(mirror.value.nested)
    stop()
  })

  it('tracks property reads, aliases, getters, has ("in"), and ownKeys (Object.keys / for..in)', () => {
    interface DynamicBag {
      a: number
      b?: number
      readonly doubled: number
      [key: symbol]: string | undefined
    }
    const sym = Symbol('tag')
    const bag = ref<DynamicBag>({
      a: 2,
      get doubled() {
        return this.a * 2
      },
    })

    const alias = bag.value
    const doubledSnapshots: number[] = []
    const hasBSnapshots: boolean[] = []
    const keySnapshots: string[] = []
    const symSnapshots: Array<string | undefined> = []

    const stop1 = effect(() => doubledSnapshots.push(bag.value.doubled))
    const stop2 = effect(() => hasBSnapshots.push('b' in bag.value))
    const stop3 = effect(() => {
      const keys: string[] = []
      for (const k in bag.value) keys.push(k)
      const syms = Object.getOwnPropertySymbols(bag.value).length
      keySnapshots.push(`${Object.keys(bag.value).join(',')}|${keys.join(',')}|s${syms}`)
    })
    const stop4 = effect(() => symSnapshots.push(bag.value[sym]))

    expect(doubledSnapshots).toEqual([4])
    expect(hasBSnapshots).toEqual([false])
    expect(keySnapshots).toEqual(['a,doubled|a,doubled|s0'])
    expect(symSnapshots).toEqual([undefined])

    // Equal write skips notification; alias mutation triggers getter subscriber without re-running ownKeys
    alias.a = 2
    expect(doubledSnapshots).toEqual([4])
    alias.a = 5
    expect(doubledSnapshots).toEqual([4, 10])
    expect(keySnapshots).toHaveLength(1)

    // Property addition triggers `in` and `ownKeys`
    alias.b = 10
    expect(hasBSnapshots).toEqual([false, true])
    expect(keySnapshots).toEqual(['a,doubled|a,doubled|s0', 'a,doubled,b|a,doubled,b|s0'])

    // Symbol write & Object.assign & delete
    Object.assign(bag.value, { a: 7, [sym]: 'v1' })
    expect(doubledSnapshots).toEqual([4, 10, 14])
    expect(symSnapshots).toEqual([undefined, 'v1'])
    expect(keySnapshots).toEqual([
      'a,doubled|a,doubled|s0',
      'a,doubled,b|a,doubled,b|s0',
      'a,doubled,b|a,doubled,b|s1',
    ])

    delete alias.b
    expect(hasBSnapshots).toEqual([false, true, false])
    expect(keySnapshots).toEqual([
      'a,doubled|a,doubled|s0',
      'a,doubled,b|a,doubled,b|s0',
      'a,doubled,b|a,doubled,b|s1',
      'a,doubled|a,doubled|s1',
    ])

    // Deleting non-existent property is a no-op
    delete alias.b
    expect(keySnapshots).toHaveLength(4)

    stop1()
    stop2()
    stop3()
    stop4()
  })

  it('supports null-prototype objects and preserves non-configurable read-only property invariants', async () => {
    const dict = Object.create(null) as Record<string, number>
    dict.hits = 1
    const dictRef = ref(dict)
    const seen: number[] = []
    const stop = watchEffect(() => {
      seen.push(dictRef.value.hits ?? 0)
    })
    dictRef.value.hits = 2
    await nextTick()
    expect(seen).toEqual([1, 2])
    stop()

    const lockedTarget: { fixed?: { ok: boolean }; live: number } = { live: 1 }
    const innerFixed = { ok: true }
    Object.defineProperty(lockedTarget, 'fixed', {
      value: innerFixed,
      writable: false,
      configurable: false,
      enumerable: true,
    })
    const lockedRef = ref(lockedTarget)
    expect(lockedRef.value.fixed).toBe(innerFixed)
  })

  it('detaches subscribers from old object fields on replacement and ignores raw unwrapped mutations', () => {
    const rawFirst = { user: { name: 'Alice' } }
    const state = ref(rawFirst)
    const oldRootAlias = state.value
    const oldUserAlias = state.value.user

    const runs = vi.fn(() => state.value.user.name)
    const upper = computed(() => runs().toUpperCase())
    const log: string[] = []
    const stop = effect(() => log.push(upper.value))

    expect(log).toEqual(['ALICE'])
    expect(runs).toHaveBeenCalledTimes(1)

    // Direct mutation of raw unwrapped object does NOT trigger
    rawFirst.user.name = 'RawBypass'
    expect(log).toEqual(['ALICE'])
    expect(runs).toHaveBeenCalledTimes(1)

    // Replace root value
    state.value = { user: { name: 'Bob' } }
    expect(log).toEqual(['ALICE', 'BOB'])
    expect(runs).toHaveBeenCalledTimes(2)

    // Mutating detached old aliases MUST NOT re-trigger active effect or computed
    oldUserAlias.name = 'StaleUser'
    oldRootAlias.user = { name: 'StaleRoot' }
    expect(log).toEqual(['ALICE', 'BOB'])
    expect(runs).toHaveBeenCalledTimes(2)

    // Mutating new object's field triggers cleanly
    state.value.user.name = 'Charlie'
    expect(log).toEqual(['ALICE', 'BOB', 'CHARLIE'])
    stop()
  })

  it('skips proxying built-ins, DOM nodes, non-extensible objects, and refs while supporting cross-realm literals', async () => {
    const date = new Date(1700000000000)
    const regex = /vue-\d+/g
    const promise = Promise.resolve('done')
    const weakMap = new WeakMap<object, number>()
    const weakSet = new WeakSet<object>()
    const err = new TypeError('bad')
    const frozen = Object.freeze({ x: 1 })
    const sealed = Object.seal({ y: 2 })
    const nonExt = Object.preventExtensions({ z: 3 })

    class CustomDomElement {
      nodeType = 1
      #secret = 'focused'
      readSecret(): string {
        return this.#secret
      }
    }
    const customEl = new CustomDomElement()

    class MockNode {}
    const g = globalThis as { Node?: typeof MockNode }
    const prevNode = g.Node
    g.Node = MockNode
    const domNode = new MockNode()

    try {
      expect(ref(date).value).toBe(date)
      expect(ref(date).value.getTime()).toBe(1700000000000)
      expect(ref(regex).value).toBe(regex)
      expect(ref(regex).value.test('vue-3')).toBe(true)
      expect(ref(promise).value).toBe(promise)
      await expect(ref(promise).value).resolves.toBe('done')
      expect(ref(weakMap).value).toBe(weakMap)
      expect(ref(weakSet).value).toBe(weakSet)
      expect(ref(err).value).toBe(err)
      expect(ref(frozen).value).toBe(frozen)
      expect(ref(sealed).value).toBe(sealed)
      expect(ref(nonExt).value).toBe(nonExt)
      expect(ref(customEl).value).toBe(customEl)
      expect(ref(customEl).value.readSecret()).toBe('focused')
      expect(ref(domNode).value).toBe(domNode)

      const existing = ref(42)
      expect(ref(existing)).toBe(existing)
    } finally {
      if (prevNode === undefined) delete g.Node
      else g.Node = prevNode
    }

    // Cross-realm plain object, Array, Map, and Set created in node:vm still get deep reactivity
    const vmObj = vm.runInNewContext('({ profile: { score: 1 } })') as {
      profile: { score: number }
    }
    const vmState = ref(vmObj)
    const scores: number[] = []
    const stopVm = effect(() => scores.push(vmState.value.profile.score))
    vmState.value.profile.score = 9
    expect(scores).toEqual([1, 9])
    stopVm()
  })

  it('unwraps nested Ref properties on plain objects while keeping explicit .value in arrays and collections', () => {
    const count = ref(10)
    const nestedObj = ref({ label: 'ok' })
    const ro = computed(() => count.value * 2)
    const container = ref({ count, nestedObj, ro })

    const log: string[] = []
    const stop = effect(() => {
      log.push(`${container.value.count}:${container.value.nestedObj.label}:${container.value.ro}`)
    })

    expect(log).toEqual(['10:ok:20'])

    // Writing through plain object updates the underlying Ref
    container.value.count = 15
    expect(count.value).toBe(15)
    expect(log).toEqual(['10:ok:20', '15:ok:30'])

    // Deep write into unwrapped object Ref
    container.value.nestedObj.label = 'great'
    expect(log).toEqual(['10:ok:20', '15:ok:30', '15:great:30'])

    // Replacing a nested Ref property with a new Ref
    const replacement = ref(99)
    ;(container.value as unknown as { count: Ref<number> }).count = replacement
    expect(log).toEqual(['10:ok:20', '15:ok:30', '15:great:30', '99:great:30'])
    replacement.value = 100
    expect(log).toEqual(['10:ok:20', '15:ok:30', '15:great:30', '99:great:30', '100:great:30'])

    // Readonly computed property on plain object rejects direct overwrite
    expect(() => {
      ;(container.value as unknown as { ro: number }).ro = 123
    }).toThrow(TypeError)

    // Arrays, Maps, and Sets keep explicit .value on nested Ref items
    const itemRef = ref(7)
    const arr = ref([itemRef])
    const map = ref(new Map([['k', itemRef]]))
    const set = ref(new Set([itemRef]))

    expect(isRef(arr.value[0])).toBe(true)
    expect(arr.value[0]?.value).toBe(7)
    expect(isRef(map.value.get('k'))).toBe(true)
    expect(map.value.get('k')?.value).toBe(7)
    const [setFirst] = set.value
    expect(isRef(setFirst)).toBe(true)
    expect(setFirst?.value).toBe(7)

    stop()
  })
})
