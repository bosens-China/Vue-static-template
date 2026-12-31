<script setup lang="ts">
import '@/styles/demos/widgets.css'
import { computed, ref, usePage } from 'vite-plugin-vue-static'
import { defineStore } from '@vue-static-template/use'

const page = usePage()
const isEn = page.locale === 'en'

type AccentKey = 'emerald' | 'blue' | 'amber'

const ACCENT_HEX: Record<AccentKey, string> = {
  emerald: '#059669',
  blue: '#2563eb',
  amber: '#d97706',
}

const useDemoPrefsStore = defineStore(
  'hooks-site-store-demo',
  () => {
    const count = ref(1)
    const accent = ref<AccentKey>('emerald')
    const doubled = computed(() => count.value * 2)

    function increment() {
      count.value += 1
    }

    function decrement() {
      if (count.value > 0) count.value -= 1
    }

    function setAccent(next: AccentKey) {
      accent.value = next
    }

    return { count, accent, doubled, increment, decrement, setAccent }
  },
  { persist: 'session' },
)

const storeA = useDemoPrefsStore()
const storeB = useDemoPrefsStore()

function inc() {
  storeA.increment()
}

function dec() {
  storeA.decrement()
}

function pickEmerald() {
  storeA.setAccent('emerald')
}

function pickBlue() {
  storeA.setAccent('blue')
}

function pickAmber() {
  storeA.setAccent('amber')
}

function reset() {
  storeB.$reset()
}
</script>

<template>
  <section
    class="hk-demo"
    :aria-label="isEn ? 'defineStore live demo' : 'defineStore 实时同步演示'"
  >
    <div class="hk-demo-bar">
      <span class="hk-demo-status">
        <span class="hk-demo-dot" aria-hidden="true"></span>
        {{ isEn ? 'Live sessionStorage sync' : 'sessionStorage 实时同步' }}
      </span>
      <button type="button" class="hk-demo-btn" @click="reset">$reset()</button>
    </div>
    <div class="hk-demo-body">
      <div class="hk-demo-grid">
        <div class="hk-demo-card">
          <div class="hk-demo-card-head">
            <span>{{ isEn ? 'Pane A · Write' : '面板 A · 写入' }}</span>
            <code>storeA</code>
          </div>
          <div class="hk-demo-row">
            <strong class="hk-demo-num" :style="{ color: ACCENT_HEX[storeA.accent.value] }">
              {{ storeA.count.value }}
            </strong>
            <button type="button" class="hk-demo-btn" @click="dec">-1</button>
            <button type="button" class="hk-demo-btn is-primary" @click="inc">+1</button>
          </div>
          <div class="hk-demo-row">
            <button
              type="button"
              class="hk-demo-swatch-btn"
              :class="storeA.accent.value === 'emerald' ? 'is-on' : undefined"
              @click="pickEmerald"
            >
              <span class="hk-demo-swatch" style="background: #059669"></span>
              <span>Emerald</span>
            </button>
            <button
              type="button"
              class="hk-demo-swatch-btn"
              :class="storeA.accent.value === 'blue' ? 'is-on' : undefined"
              @click="pickBlue"
            >
              <span class="hk-demo-swatch" style="background: #2563eb"></span>
              <span>Blue</span>
            </button>
            <button
              type="button"
              class="hk-demo-swatch-btn"
              :class="storeA.accent.value === 'amber' ? 'is-on' : undefined"
              @click="pickAmber"
            >
              <span class="hk-demo-swatch" style="background: #d97706"></span>
              <span>Amber</span>
            </button>
          </div>
        </div>
        <div class="hk-demo-card">
          <div class="hk-demo-card-head">
            <span>{{ isEn ? 'Pane B · Mirror' : '面板 B · 实时镜像' }}</span>
            <code>storeB</code>
          </div>
          <div class="hk-demo-row">
            <strong class="hk-demo-num" :style="{ color: ACCENT_HEX[storeB.accent.value] }">
              {{ storeB.count.value }}
            </strong>
            <span class="hk-demo-pill is-on">2x = {{ storeB.doubled.value }}</span>
          </div>
          <div class="hk-demo-row">
            <span class="hk-demo-swatch" :style="{ background: ACCENT_HEX[storeB.accent.value] }">
            </span>
            <code class="hk-inline-code">{{ storeB.accent.value }}</code>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
