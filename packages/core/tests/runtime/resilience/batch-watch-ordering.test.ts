import { describe, expect, it } from 'vitest'
import {
  batch,
  computed,
  effect,
  nextTick,
  onWatcherCleanup,
  ref,
  watch,
  watchEffect,
} from '../../../src/runtime/reactivity.js'
import { mountCompiledSfc } from '../../reliability/helpers/compile-runner.js'

describe('batch() + flush: sync / post / watchEffect / nextTick / effect ordering', () => {
  it('matches non-batch watcher ordering inside batch() while coalescing DOM effect() writes', async () => {
    async function runScenario(useBatch: boolean): Promise<string[]> {
      const state = ref(0)
      const log: string[] = []
      const stopEffect = effect(() => {
        log.push(`dom:${state.value}`)
      })
      const stopSync = watch(
        state,
        (v) => {
          log.push(`sync:${v}`)
          onWatcherCleanup(() => log.push(`cleanup:${v}`))
        },
        { flush: 'sync' },
      )
      const stopPost = watch(state, (v) => {
        log.push(`post:${v}`)
      })
      const stopWe = watchEffect(() => {
        log.push(`effect-post:${state.value}`)
      })

      log.length = 0
      const handler = async (): Promise<void> => {
        state.value = 1
        state.value = 2
        log.push('after-writes')
        await nextTick()
        log.push('after-nextTick')
      }

      if (useBatch) {
        await batch(() => handler())
      } else {
        await handler()
      }

      stopEffect()
      stopSync()
      stopPost()
      stopWe()
      return log
    }

    const outside = await runScenario(false)
    const inside = await runScenario(true)

    expect(outside).toEqual([
      'sync:1',
      'dom:1',
      'cleanup:1',
      'sync:2',
      'dom:2',
      'after-writes',
      'post:2',
      'effect-post:2',
      'after-nextTick',
      'cleanup:2',
    ])
    // Inside batch(), sync watchers fire immediately on each write with cleanup,
    // DOM effect() coalesces to a single write at endBatch() before post watchers,
    // and nextTick() resolves strictly after post watchers settle.
    expect(inside).toEqual([
      'sync:1',
      'cleanup:1',
      'sync:2',
      'after-writes',
      'dom:2',
      'post:2',
      'effect-post:2',
      'after-nextTick',
      'cleanup:2',
    ])
  })

  it('handles nested batch(), computed diamonds, cancellation inside batch(), and error/overflow recovery', async () => {
    const base = ref(1)
    const doubled = computed(() => base.value * 2)
    const tripled = computed(() => base.value * 3)
    const domRuns: string[] = []
    const syncRuns: string[] = []
    const postRuns: number[] = []

    const stopDom = effect(() => domRuns.push(`${doubled.value}:${tripled.value}`))
    const stopSync = watch(doubled, () => syncRuns.push(`${doubled.value}:${tripled.value}`), {
      flush: 'sync',
    })
    const stopPost = watch(doubled, (v) => postRuns.push(v))
    const cancelledPost: number[] = []
    const stopCancel = watch(base, (v) => cancelledPost.push(v))

    domRuns.length = 0
    batch(() => {
      base.value = 2
      batch(() => {
        base.value = 3
        stopCancel()
      })
      // Inner batch exited, outer batch still active: DOM effect has not run yet
      expect(domRuns).toEqual([])
      expect(syncRuns).toEqual(['4:6', '6:9'])
      base.value = 4
    })

    // Outer batch exited: DOM effect ran once with final diamond values
    expect(domRuns).toEqual(['8:12'])
    expect(syncRuns).toEqual(['4:6', '6:9', '8:12'])
    await nextTick()
    expect(postRuns).toEqual([8])
    expect(cancelledPost).toEqual([])
    stopDom()
    stopSync()
    stopPost()

    // Error thrown by a flush: 'sync' watcher inside batch() still flushes DOM effect on endBatch()
    const x = ref(0)
    const domSeen: number[] = []
    const syncSurvivor: number[] = []
    const stopDomX = effect(() => domSeen.push(x.value))
    const stopThrow = watch(
      x,
      () => {
        throw new Error('sync-in-batch-boom')
      },
      { flush: 'sync' },
    )
    const stopSurv = watch(x, (v) => syncSurvivor.push(v), { flush: 'sync' })
    domSeen.length = 0
    expect(() => {
      batch(() => {
        x.value = 5
      })
    }).toThrow('sync-in-batch-boom')
    expect(syncSurvivor).toEqual([5])
    expect(domSeen).toEqual([5])
    stopDomX()
    stopThrow()
    stopSurv()

    // Runaway self-triggering flush: 'sync' watcher inside batch() hits MAX_FLUSH_ITERATIONS cleanly
    const loop = ref(0)
    const stopLoop = watch(
      loop,
      (v) => {
        loop.value = v + 1
      },
      { flush: 'sync' },
    )
    expect(() => {
      batch(() => {
        loop.value = 1
      })
    }).toThrow(/Maximum reactive flush iterations \(100\) exceeded/)
    stopLoop()

    // Array mutator (push/splice) inside batch() still fires flush: 'sync' watch atomically once per call
    const list = ref<number[]>([1, 2, 3])
    const arrSync: number[] = []
    const stopArr = watch(
      () => list.value.length,
      (len) => arrSync.push(len),
      { flush: 'sync' },
    )
    batch(() => {
      list.value.push(4)
      list.value.splice(0, 2)
    })
    expect(arrSync).toEqual([4, 2])
    stopArr()
  })

  it('preserves sync watch + onWatcherCleanup + post watch + await nextTick() inside compiled @click handlers', async () => {
    const log: string[] = []
    let done!: () => void
    const finished = new Promise<void>((resolve) => {
      done = resolve
    })

    const sfc = `<script setup lang="ts">
import { nextTick, onWatcherCleanup, ref, watch, watchEffect } from 'vite-plugin-vue-static'
const count = ref(0)
watch(
  count,
  (v) => {
    log.push('sync:' + v)
    onWatcherCleanup(() => log.push('cleanup:' + v))
  },
  { flush: 'sync' },
)
watch(count, (v) => {
  log.push('post:' + v)
})
watchEffect(() => {
  log.push('effect-post:' + count.value)
})
async function runBatch() {
  count.value = 1
  count.value = 2
  log.push('after-writes')
  await nextTick()
  log.push('after-nextTick')
  done()
}
</script>
<template>
  <div>
    <span class="out">{{ count }}</span>
    <button class="run" @click="runBatch">Run</button>
  </div>
</template>`

    const { doc, js } = await mountCompiledSfc(sfc, '/src/WatchOrdering.vue', { log, done })
    expect(js).toContain('batch(')
    log.length = 0

    doc.querySelector('.run')!.click()
    await finished

    expect(doc.querySelector('.out')!.textContent).toBe('2')
    expect(log).toEqual([
      'sync:1',
      'cleanup:1',
      'sync:2',
      'after-writes',
      'post:2',
      'effect-post:2',
      'after-nextTick',
    ])
  })
})
