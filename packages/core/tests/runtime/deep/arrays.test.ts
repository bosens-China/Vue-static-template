import { describe, expect, it, vi } from 'vitest'
import { computed, effect, ref, watchEffect } from '../../../src/runtime/reactivity.js'

describe('deep reactivity: arrays', () => {
  it('tracks index reads, length, iteration, and sparse array updates', () => {
    const list = ref<Array<string | undefined>>(['a', 'b'])
    const firstLog: Array<string | undefined> = []
    const lenLog: number[] = []
    const joinedLog: string[] = []
    const keysLog: string[] = []

    const stopFirst = effect(() => firstLog.push(list.value[0]))
    const stopLen = effect(() => lenLog.push(list.value.length))
    const stopJoin = effect(() => {
      const acc: string[] = []
      for (const item of list.value) acc.push(item ?? '_')
      joinedLog.push(acc.join(','))
    })
    const stopKeys = effect(() => keysLog.push(Object.keys(list.value).join(',')))

    expect(firstLog).toEqual(['a'])
    expect(lenLog).toEqual([2])
    expect(joinedLog).toEqual(['a,b'])
    expect(keysLog).toEqual(['0,1'])

    // In-bounds index write updates index & iteration without re-triggering length/keys
    list.value[0] = 'A'
    expect(firstLog).toEqual(['a', 'A'])
    expect(lenLog).toEqual([2])
    expect(joinedLog).toEqual(['a,b', 'A,b'])
    expect(keysLog).toEqual(['0,1'])

    // Out-of-bounds sparse write extends length and updates iteration + keys
    list.value[3] = 'D'
    expect(lenLog).toEqual([2, 4])
    expect(joinedLog).toEqual(['a,b', 'A,b', 'A,b,_,D'])
    expect(keysLog).toEqual(['0,1', '0,1,3'])

    // Filling sparse hole at index 2 updates keys & iteration without changing length
    list.value[2] = 'C'
    expect(lenLog).toEqual([2, 4])
    expect(joinedLog).toEqual(['a,b', 'A,b', 'A,b,_,D', 'A,b,C,D'])
    expect(keysLog).toEqual(['0,1', '0,1,3', '0,1,2,3'])

    // Direct .length truncation notifies truncated indices, length, keys, and iteration
    const thirdLog: Array<string | undefined> = []
    const stopThird = effect(() => thirdLog.push(list.value[2]))
    expect(thirdLog).toEqual(['C'])

    list.value.length = 1
    expect(thirdLog).toEqual(['C', undefined])
    expect(lenLog).toEqual([2, 4, 1])
    expect(joinedLog).toEqual(['a,b', 'A,b', 'A,b,_,D', 'A,b,C,D', 'A'])
    expect(keysLog).toEqual(['0,1', '0,1,3', '0,1,2,3', '0'])

    stopFirst()
    stopLen()
    stopJoin()
    stopKeys()
    stopThird()
  })

  it('matches both proxy and raw items across includes, indexOf, and lastIndexOf and tracks search dependencies', () => {
    const rawA = { id: 'a' }
    const rawB = { id: 'b' }
    const rawC = { id: 'c' }
    const items = ref([rawA, rawB, rawA])
    const proxyA = items.value[0]!
    const proxyB = items.value[1]!

    expect(proxyA).not.toBe(rawA)
    expect(items.value.includes(rawA)).toBe(true)
    expect(items.value.includes(proxyA)).toBe(true)
    expect(items.value.includes(rawA, 1)).toBe(true)
    expect(items.value.includes(proxyB, 2)).toBe(false)
    expect(items.value.indexOf(rawA)).toBe(0)
    expect(items.value.indexOf(proxyA, 1)).toBe(2)
    expect(items.value.lastIndexOf(rawA)).toBe(2)
    expect(items.value.lastIndexOf(proxyA, 1)).toBe(0)
    expect(items.value.indexOf(rawC)).toBe(-1)

    // Also works when an array was originally constructed holding a proxy element
    const external = ref(rawC)
    const externalProxy = external.value
    const preProxied = ref([externalProxy])
    expect(preProxied.value.includes(rawC)).toBe(true)
    expect(preProxied.value.includes(externalProxy)).toBe(true)
    expect(preProxied.value.indexOf(rawC)).toBe(0)
    expect(preProxied.value.lastIndexOf(rawC)).toBe(0)

    // NaN support in includes
    const nums = ref([1, Number.NaN])
    expect(nums.value.includes(Number.NaN)).toBe(true)
    expect(nums.value.indexOf(Number.NaN)).toBe(-1)

    // Search methods track empty-to-non-empty and element replacement
    const bag = ref<Array<{ id: string }>>([])
    const hasC: boolean[] = []
    const stop = effect(() => hasC.push(bag.value.includes(rawC)))
    expect(hasC).toEqual([false])

    bag.value.push(rawA)
    expect(hasC).toEqual([false, false])

    bag.value[0] = externalProxy
    expect(hasC).toEqual([false, false, true])
    stop()
  })

  it('triggers atomically across push, pop, shift, unshift, splice, sort, reverse, fill, and copyWithin', () => {
    const nums = ref([3, 1, 2])
    const snapshots: string[] = []
    const spy = vi.fn(() => {
      snapshots.push(nums.value.join(','))
    })
    const stop = effect(spy)

    expect(snapshots).toEqual(['3,1,2'])

    // Multi-arg push batches into a single flush
    nums.value.push(5, 4)
    expect(snapshots).toEqual(['3,1,2', '3,1,2,5,4'])

    expect(nums.value.pop()).toBe(4)
    expect(snapshots).toEqual(['3,1,2', '3,1,2,5,4', '3,1,2,5'])

    nums.value.unshift(9)
    expect(snapshots).toEqual(['3,1,2', '3,1,2,5,4', '3,1,2,5', '9,3,1,2,5'])

    expect(nums.value.shift()).toBe(9)
    expect(snapshots).toEqual(['3,1,2', '3,1,2,5,4', '3,1,2,5', '9,3,1,2,5', '3,1,2,5'])

    nums.value.splice(1, 2, 8, 7)
    expect(snapshots.at(-1)).toBe('3,8,7,5')

    // sort & reverse flush once at completion, never exposing intermediate duplicate swap state
    const countBeforeSort = spy.mock.calls.length
    expect(nums.value.sort((a, b) => a - b)).toBe(nums.value)
    expect(spy.mock.calls.length).toBe(countBeforeSort + 1)
    expect(snapshots.at(-1)).toBe('3,5,7,8')

    const countBeforeReverse = spy.mock.calls.length
    expect(nums.value.reverse()).toBe(nums.value)
    expect(spy.mock.calls.length).toBe(countBeforeReverse + 1)
    expect(snapshots.at(-1)).toBe('8,7,5,3')

    nums.value.copyWithin(0, 2)
    expect(snapshots.at(-1)).toBe('5,3,5,3')

    nums.value.fill(0, 1, 3)
    expect(snapshots.at(-1)).toBe('5,0,0,3')

    stop()
  })

  it('prevents infinite self-tracking loops when mutating arrays inside effects and tracks deep item mutations via aliases', () => {
    const log = ref<string[]>([])
    const stopA = watchEffect(() => {
      log.value.push('a')
    })
    const stopB = watchEffect(() => {
      log.value.push('b')
    })

    expect(log.value).toEqual(['a', 'b'])
    stopA()
    stopB()

    const cart = ref([
      { sku: 'book', price: 10, qty: 2 },
      { sku: 'pen', price: 3, qty: 1 },
    ])
    const cartAlias = cart.value
    const total = computed(() => cart.value.reduce((sum, item) => sum + item.price * item.qty, 0))
    const totals: number[] = []
    const stopCart = effect(() => totals.push(total.value))

    expect(totals).toEqual([23])

    // Deep mutation on array element object
    cart.value[0]!.price++
    expect(totals).toEqual([23, 25])

    // Mutation via array alias
    cartAlias.push({ sku: 'pad', price: 5, qty: 2 })
    expect(totals).toEqual([23, 25, 35])

    // Popped element remains a reactive proxy; mutating detached popped item does not affect cart total
    const popped = cartAlias.pop()!
    expect(totals).toEqual([23, 25, 35, 25])
    popped.price = 999
    expect(totals).toEqual([23, 25, 35, 25])

    stopCart()
  })
})
