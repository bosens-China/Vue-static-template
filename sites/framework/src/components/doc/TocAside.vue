<script setup lang="ts">
export interface TocItem {
  id: string
  label: string
}

const {
  items,
  title,
  markdownHref = '',
  markdownLabel = 'View Markdown',
  backToTopLabel = 'Back to top',
  sectionSelector = '.fw-section[id]',
} = defineProps<{
  items: readonly TocItem[]
  title: string
  markdownHref?: string
  markdownLabel?: string
  backToTopLabel?: string
  sectionSelector?: string
}>()

function handleScrollTop() {
  if (typeof window === 'undefined') return
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
}

if (typeof window !== 'undefined' && 'IntersectionObserver' in window) {
  const sections = Array.from(document.querySelectorAll<HTMLElement>(sectionSelector))
  const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('.fw-toc-link'))
  const setActive = (id: string) => {
    for (const link of tocLinks) {
      link.classList.toggle('is-active', link.dataset.tocId === id)
    }
  }
  if (sections.length > 0 && tocLinks.length > 0) {
    setActive(sections[0]!.id)
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActive((entry.target as HTMLElement).id)
            break
          }
        }
      },
      { rootMargin: '-88px 0px -65% 0px' },
    )
    for (const section of sections) observer.observe(section)
  }
}
</script>

<template>
  <aside class="fw-toc" :aria-label="title">
    <div class="fw-toc-title">{{ title }}</div>
    <ul class="fw-toc-list">
      <li v-for="item in items" :key="item.id">
        <a :href="'#' + item.id" class="fw-toc-link" :data-toc-id="item.id">
          {{ item.label }}
        </a>
      </li>
    </ul>

    <div class="fw-toc-utils">
      <a v-if="markdownHref" :href="markdownHref" class="fw-toc-util" data-no-prerender>
        <svg class="fw-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6M16 13H8M16 17H8" />
        </svg>
        <span>{{ markdownLabel }}</span>
      </a>
      <button type="button" class="fw-toc-util" @click="handleScrollTop">
        <svg class="fw-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 19V5M5 12l7-7 7 7" />
        </svg>
        <span>{{ backToTopLabel }}</span>
      </button>
    </div>
  </aside>
</template>
