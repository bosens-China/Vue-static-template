<script setup lang="ts">
import { useTemplateRef } from 'vite-plugin-vue-static'

interface TocItem {
  id: string
  heading: string
}

const { items = [] } = defineProps<{
  items?: TocItem[]
}>()

const ACTIVE_OFFSET = 112
const tocAside = useTemplateRef<HTMLElement>('tocAside')

function decodeHashId(raw: string): string {
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

function setupPageToc() {
  const aside = tocAside.value
  if (!aside) return

  const links = Array.from(aside.querySelectorAll<HTMLAnchorElement>('a.toc-link[href^="#"]'))
  const entries: Array<{ id: string; link: HTMLAnchorElement; target: HTMLElement }> = []
  for (const link of links) {
    const href = link.getAttribute('href')
    if (!href || href.length <= 1) continue
    const id = decodeHashId(href.slice(1))
    const target = document.getElementById(id)
    if (target) entries.push({ id, link, target })
  }
  if (entries.length === 0) return

  let currentIndex = -1
  let rafId = 0

  const ensureLinkVisible = (link: HTMLAnchorElement) => {
    if (aside.scrollHeight <= aside.clientHeight) return
    const asideRect = aside.getBoundingClientRect()
    const linkRect = link.getBoundingClientRect()
    const padding = Math.min(48, Math.floor(aside.clientHeight * 0.2))
    const relativeTop = linkRect.top - asideRect.top
    const relativeBottom = linkRect.bottom - asideRect.top
    if (relativeTop >= padding && relativeBottom <= aside.clientHeight - padding) return

    const targetTop = aside.scrollTop + relativeTop - aside.clientHeight / 2 + linkRect.height / 2
    const maxScrollTop = aside.scrollHeight - aside.clientHeight
    const clampedTop = Math.max(0, Math.min(maxScrollTop, targetTop))
    if (typeof aside.scrollTo === 'function') {
      aside.scrollTo({ top: clampedTop, behavior: 'smooth' })
    } else {
      aside.scrollTop = clampedTop
    }
  }

  const setActive = (index: number, shouldScrollContainer: boolean) => {
    if (index === currentIndex) return
    if (currentIndex >= 0) {
      const prev = entries[currentIndex]
      if (prev) {
        prev.link.classList.remove('toc-link-active')
        prev.link.removeAttribute('aria-current')
      }
    }
    currentIndex = index
    const next = entries[currentIndex]
    if (!next) return
    next.link.classList.add('toc-link-active')
    next.link.setAttribute('aria-current', 'location')
    if (shouldScrollContainer) {
      ensureLinkVisible(next.link)
    }
  }

  const resolveActiveIndex = (): number => {
    if (window.scrollY <= 8) return 0
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
      return entries.length - 1
    }
    let activeIndex = 0
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i]
      if (entry && entry.target.getBoundingClientRect().top <= ACTIVE_OFFSET) {
        activeIndex = i
      }
    }
    return activeIndex
  }

  let lockUntil = 0

  const updateActive = () => {
    setActive(resolveActiveIndex(), true)
  }

  const scheduleUpdate = () => {
    if (Date.now() < lockUntil || rafId) return
    rafId = window.requestAnimationFrame(() => {
      rafId = 0
      if (Date.now() < lockUntil) return
      updateActive()
    })
  }

  const syncFromHash = () => {
    const rawHash = window.location.hash.slice(1)
    if (rawHash) {
      const hashId = decodeHashId(rawHash)
      const hashIndex = entries.findIndex((entry) => entry.id === hashId)
      if (hashIndex !== -1) {
        lockUntil = Date.now() + 250
        setActive(hashIndex, true)
        return
      }
    }
    updateActive()
  }

  entries.forEach((entry, index) => {
    entry.link.addEventListener('click', () => {
      lockUntil = Date.now() + 250
      setActive(index, true)
    })
  })

  window.addEventListener('scroll', scheduleUpdate, { passive: true })
  window.addEventListener('resize', scheduleUpdate, { passive: true })
  window.addEventListener('hashchange', syncFromHash)
  syncFromHash()
}

setupPageToc()
</script>

<template>
  <aside
    ref="tocAside"
    aria-label="本页目录"
    class="toc-aside hidden xl:block sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto space-y-3 pl-1 pr-2 pb-8"
  >
    <p
      v-if="items.length > 0"
      class="pl-3.5 text-xs font-bold uppercase tracking-wider text-muted-foreground m-0"
    >
      本页目录
    </p>
    <ul v-if="items.length > 0" class="border-l border-border space-y-1 text-sm list-none p-0 m-0">
      <li v-for="item in items">
        <a
          :href="'#' + item.id"
          class="toc-link block py-1 pl-3.5 -ml-[1.5px] border-l-2 border-transparent leading-snug no-underline"
        >
          {{ item.heading }}
        </a>
      </li>
    </ul>
  </aside>
</template>

<style scoped>
.toc-aside {
  scrollbar-width: thin;
}

.toc-link {
  color: hsl(var(--muted-foreground));
  transition:
    color 0.15s ease,
    border-color 0.15s ease;

  &:hover {
    color: hsl(var(--primary));
  }

  &.toc-link-active {
    color: hsl(var(--primary));
    border-left-color: hsl(var(--primary));
    font-weight: 600;
  }
}
</style>
