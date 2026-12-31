<script setup lang="ts">
import '@/styles/demos/widgets.css'
import { computed, ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import { useIntersectionObserver } from '@vue-static-template/use'

const page = usePage()
const isEn = page.locale === 'en'

const viewportEl = useTemplateRef<HTMLElement>('viewportEl')
const sentinelEl = useTemplateRef<HTMLElement>('sentinelEl')
const isIntersecting = ref(false)
const ratioPct = ref(0)

const ratioWidth = computed(() => `${ratioPct.value}%`)

useIntersectionObserver(
  sentinelEl,
  (entries) => {
    const entry = entries[0]
    if (!entry) return
    isIntersecting.value = entry.isIntersecting
    ratioPct.value = Math.round(entry.intersectionRatio * 100)
  },
  {
    root: viewportEl,
    threshold: [0, 0.25, 0.5, 0.75, 1],
  },
)

function scrollToTarget() {
  sentinelEl.value?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

function scrollToTop() {
  viewportEl.value?.scrollTo({ top: 0, behavior: 'smooth' })
}
</script>

<template>
  <section
    class="hk-demo"
    :aria-label="isEn ? 'useIntersectionObserver live demo' : 'useIntersectionObserver 演示'"
  >
    <div class="hk-demo-bar">
      <span class="hk-demo-status">
        <span class="hk-demo-dot" aria-hidden="true"></span>
        useIntersectionObserver()
      </span>
      <div class="hk-demo-row">
        <button type="button" class="hk-demo-btn" @click="scrollToTop">
          {{ isEn ? 'Top' : '回顶部' }}
        </button>
        <button type="button" class="hk-demo-btn is-primary" @click="scrollToTarget">
          {{ isEn ? 'Scroll to target' : '滚动到目标' }}
        </button>
      </div>
    </div>
    <div class="hk-demo-body">
      <div class="hk-demo-row">
        <span class="hk-demo-pill" :class="isIntersecting ? 'is-on' : undefined">
          isIntersecting: {{ isIntersecting ? 'true' : 'false' }}
        </span>
        <span class="hk-demo-pill" :class="ratioPct > 0 ? 'is-on' : undefined">
          ratio: {{ ratioPct }}%
        </span>
      </div>
      <div class="hk-demo-meter">
        <div class="hk-demo-meter-fill" :style="{ width: ratioWidth }"></div>
      </div>
      <div ref="viewportEl" class="hk-demo-scrollbox">
        <div class="hk-demo-spacer">
          {{
            isEn
              ? 'Scroll down inside this box to reveal the target sentinel ↓'
              : '在此区域向下滚动以触发目标进入视口 ↓'
          }}
        </div>
        <div
          ref="sentinelEl"
          class="hk-demo-sentinel"
          :class="isIntersecting ? 'is-in' : undefined"
        >
          <strong>
            {{
              isIntersecting
                ? isEn
                  ? 'Target visible'
                  : '目标已进入视口'
                : isEn
                  ? 'Target outside'
                  : '目标在视口外'
            }}
          </strong>
          <span class="hk-demo-stat-label">{{ ratioPct }}%</span>
        </div>
        <div class="hk-demo-spacer">
          {{ isEn ? 'Keep scrolling to hide it again ↑' : '继续滚动可将目标移出视口 ↑' }}
        </div>
      </div>
    </div>
  </section>
</template>
