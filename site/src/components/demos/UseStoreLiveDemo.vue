<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
import { defineStore } from '@vue-static-template/use'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuCard from '@vue-static-template/lulu/LuCard.vue'
import LuSegmented from '@vue-static-template/lulu/LuSegmented.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
import type { LuSegmentedOption } from '@vue-static-template/lulu/types'

type Density = 'compact' | 'comfortable'

const useDemoPrefsStore = defineStore(
  'vst-site-store-demo',
  () => {
    const count = ref(1)
    const density = ref<Density>('comfortable')
    const doubled = computed(() => count.value * 2)

    function increment() {
      count.value += 1
    }

    function decrement() {
      if (count.value > 0) count.value -= 1
    }

    function setDensity(next: Density) {
      density.value = next
    }

    return { count, density, doubled, increment, decrement, setDensity }
  },
  { persist: 'session' },
)

const panelA = useDemoPrefsStore()
const panelB = useDemoPrefsStore()

const densityOptions: readonly LuSegmentedOption[] = [
  { value: 'comfortable', label: '舒适' },
  { value: 'compact', label: '紧凑' },
]

const densityLabel = computed(() => (panelB.density.value === 'compact' ? '紧凑' : '舒适'))

function handleInc() {
  panelA.increment()
}

function handleDec() {
  panelA.decrement()
}

function handleDensityChange(value: string) {
  if (value === 'compact' || value === 'comfortable') {
    panelA.setDensity(value)
  }
}

function handleReset() {
  panelB.$reset()
}
</script>

<template>
  <section class="store-demo" aria-label="defineStore 实时演示">
    <div class="store-demo-head">
      <div class="store-demo-head-copy">
        <h2 class="store-demo-title">实时体验：同页双实例单例同步 + session 持久化</h2>
        <p class="store-demo-desc">
          下方左右两个面板各自调用
          <code>useDemoPrefsStore()</code>，修改任意一侧立即同步另一侧，刷新当前标签页仍保留状态。
        </p>
      </div>
      <div class="store-demo-badge-wrap">
        <LuTag variant="primary" size="sm">Live @vue-static-template/use</LuTag>
      </div>
    </div>

    <div class="store-demo-grid">
      <LuCard title="面板 A（写入控制）" badge="useDemoPrefsStore()" padding="md">
        <div class="store-demo-stack">
          <div class="store-demo-row">
            <span class="store-demo-label">计数：</span>
            <strong class="store-demo-val" data-demo-count-a>{{ panelA.count.value }}</strong>
            <div class="store-demo-btns">
              <LuButton size="sm" @click="handleDec">-1</LuButton>
              <LuButton size="sm" variant="primary" @click="handleInc">+1</LuButton>
            </div>
          </div>
          <div class="store-demo-row">
            <span class="store-demo-label">密度：</span>
            <LuSegmented
              size="sm"
              :options="densityOptions"
              :modelValue="panelA.density.value"
              ariaLabel="界面密度"
              @change="handleDensityChange"
            />
          </div>
        </div>
      </LuCard>

      <LuCard title="面板 B（实时镜像）" badge="共享单例" padding="md">
        <div
          class="store-demo-stack"
          :class="panelB.density.value === 'compact' ? 'is-compact' : undefined"
        >
          <div class="store-demo-row">
            <span class="store-demo-label">同步计数：</span>
            <strong class="store-demo-val" data-demo-count-b>{{ panelB.count.value }}</strong>
            <LuTag size="sm" appearance="outline">双倍 {{ panelB.doubled.value }}</LuTag>
          </div>
          <div class="store-demo-row">
            <span class="store-demo-label">当前密度：</span>
            <LuTag variant="primary" size="sm" data-demo-density-b>{{ densityLabel }}</LuTag>
            <LuButton size="sm" variant="default" icon="refresh-cw" @click="handleReset">
              $reset()
            </LuButton>
          </div>
        </div>
      </LuCard>
    </div>
  </section>
</template>

<style scoped>
.store-demo {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px;
  margin-bottom: 32px;
  border-radius: calc(var(--ui-radius, 6px) + 2px);
  border: 1px solid var(--vst-soft-border);
  background-color: var(--vst-soft-bg);
}

.store-demo-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.store-demo-head-copy {
  flex: 1 1 0;
  min-width: 0;
}

.store-demo-badge-wrap {
  flex-shrink: 0;
}

.store-demo-title {
  margin: 0 0 6px;
  font-size: 16px;
  font-weight: 700;
  color: var(--ui-heading, #1e2433);
}

.store-demo-desc {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--ui-gray, #767f90);
}

.store-demo-desc code {
  padding: 2px 5px;
  border-radius: 4px;
  background-color: var(--ui-code-bg, #f6f8fa);
  font-family: var(--ui-font-mono, ui-monospace, monospace);
  font-size: 0.875em;
  color: var(--ui-heading, #1e2433);
}

.store-demo-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.store-demo-grid :deep(.lu-card-header) {
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
}

.store-demo-grid :deep(.lu-card-title) {
  white-space: nowrap;
}

.store-demo-grid :deep(.lu-card-extra) {
  margin-left: 0;
}

.store-demo-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.store-demo-stack.is-compact {
  gap: 6px;
}

.store-demo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.store-demo-label {
  font-size: 14px;
  color: var(--ui-gray, #767f90);
}

.store-demo-val {
  min-width: 24px;
  font-family: var(--ui-font-mono, monospace);
  font-size: 16px;
  color: var(--ui-blue);
}

.store-demo-btns {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

@media (max-width: 720px) {
  .store-demo {
    padding: 16px;
  }

  .store-demo-head {
    flex-direction: column;
  }

  .store-demo-grid {
    grid-template-columns: 1fr;
  }
}
</style>
