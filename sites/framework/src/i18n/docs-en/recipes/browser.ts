import type { DocEntry } from '../../../data/doc-types.js'
import { enDocMeta } from '../../docs-en-meta.js'

export const browserRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-browser-libs',
    ...enDocMeta['recipe-browser-libs']!,
    sections: [
      {
        id: 'recipe-build-vs-browser',
        heading: 'Build-Time vs. Browser Responsibilities',
        paragraphs: [
          'Ask one question first: **does every visitor see the exact same data?** If yes, fetch it with top-level `await` in `src/data/*.ts` or `.paths.ts`; otherwise fetch in the browser.',
        ],
        table: {
          headers: ['Use Case', 'Phase', 'Recommended Pattern'],
          rows: [
            [
              'Public rankings, release notes, static feeds',
              'Build time',
              'Top-level `await fetch()` in `src/data/*.ts` (0 B JS)',
            ],
            [
              'User-triggered live requests',
              'Browser',
              '`useAsyncAction()` from `@vue-static-template/use`',
            ],
            [
              'Native DOM mounting & 3rd-party libs',
              'Browser',
              '`useTemplateRef()` paired with `useElementEffect()`',
            ],
            [
              'Heavy charts or editors',
              'Browser (lazy)',
              'Dynamic `await import(...)` inside handlers/effects',
            ],
          ],
        },
        tip: {
          variant: 'destructive',
          title: 'Never Read Browser Globals in Top-Level const Used in Templates',
          body: 'Patterns like `const theme = localStorage.getItem("theme")` trigger `STATIC_EVAL_ERROR`. Initialize `const theme = ref("light")` and update it at top level or inside a `useXxx()` composable.',
        },
      },
      {
        id: 'recipe-remote-build',
        heading: 'Build-Time Data Fetching (0 B JS)',
        paragraphs: [
          '`src/data/*.ts` supports top-level `await`, embedding fetched results straight into HTML with zero browser JS. Throw on non-OK responses so CI catches upstream failures immediately.',
        ],
        code: {
          lang: 'ts',
          title: 'src/data/release.ts',
          content: `interface Release {
  tag_name: string
  html_url: string
}

const res = await fetch('https://api.github.com/repos/vuejs/core/releases/latest')
if (!res.ok) throw new Error('Failed to fetch release: ' + res.status)

export const latest = (await res.json()) as Release`,
        },
      },
      {
        id: 'recipe-remote-browser',
        heading: 'Browser Requests with useAsyncAction',
        paragraphs: [
          'For search-as-you-type or interactive filters, use [useAsyncAction](../../hooks/use-async-action.html) from `@vue-static-template/use`: it manages `pending`, `error`, and `data`, and aborts superseded requests automatically via `AbortSignal`.',
        ],
        code: {
          lang: 'vue',
          title: 'src/components/SearchPosts.vue',
          content: `<script setup lang="ts">
import { usePage } from 'vite-plugin-vue-static'
import { useAsyncAction } from '@vue-static-template/use'

interface PostItem {
  title: string
  url: string
}

const page = usePage()
const { data: items, error, pending, execute } = useAsyncAction(
  async ({ signal }, keyword: string) => {
    const res = await fetch(page.rootPrefix + 'search-index.json', { signal })
    if (!res.ok) throw new Error(String(res.status))
    const list = (await res.json()) as PostItem[]
    const q = keyword.trim().toLowerCase()
    return q ? list.filter((item) => item.title.toLowerCase().includes(q)).slice(0, 5) : list.slice(0, 5)
  },
  { initialData: [] as PostItem[] },
)

function handleSearch(event: Event) {
  execute((event.target as HTMLInputElement).value)
}

execute('')
</script>

<template>
  <input type="search" placeholder="Filter posts" @input="handleSearch($event)" />
  <p v-if="pending">Loading…</p>
  <p v-else-if="error">Failed to load. Please try again later.</p>
  <ul v-else-if="items">
    <li v-for="item in items" :key="item.url"><a :href="item.url">{{ item.title }}</a></li>
  </ul>
</template>`,
        },
        bullets: [
          'Always prefix static JSON URLs with `page.rootPrefix` so subpath deployments work.',
          'Keep the first context parameter in the callback signature even when `signal` is unused (e.g. `async (_ctx, id: string) => ...`).',
        ],
      },
      {
        id: 'recipe-third-party',
        heading: 'Mounting & Cleaning Up 3rd-Party Libraries',
        paragraphs: [
          'For DOM-imperative libraries (charts, editors, maps), grab the element with `useTemplateRef()` and tie initialization + cleanup to [useElementEffect](../../hooks/dom.html). Lazy-load heavy packages with `await import(...)`.',
        ],
        code: {
          lang: 'vue',
          title: 'src/components/ChartBox.vue',
          content: `<script setup lang="ts">
import { ref, useTemplateRef } from 'vite-plugin-vue-static'
import { useElementEffect } from '@vue-static-template/use'

const host = useTemplateRef<HTMLDivElement>('host')
const open = ref(false)

function toggleChart() {
  open.value = !open.value
}

useElementEffect(host, (el) => {
  let disposed = false
  let chart: { destroy: () => void } | undefined

  void import('chart.js/auto').then(({ Chart }) => {
    if (disposed) return
    const canvas = document.createElement('canvas')
    el.replaceChildren(canvas)
    chart = new Chart(canvas, {
      type: 'bar',
      data: { labels: ['A', 'B'], datasets: [{ data: [3, 5] }] },
    })
  })

  return () => {
    disposed = true
    chart?.destroy()
  }
})
</script>

<template>
  <button type="button" @click="toggleChart">Toggle Chart</button>
  <div v-if="open" ref="host"></div>
</template>`,
        },
        bullets: [
          'Keep build-only libraries (`shiki`, `marked`) in `src/data/` or `.paths.ts`, and browser utilities in `src/utils/`—mixing them triggers `BARE_SIDE_EFFECT_VENDOR`.',
          'To trace unexpected client JS sizes, see [Deployment & Auditing Unexpected JS](./recipe-deploy.html).',
        ],
      },
    ],
  },
]
