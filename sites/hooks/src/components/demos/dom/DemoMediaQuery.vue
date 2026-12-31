<script setup lang="ts">
import '@/styles/demos/widgets.css'
import { computed, usePage } from 'vite-plugin-vue-static'
import { useMediaQuery } from '@vue-static-template/use'

const page = usePage()
const isEn = page.locale === 'en'

const isDesktop = useMediaQuery('(min-width: 1024px)')
const isMobile = useMediaQuery('(max-width: 640px)')
const prefersDark = useMediaQuery('(prefers-color-scheme: dark)')

const activeBreakpoint = computed(() => {
  if (isDesktop.value) return isEn ? 'Desktop (≥ 1024px)' : '桌面端（≥ 1024px）'
  if (isMobile.value) return isEn ? 'Mobile (≤ 640px)' : '移动端（≤ 640px）'
  return isEn ? 'Tablet (641px – 1023px)' : '平板端（641px – 1023px）'
})
</script>

<template>
  <section class="hk-demo" :aria-label="isEn ? 'useMediaQuery live demo' : 'useMediaQuery 演示'">
    <div class="hk-demo-bar">
      <span class="hk-demo-status">
        <span class="hk-demo-dot" aria-hidden="true"></span>
        useMediaQuery()
      </span>
      <span class="hk-demo-pill is-on">{{ activeBreakpoint }}</span>
    </div>
    <div class="hk-demo-body">
      <div class="hk-demo-bp-grid">
        <div class="hk-demo-stat">
          <span class="hk-demo-stat-label">min-width: 1024px</span>
          <span class="hk-demo-stat-value" :class="isDesktop ? 'is-acc' : undefined">
            {{ isDesktop ? 'true' : 'false' }}
          </span>
        </div>
        <div class="hk-demo-stat">
          <span class="hk-demo-stat-label">max-width: 640px</span>
          <span class="hk-demo-stat-value" :class="isMobile ? 'is-acc' : undefined">
            {{ isMobile ? 'true' : 'false' }}
          </span>
        </div>
        <div class="hk-demo-stat">
          <span class="hk-demo-stat-label">prefers-color-scheme: dark</span>
          <span class="hk-demo-stat-value" :class="prefersDark ? 'is-acc' : undefined">
            {{ prefersDark ? 'true' : 'false' }}
          </span>
        </div>
      </div>
    </div>
  </section>
</template>
