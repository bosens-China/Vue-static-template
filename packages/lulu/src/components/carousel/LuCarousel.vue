<script setup lang="ts">
import './LuCarousel.css'
import { computed, ref, useTemplateRef, watchEffect } from 'vite-plugin-vue-static'
import LuIcon from '../icon/LuIcon.vue'

export interface LuCarouselSlide {
  readonly title?: string
  readonly description?: string
  readonly badge?: string
  readonly image?: string
  readonly alt?: string
  readonly href?: string
  readonly meta?: string
}

const {
  slides = [],
  itemsPerView = 1,
  arrows = true,
  dots = true,
  gap = 16,
  loop = false,
  autoplay = 0,
  ariaLabel = '内容轮播',
} = defineProps<{
  slides?: readonly LuCarouselSlide[]
  itemsPerView?: 1 | 2 | 3
  arrows?: boolean
  dots?: boolean
  gap?: number
  loop?: boolean
  autoplay?: number
  ariaLabel?: string
}>()

defineSlots<{ default?: () => unknown }>()

const trackEl = useTemplateRef<HTMLDivElement>('trackRef')
const activeIndex = ref(0)
const totalDots = ref(1)
const paused = ref(false)
const atStart = ref(true)
const atEnd = ref(false)
const dotIndices = computed(() => Array.from({ length: Math.max(1, totalDots.value) }, (_, i) => i))

function reducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  )
}

function getStepWidth(track: HTMLElement): { step: number; count: number; maxScroll: number } {
  const els = Array.from(track.children).filter(
    (el): el is HTMLElement => el instanceof HTMLElement,
  )
  const step =
    els.length >= 2 && els[1].offsetLeft > els[0].offsetLeft
      ? els[1].offsetLeft - els[0].offsetLeft
      : els[0]?.offsetWidth || track.clientWidth || 1
  const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth)
  const count =
    maxScroll <= 2 ? 1 : Math.max(1, Math.min(els.length, Math.round(maxScroll / step) + 1))
  return { step, count, maxScroll }
}

function syncMetrics() {
  const track = trackEl.value
  if (!track) return
  const { step, count, maxScroll } = getStepWidth(track)
  totalDots.value = count
  activeIndex.value =
    maxScroll <= 2 ? 0 : Math.min(count - 1, Math.max(0, Math.round(track.scrollLeft / step)))
  atStart.value = track.scrollLeft <= 2
  atEnd.value = track.scrollLeft >= maxScroll - 2
}

function scrollToIndex(index: number) {
  const track = trackEl.value
  if (!track) return
  const { step, count, maxScroll } = getStepWidth(track)
  const next = loop ? ((index % count) + count) % count : Math.min(count - 1, Math.max(0, index))
  activeIndex.value = next
  track.scrollTo({
    left: next === count - 1 ? maxScroll : Math.min(maxScroll, next * step),
    behavior: reducedMotion() ? 'auto' : 'smooth',
  })
}

function handlePrev() {
  if (loop || !atStart.value) scrollToIndex(activeIndex.value - 1)
}

function handleNext() {
  if (loop || !atEnd.value) scrollToIndex(activeIndex.value + 1)
}

function handlePause() {
  paused.value = true
}

function handleResume() {
  paused.value = false
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    handlePrev()
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    handleNext()
  } else if (event.key === 'Home') {
    event.preventDefault()
    scrollToIndex(0)
  } else if (event.key === 'End') {
    event.preventDefault()
    scrollToIndex(totalDots.value - 1)
  }
}

watchEffect((onCleanup) => {
  const track = trackEl.value
  if (!track) return
  let rafId = 0
  // Defer initial sync so template effects finish hydrating before totalDots mutates.
  let initRafId = window.requestAnimationFrame(() => {
    initRafId = 0
    syncMetrics()
  })
  const onScroll = () => {
    if (rafId) return
    rafId = window.requestAnimationFrame(() => {
      rafId = 0
      syncMetrics()
    })
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(syncMetrics) : null
  ro?.observe(track)
  track.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', syncMetrics, { passive: true })
  onCleanup(() => {
    ro?.disconnect()
    track.removeEventListener('scroll', onScroll)
    window.removeEventListener('resize', syncMetrics)
    if (initRafId) window.cancelAnimationFrame(initRafId)
    if (rafId) window.cancelAnimationFrame(rafId)
  })
})

watchEffect((onCleanup) => {
  if (!autoplay || autoplay <= 0 || paused.value || reducedMotion()) return
  const timer = window.setInterval(() => {
    if (totalDots.value > 1) scrollToIndex(atEnd.value && !loop ? 0 : activeIndex.value + 1)
  }, autoplay)
  onCleanup(() => window.clearInterval(timer))
})
</script>

<template>
  <div
    class="lu-carousel"
    :style="`--_car-cols: ${itemsPerView}; --_car-gap: ${gap}px;`"
    role="region"
    aria-roledescription="carousel"
    :aria-label="ariaLabel"
    @pointerenter="handlePause"
    @pointerleave="handleResume"
    @focusin="handlePause"
    @focusout="handleResume"
    @keydown="handleKeydown"
  >
    <div class="lu-carousel-stage" :class="arrows ? 'lu-carousel-stage--with-arrows' : ''">
      <div ref="trackRef" class="lu-carousel-track" tabindex="0">
        <template v-if="slides.length > 0">
          <article v-for="slide in slides" class="lu-carousel-slide">
            <img
              v-if="slide.image"
              :src="slide.image"
              :alt="slide.alt ?? slide.title ?? ''"
              class="lu-carousel-img"
              loading="lazy"
            />
            <div class="lu-carousel-body">
              <div v-if="slide.badge || slide.meta" class="lu-carousel-meta">
                <span v-if="slide.badge" class="lu-carousel-badge">{{ slide.badge }}</span>
                <span v-if="slide.meta" class="lu-carousel-meta-text">{{ slide.meta }}</span>
              </div>
              <a
                v-if="slide.href && slide.title"
                :href="slide.href"
                class="lu-carousel-title lu-carousel-title--link"
                >{{ slide.title }}</a
              >
              <h3 v-else-if="slide.title" class="lu-carousel-title">{{ slide.title }}</h3>
              <p v-if="slide.description" class="lu-carousel-desc">{{ slide.description }}</p>
            </div>
          </article>
        </template>
        <slot v-else />
      </div>

      <button
        v-if="arrows"
        type="button"
        class="lu-carousel-arrow lu-carousel-arrow--prev"
        aria-label="上一项"
        :disabled="!loop && atStart"
        @click="handlePrev"
      >
        <LuIcon name="chevron-left" :size="18" />
      </button>
      <button
        v-if="arrows"
        type="button"
        class="lu-carousel-arrow lu-carousel-arrow--next"
        aria-label="下一项"
        :disabled="!loop && atEnd"
        @click="handleNext"
      >
        <LuIcon name="chevron-right" :size="18" />
      </button>

      <div class="lu-carousel-dots-slot">
        <div
          v-if="dots && totalDots > 1"
          class="lu-carousel-dots"
          role="tablist"
          aria-label="轮播指示器"
        >
          <button
            v-for="dotIdx in dotIndices"
            type="button"
            role="tab"
            class="lu-carousel-dot"
            :class="activeIndex === dotIdx ? 'lu-carousel-dot--active' : ''"
            :aria-selected="activeIndex === dotIdx ? 'true' : 'false'"
            :aria-label="`切换到第 ${dotIdx + 1} 项`"
            @click="scrollToIndex(dotIdx)"
          />
        </div>
      </div>
    </div>
  </div>
</template>
