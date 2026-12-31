<script setup lang="ts">
import { computed, ref, usePage } from 'vite-plugin-vue-static'
import { defineStore } from '@vue-static-template/use'

type Density = 'compact' | 'comfortable'

const page = usePage()
const isEn = page.locale === 'en'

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

const comfortableLabel = isEn ? 'Comfortable' : '舒适'
const compactLabel = isEn ? 'Compact' : '紧凑'
const densityLabel = computed(() =>
  panelB.density.value === 'compact' ? compactLabel : comfortableLabel,
)

function handleInc() {
  panelA.increment()
}

function handleDec() {
  panelA.decrement()
}

function setComfortable() {
  panelA.setDensity('comfortable')
}

function setCompact() {
  panelA.setDensity('compact')
}

function handleReset() {
  panelB.$reset()
}
</script>

<template>
  <section
    class="ed-wb"
    :aria-label="isEn ? 'defineStore live workbench' : 'defineStore 实时同步演示'"
  >
    <div class="ed-wb-bar">
      <div class="ed-wb-status">
        <span class="ed-wb-dot" aria-hidden="true"></span>
        <span class="ed-wb-live">
          {{ isEn ? 'Live sessionStorage sync' : 'sessionStorage 实时同步' }}
        </span>
        <code class="ed-wb-fn">useDemoPrefsStore()</code>
      </div>
      <button type="button" class="ed-wb-reset" @click="handleReset">
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
        </svg>
        <span>$reset()</span>
      </button>
    </div>

    <div class="ed-wb-stage">
      <div class="ed-wb-card">
        <div class="ed-wb-card-head">
          <span class="ed-wb-card-title">{{ isEn ? 'Pane A · Write' : '面板 A · 写入' }}</span>
          <span class="ed-wb-card-meta">storeA</span>
        </div>

        <div class="ed-wb-metric-row">
          <strong class="ed-wb-num" data-demo-count-a>{{ panelA.count.value }}</strong>
          <div class="ed-wb-steppers">
            <button
              type="button"
              class="ed-wb-btn"
              :aria-label="isEn ? 'Decrease count' : '计数减一'"
              @click="handleDec"
            >
              -1
            </button>
            <button
              type="button"
              class="ed-wb-btn is-primary"
              :aria-label="isEn ? 'Increase count' : '计数加一'"
              @click="handleInc"
            >
              +1
            </button>
          </div>
        </div>

        <div class="ed-wb-foot">
          <span class="ed-wb-label">{{ isEn ? 'Density' : '界面密度' }}</span>
          <div class="ed-wb-seg" role="radiogroup" :aria-label="isEn ? 'Density' : '界面密度'">
            <button
              type="button"
              role="radio"
              class="ed-wb-seg-item"
              :class="panelA.density.value === 'comfortable' ? 'is-active' : undefined"
              :aria-checked="panelA.density.value === 'comfortable'"
              @click="setComfortable"
            >
              {{ comfortableLabel }}
            </button>
            <button
              type="button"
              role="radio"
              class="ed-wb-seg-item"
              :class="panelA.density.value === 'compact' ? 'is-active' : undefined"
              :aria-checked="panelA.density.value === 'compact'"
              @click="setCompact"
            >
              {{ compactLabel }}
            </button>
          </div>
        </div>
      </div>

      <div class="ed-wb-bridge" aria-hidden="true">
        <span class="ed-wb-sync">⇄</span>
      </div>

      <div
        class="ed-wb-card"
        :class="panelB.density.value === 'compact' ? 'is-compact' : undefined"
      >
        <div class="ed-wb-card-head">
          <span class="ed-wb-card-title">
            {{ isEn ? 'Pane B · Live Mirror' : '面板 B · 实时镜像' }}
          </span>
          <span class="ed-wb-card-meta">storeB</span>
        </div>

        <div class="ed-wb-metric-row">
          <strong class="ed-wb-num" data-demo-count-b>{{ panelB.count.value }}</strong>
          <span class="ed-wb-derived">2x = {{ panelB.doubled.value }}</span>
        </div>

        <div class="ed-wb-foot">
          <span class="ed-wb-label">{{ isEn ? 'Active density' : '当前同步密度' }}</span>
          <span class="ed-wb-state" data-demo-density-b>{{ densityLabel }}</span>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.ed-wb {
  margin-bottom: 40px;
  border: 1px solid var(--rule);
  border-radius: 14px;
  background: var(--surface);
  overflow: hidden;
}
.ed-wb-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  padding: 11px 18px;
  border-bottom: 1px solid var(--rule);
}
.ed-wb-status {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.ed-wb-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--acc);
  flex-shrink: 0;
}
.ed-wb-live {
  font: 600 0.8125rem / 1.3 var(--sans);
  color: var(--ink);
}
.ed-wb-fn {
  font: 500 0.78125rem / 1.3 var(--mono);
  color: var(--ink3);
}
.ed-wb-reset {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--rule2);
  background: var(--surface-elevated);
  color: var(--ink2);
  font: 500 0.78125rem / 1 var(--mono);
  cursor: pointer;

  &:hover {
    color: var(--ink);
    border-color: var(--ink3);
  }
}
.ed-wb-stage {
  padding: 18px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 12px;
}
.ed-wb-card {
  padding: 18px 20px;
  border: 1px solid var(--rule);
  border-radius: 11px;
  background: var(--surface-elevated);
  display: flex;
  flex-direction: column;
  gap: 16px;
  transition:
    padding 160ms var(--ease),
    gap 160ms var(--ease);

  &.is-compact {
    padding: 12px 16px;
    gap: 10px;
  }
}
.ed-wb-card-head,
.ed-wb-metric-row,
.ed-wb-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.ed-wb-card-title {
  font: 600 0.8125rem / 1.3 var(--sans);
  color: var(--ink2);
}
.ed-wb-card-meta {
  font: 500 0.75rem / 1.3 var(--mono);
  color: var(--ink3);
}
.ed-wb-num {
  font: 700 2rem / 1 var(--mono);
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
  color: var(--acc);
}
.ed-wb-steppers {
  display: inline-flex;
  gap: 6px;
}
.ed-wb-btn {
  min-width: 38px;
  height: 34px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--rule2);
  background: transparent;
  color: var(--ink);
  font: 600 0.8125rem / 1 var(--mono);
  cursor: pointer;

  &:hover {
    background: var(--wash);
  }

  &.is-primary {
    border-color: var(--acc);
    background: var(--acc);
    color: var(--acc-ink);

    &:hover {
      opacity: 0.9;
    }
  }
}
.ed-wb-derived {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--acc-wash);
  color: var(--acc);
  font: 600 0.8125rem / 1.3 var(--mono);
  font-variant-numeric: tabular-nums;
}
.ed-wb-foot {
  padding-top: 12px;
  border-top: 1px solid var(--rule);
}
.ed-wb-label {
  font-size: 0.8125rem;
  color: var(--ink3);
}
.ed-wb-state {
  font: 600 0.8125rem / 1.3 var(--sans);
  color: var(--ink);
}
.ed-wb-seg {
  display: inline-flex;
  padding: 2px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--rule);
}
.ed-wb-seg-item {
  height: 26px;
  padding: 0 11px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--ink2);
  font: 500 0.78125rem / 1 var(--sans);
  cursor: pointer;

  &.is-active {
    background: var(--surface-elevated);
    color: var(--ink);
    font-weight: 600;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
  }
}
.ed-wb-bridge {
  display: flex;
  align-items: center;
  justify-content: center;
}
.ed-wb-sync {
  width: 30px;
  height: 30px;
  border-radius: 999px;
  border: 1px solid var(--rule2);
  background: var(--surface-elevated);
  color: var(--acc);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font: 600 0.875rem / 1 var(--sans);
}
@media (max-width: 720px) {
  .ed-wb-stage {
    grid-template-columns: 1fr;
  }
  .ed-wb-sync {
    transform: rotate(90deg);
  }
}
</style>
