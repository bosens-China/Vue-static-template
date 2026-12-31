<script setup lang="ts">
import { definePageMeta, ref, usePage } from 'vite-plugin-vue-static'
import DemoDebounce from '@/components/demos/state/DemoDebounce.vue'
import HeroGraphic from '@/components/HeroGraphic.vue'
import { getHookCategories } from '@/data/catalog'

const page = usePage()
const isEn = page.locale === 'en'
const localeKey = isEn ? 'en' : 'zh'
const hooksBase = isEn ? `${page.rootPrefix}en/hooks/` : `${page.rootPrefix}hooks/`

const categories = getHookCategories(localeKey)
const copied = ref(false)
let timer: number | undefined

definePageMeta({
  title: isEn ? '@vue-static-template/use · Hooks' : '@vue-static-template/use · Hooks 组合式函数',
  description: isEn
    ? 'Tree-shakable, SSR-safe browser and reactivity composables for Vue Static Template.'
    : '面向 Vue Static Template 的按需浏览器与响应式组合式函数包。',
})

async function handleCopyInstall() {
  if (typeof navigator === 'undefined' || !navigator.clipboard) return
  try {
    await navigator.clipboard.writeText('pnpm add @vue-static-template/use')
  } catch {
    return
  }
  copied.value = true
  if (timer !== undefined) window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    copied.value = false
    timer = undefined
  }, 1600)
}
</script>

<template>
  <div class="hk-hub">
    <header class="hk-hero">
      <div class="hk-hero-copy">
        <p class="hk-eyebrow">
          {{
            isEn
              ? '12 Tree-Shakable Composables · Zero vue Dep'
              : '12 个可摇树组合式函数 · 零 vue 包依赖'
          }}
        </p>
        <h1 class="hk-hero-h1">@vue-static-template/use</h1>
        <p class="hk-hero-lead">
          {{
            isEn
              ? 'On-demand Web Storage persistence, timing helpers, race-safe async actions, cross-page defineStore with anti-flash hydration, and SSR-safe DOM observers built directly on @vue-static-template/core/reactivity.'
              : '直接基于 @vue-static-template/core/reactivity 构建，提供 Web Storage 持久化、防抖节流、竞态保护异步操作、跨页防闪烁 defineStore 与 SSR 安全的 DOM 观察器。'
          }}
        </p>
        <div class="hk-hero-actions">
          <a :href="hooksBase + 'overview.html'" class="hk-cta-primary">
            {{ isEn ? 'Read Guide' : '开始阅读' }}
          </a>
          <button type="button" class="hk-cta-cli" @click="handleCopyInstall">
            <span>$ pnpm add @vue-static-template/use</span>
            <svg
              v-if="copied"
              class="hk-svg"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              style="color: var(--hk-acc)"
              aria-hidden="true"
            >
              <path d="M20 6 9 17l-5-5" />
            </svg>
            <svg
              v-else
              class="hk-svg"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              style="color: var(--hk-acc)"
              aria-hidden="true"
            >
              <rect x="9" y="9" width="13" height="13" rx="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
          </button>
        </div>
      </div>

      <HeroGraphic />
    </header>

    <section class="hk-hub-section">
      <h2 class="hk-hub-h2">{{ isEn ? 'Try It Live' : '在线体验' }}</h2>
      <DemoDebounce />
    </section>

    <section v-for="group in categories" :key="group.id" class="hk-hub-section">
      <h2 class="hk-hub-h2">{{ group.label }}</h2>
      <div class="hk-card-grid">
        <a
          v-for="item in group.items"
          :key="item.slug"
          :href="hooksBase + item.slug + '.html'"
          class="hk-card"
        >
          <span class="hk-card-name">{{ item.navLabel }}</span>
          <p class="hk-card-desc">{{ item.shortDesc }}</p>
        </a>
      </div>
    </section>
  </div>
</template>
