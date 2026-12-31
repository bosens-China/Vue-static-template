<script setup lang="ts">
import '@/styles/demos/widgets.css'
import { computed, ref, usePage } from 'vite-plugin-vue-static'
import { useAsyncAction, type AsyncActionContext } from '@vue-static-template/use'

const page = usePage()
const isEn = page.locale === 'en'

const shouldFail = ref(false)
const callSeq = ref(0)
const abortedCount = ref(0)

function waitWithSignal(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const timer = window.setTimeout(() => {
      resolve()
    }, ms)
    signal.addEventListener(
      'abort',
      () => {
        window.clearTimeout(timer)
        abortedCount.value += 1
        reject(new DOMException('Aborted', 'AbortError'))
      },
      { once: true },
    )
  })
}

async function runSimulated(
  { signal }: AsyncActionContext,
  id: number,
  fail: boolean,
): Promise<string> {
  await waitWithSignal(650, signal)
  if (fail) {
    throw new Error(isEn ? `Request #${id} failed (503)` : `请求 #${id} 失败（模拟 503）`)
  }
  return isEn ? `Response #${id} resolved in 650ms` : `请求 #${id} 成功返回（650ms）`
}

const action = useAsyncAction(runSimulated)

const errorText = computed(() => {
  const err = action.error.value
  if (!err) return ''
  return err instanceof Error ? err.message : String(err)
})

function selectSuccess() {
  shouldFail.value = false
}

function selectError() {
  shouldFail.value = true
}

function handleExecute() {
  callSeq.value += 1
  void action.execute(callSeq.value, shouldFail.value)
}

function handleRace() {
  if (typeof window === 'undefined') return
  const fail = shouldFail.value
  callSeq.value += 1
  void action.execute(callSeq.value, fail)
  window.setTimeout(() => {
    callSeq.value += 1
    void action.execute(callSeq.value, fail)
  }, 120)
  window.setTimeout(() => {
    callSeq.value += 1
    void action.execute(callSeq.value, fail)
  }, 240)
}

function handleReset() {
  action.reset()
  callSeq.value = 0
  abortedCount.value = 0
}
</script>

<template>
  <section class="hk-demo" :aria-label="isEn ? 'useAsyncAction live demo' : 'useAsyncAction 演示'">
    <div class="hk-demo-bar">
      <span class="hk-demo-status">
        <span class="hk-demo-dot" aria-hidden="true"></span>
        useAsyncAction()
      </span>
      <div class="hk-demo-toggle" role="group" :aria-label="isEn ? 'Outcome mode' : '响应结果'">
        <button
          type="button"
          class="hk-demo-toggle-opt"
          :class="!shouldFail ? 'is-on' : undefined"
          @click="selectSuccess"
        >
          {{ isEn ? 'Success' : '模拟成功' }}
        </button>
        <button
          type="button"
          class="hk-demo-toggle-opt"
          :class="shouldFail ? 'is-err' : undefined"
          @click="selectError"
        >
          {{ isEn ? 'Error' : '模拟失败' }}
        </button>
      </div>
    </div>
    <div class="hk-demo-body">
      <div class="hk-demo-row">
        <button type="button" class="hk-demo-btn is-primary" @click="handleExecute">
          <span v-if="action.pending.value" class="hk-demo-spinner" aria-hidden="true"></span>
          <span>
            {{
              action.pending.value
                ? isEn
                  ? 'Pending… (click to cancel)'
                  : '请求中…（点击重发取消）'
                : isEn
                  ? 'Send request'
                  : '发起请求'
            }}
          </span>
        </button>
        <button type="button" class="hk-demo-btn" @click="handleRace">
          {{ isEn ? 'Simulate race (×3)' : '并发竞态（×3）' }}
        </button>
        <button type="button" class="hk-demo-btn" @click="handleReset">
          {{ isEn ? 'Reset' : '重置' }}
        </button>
      </div>

      <div class="hk-demo-row">
        <span class="hk-demo-pill" :class="action.pending.value ? 'is-on' : undefined">
          pending: {{ action.pending.value ? 'true' : 'false' }}
        </span>
        <span class="hk-demo-pill"> {{ isEn ? 'dispatched' : '已发起' }}: {{ callSeq }} </span>
        <span class="hk-demo-pill" :class="abortedCount > 0 ? 'is-on' : undefined">
          {{ isEn ? 'stale aborted' : '已取消过期' }}: {{ abortedCount }}
        </span>
      </div>

      <div v-if="errorText" class="hk-demo-result is-error">{{ errorText }}</div>
      <div v-else-if="action.data.value" class="hk-demo-result is-ok">
        {{ action.data.value }}
      </div>
      <div v-else class="hk-demo-result">
        {{
          isEn
            ? 'Click “Simulate race (×3)” to watch older requests abort automatically.'
            : '点击「并发竞态（×3）」观察前两次未完成请求被自动 abort 丢弃。'
        }}
      </div>
    </div>
  </section>
</template>
