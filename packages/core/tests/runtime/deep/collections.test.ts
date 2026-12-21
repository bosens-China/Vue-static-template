import { describe, expect, it, vi } from 'vitest'
import { computed, effect, ref } from '../../../src/runtime/reactivity.js'

describe('deep reactivity: Map and Set collections', () => {
  it('instruments Map operations, lazy-wraps nested values/keys, and isolates size/keys from same-key value updates', () => {
    const map = ref(new Map<string, { count: number }>([['a', { count: 1 }]]))
    expect(map.value).toBe(map.value)
    expect(map.value).toBeInstanceOf(Map)

    const aCountLog: Array<number | undefined> = []
    const hasBLog: boolean[] = []
    const sizeRuns = vi.fn(() => map.value.size)
    const keysRuns = vi.fn(() => [...map.value.keys()].join(','))
    const entriesLog: string[] = []

    const stopGet = effect(() => aCountLog.push(map.value.get('a')?.count))
    const stopHas = effect(() => hasBLog.push(map.value.has('b')))
    const stopSize = effect(() => {
      sizeRuns()
    })
    const stopKeys = effect(() => {
      keysRuns()
    })
    const stopEntries = effect(() => {
      const parts: string[] = []
      for (const [k, v] of map.value) parts.push(`${k}:${v.count}`)
      entriesLog.push(parts.join('|'))
    })

    expect(aCountLog).toEqual([1])
    expect(hasBLog).toEqual([false])
    expect(sizeRuns).toHaveBeenCalledTimes(1)
    expect(keysRuns).toHaveBeenCalledTimes(1)
    expect(entriesLog).toEqual(['a:1'])

    // Deep mutation on object returned from Map.get
    map.value.get('a')!.count++
    expect(aCountLog).toEqual([1, 2])
    expect(entriesLog).toEqual(['a:1', 'a:2'])
    expect(sizeRuns).toHaveBeenCalledTimes(1)
    expect(keysRuns).toHaveBeenCalledTimes(1)

    // Same-key different-value Map.set triggers value & entry readers WITHOUT re-running size or keys effects
    const currentA = map.value.get('a')!
    expect(map.value.set('a', currentA)).toBe(map.value) // equal raw value -> no-op
    expect(aCountLog).toEqual([1, 2])

    map.value.set('a', { count: 10 })
    expect(aCountLog).toEqual([1, 2, 10])
    expect(entriesLog).toEqual(['a:1', 'a:2', 'a:10'])
    expect(sizeRuns).toHaveBeenCalledTimes(1)
    expect(keysRuns).toHaveBeenCalledTimes(1)

    // Adding a new key updates has, size, keys, and entries
    map.value.set('b', { count: 5 })
    expect(hasBLog).toEqual([false, true])
    expect(sizeRuns).toHaveBeenCalledTimes(2)
    expect(keysRuns).toHaveBeenCalledTimes(2)
    expect(entriesLog.at(-1)).toBe('a:10|b:5')

    // Deep mutation via values() and forEach()
    for (const v of map.value.values()) v.count += 1
    expect(aCountLog.at(-1)).toBe(11)
    expect(entriesLog.at(-1)).toBe('a:11|b:6')

    const ctx = { step: 2 }
    map.value.forEach(function (this: { step: number }, val, _key, observedMap) {
      expect(observedMap).toBe(map.value)
      val.count += this.step
    }, ctx)
    expect(aCountLog.at(-1)).toBe(13)
    expect(entriesLog.at(-1)).toBe('a:13|b:8')

    // Non-existent delete is a no-op; real delete and clear trigger accurately
    expect(map.value.delete('missing')).toBe(false)
    expect(sizeRuns).toHaveBeenCalledTimes(2)

    expect(map.value.delete('b')).toBe(true)
    expect(hasBLog).toEqual([false, true, false])
    expect(sizeRuns).toHaveBeenCalledTimes(3)

    map.value.clear()
    expect(aCountLog.at(-1)).toBeUndefined()
    expect(entriesLog.at(-1)).toBe('')
    expect(sizeRuns).toHaveBeenCalledTimes(4)

    // Empty clear is a no-op
    map.value.clear()
    expect(sizeRuns).toHaveBeenCalledTimes(4)

    stopGet()
    stopHas()
    stopSize()
    stopKeys()
    stopEntries()
  })

  it('handles raw vs proxy object keys in Map across get, has, set, keys, entries, and delete', () => {
    const rawKey1 = { id: 1 }
    const rawKey2 = { id: 2 }
    const key1Ref = ref(rawKey1)
    const key2Ref = ref(rawKey2)
    const proxyKey1 = key1Ref.value
    const proxyKey2 = key2Ref.value

    // Map initialized with a proxy key AND later written with raw/proxy keys
    const map = ref(new Map<object, { label: string }>([[proxyKey1, { label: 'one' }]]))

    const seen: Array<string | undefined> = []
    const stop = effect(() => seen.push(map.value.get(rawKey1)?.label))
    expect(seen).toEqual(['one'])
    expect(map.value.has(rawKey1)).toBe(true)
    expect(map.value.has(proxyKey1)).toBe(true)

    // Updating via rawKey1 updates existing entry without creating duplicate key
    map.value.set(rawKey1, { label: 'ONE' })
    expect(map.value.size).toBe(1)
    expect(seen).toEqual(['one', 'ONE'])

    // Adding with rawKey2 and querying/deleting with proxyKey2
    map.value.set(rawKey2, { label: 'two' })
    expect(map.value.has(proxyKey2)).toBe(true)
    expect(map.value.get(proxyKey2)?.label).toBe('two')

    const yieldedKeys = [...map.value.keys()]
    expect(yieldedKeys[0]).toBe(proxyKey1)
    expect(yieldedKeys[1]).toBe(proxyKey2)

    expect(map.value.delete(proxyKey2)).toBe(true)
    expect(map.value.has(rawKey2)).toBe(false)
    expect(map.value.delete(rawKey1)).toBe(true)
    expect(map.value.size).toBe(0)
    stop()
  })

  it('instruments Set operations, raw/proxy identity, duplicate add no-ops, deep member mutations, and nested collections', () => {
    const rawA = { name: 'a', active: false }
    const rawB = { name: 'b', active: false }
    const refA = ref(rawA)
    const proxyA = refA.value

    const set = ref(new Set([rawA]))
    expect(set.value).toBeInstanceOf(Set)

    const sizeRuns = vi.fn(() => set.value.size)
    const activeNames = computed(() =>
      [...set.value]
        .filter((item) => item.active)
        .map((item) => item.name)
        .join(','),
    )
    const activeLog: string[] = []
    const hasALog: boolean[] = []

    const stopSize = effect(() => {
      sizeRuns()
    })
    const stopActive = effect(() => activeLog.push(activeNames.value))
    const stopHasA = effect(() => hasALog.push(set.value.has(proxyA)))

    expect(sizeRuns).toHaveBeenCalledTimes(1)
    expect(activeLog).toEqual([''])
    expect(hasALog).toEqual([true])
    expect(set.value.has(rawA)).toBe(true)
    expect(set.value.has(proxyA)).toBe(true)

    // Duplicate add (both raw and proxy) is a strict no-op
    expect(set.value.add(rawA)).toBe(set.value)
    expect(set.value.add(proxyA)).toBe(set.value)
    expect(sizeRuns).toHaveBeenCalledTimes(1)

    // Deep mutation during for..of iteration over Set triggers subscribers
    for (const item of set.value) {
      item.active = true
    }
    expect(activeLog).toEqual(['', 'a'])

    // Add second item via proxy, verify entries/values/keys/forEach yield reactive proxies
    const proxyB = ref(rawB).value
    set.value.add(proxyB)
    expect(sizeRuns).toHaveBeenCalledTimes(2)

    for (const [k, v] of set.value.entries()) {
      expect(k).toBe(v)
    }
    expect([...set.value.keys()]).toEqual([...set.value.values()])

    set.value.forEach((item, item2, observedSet) => {
      expect(item).toBe(item2)
      expect(observedSet).toBe(set.value)
      if (item.name === 'b') item.active = true
    })
    expect(activeLog).toEqual(['', 'a', 'a,b'])

    // Non-existent delete is a no-op; deleting extracted proxy removes raw member cleanly
    expect(set.value.delete({ name: 'ghost', active: false })).toBe(false)
    expect(sizeRuns).toHaveBeenCalledTimes(2)

    const [firstYielded] = set.value
    expect(firstYielded).toBe(proxyA)
    expect(set.value.delete(firstYielded!)).toBe(true)
    expect(hasALog).toEqual([true, false])
    expect(activeLog).toEqual(['', 'a', 'a,b', 'b'])

    // Nested collections: Map<string, Set<{ tag: string }>>
    const groups = ref(new Map([['featured', new Set([{ tag: 'ssg' }])]]))
    const groupTags: string[] = []
    const stopGroups = effect(() => {
      const s = groups.value.get('featured')
      groupTags.push(s ? [...s].map((x) => x.tag).join(',') : '')
    })
    expect(groupTags).toEqual(['ssg'])

    groups.value.get('featured')!.add({ tag: 'zero-vdom' })
    expect(groupTags).toEqual(['ssg', 'ssg,zero-vdom'])

    for (const entry of groups.value.get('featured')!) {
      if (entry.tag === 'ssg') entry.tag = 'vue-static'
    }
    expect(groupTags).toEqual(['ssg', 'ssg,zero-vdom', 'vue-static,zero-vdom'])

    set.value.clear()
    expect(activeLog.at(-1)).toBe('')

    stopSize()
    stopActive()
    stopHasA()
    stopGroups()
  })
})
