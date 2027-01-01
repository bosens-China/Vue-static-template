import type { DocEntry } from '../../../data/doc-types.js'
import { enDocMeta } from '../../docs-en-meta.js'

export const staticSearchDocs: DocEntry[] = [
  {
    slug: 'static-search',
    ...enDocMeta['static-search']!,
    sections: [
      {
        id: 'choose-search-strategy',
        heading: 'Goal & Strategy Selection',
        paragraphs: [
          'Static site search should never inline full-text payloads into HTML or couple your compiler to a search engine. Pick the approach that matches your page count and load the index only when the user opens search:',
        ],
        table: {
          headers: ['Criteria', 'Option 1: Static JSON Index', 'Option 2: Pagefind Sharded Index'],
          rows: [
            [
              'Scale',
              '`< 100` pages (blogs, portfolios)',
              '`100+` pages (docs portals, knowledge bases)',
            ],
            [
              'Setup',
              'Zero external deps; one `.ts` endpoint',
              'Run `npx pagefind --site dist` post-build',
            ],
            [
              'Tokenization',
              'Substring and keyword matching',
              'Native CJK/Latin segmentation, ranking, and excerpts',
            ],
            [
              'Loading',
              'Single `fetch()` when search opens',
              'Dynamic chunked loading per query term',
            ],
          ],
        },
      },
      {
        id: 'lightweight-json-index',
        heading: 'Option 1: Static JSON Index (< 100 Pages)',
        paragraphs: [
          'Reuse `src/data/posts.ts` to emit a lean `search-index.json` so filtering matches your list pages, then fetch `${page.rootPrefix}search-index.json` only on first open.',
        ],
        codes: [
          {
            lang: 'ts',
            title: 'src/pages/search-index.json.ts',
            content: `import { posts } from '@/data/posts'

export default function buildSearchIndex() {
  const items = posts.map((entry) => ({
    title: entry.frontmatter.title ?? entry.route,
    description: entry.frontmatter.description ?? '',
    keywords: (entry.frontmatter.tags ?? []).join(' '),
    // Default cleanUrls: false; if cleanUrls: true, keep entry.route directly
    url: entry.route.endsWith('/') ? \`\${entry.route}index.html\` : \`\${entry.route}.html\`,
  }))

  return JSON.stringify(items)
}`,
          },
          {
            lang: 'vue',
            title: 'src/components/QuickSearch.vue',
            content: `<script setup lang="ts">
import { computed, ref, usePage } from 'vite-plugin-vue-static'

interface SearchItem {
  title: string
  description: string
  keywords: string
  url: string
}

const page = usePage()
const rootPrefix = page.rootPrefix
const indexUrl = \`\${rootPrefix}search-index.json\`
const open = ref(false)
const query = ref('')
const loaded = ref(false)
const items = ref<SearchItem[]>([])

const results = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return items.value.slice(0, 8)
  return items.value.filter((item) =>
    \`\${item.title} \${item.description} \${item.keywords}\`.toLowerCase().includes(q),
  )
})

async function openSearch() {
  open.value = true
  if (loaded.value) return
  const res = await fetch(indexUrl)
  if (res.ok) {
    items.value = (await res.json()) as SearchItem[]
    loaded.value = true
  }
}

function closeSearch() {
  open.value = false
}

function selectResult(item: SearchItem) {
  window.location.href = \`\${rootPrefix}\${item.url.replace(/^\\//, '')}\`
}
</script>

<template>
  <button type="button" @click="openSearch">Search</button>
  <div v-if="open" role="dialog" aria-label="Site search">
    <input v-model="query" type="search" placeholder="Type keywords" />
    <button type="button" @click="closeSearch">Close</button>
    <ul>
      <li v-for="item in results" :key="item.url">
        <button type="button" @click="selectResult(item)">{{ item.title }}</button>
      </li>
    </ul>
  </div>
</template>`,
          },
        ],
      },
      {
        id: 'pagefind-sharded-search',
        heading: 'Option 2: Pagefind Sharded Search (100+ Pages)',
        paragraphs: [
          'Install `pagefind` and run `pagefind --site dist` after `vite build`. Mark `<main>` with `data-pagefind-body` (and headers/footers with `data-pagefind-ignore`), then dynamically import `pagefind.js` on demand.',
        ],
        codes: [
          {
            lang: 'json',
            title: 'package.json',
            content: `{
  "scripts": {
    "build": "vite build && pagefind --site dist"
  }
}`,
          },
          {
            lang: 'vue',
            title: 'src/components/PagefindSearch.vue',
            content: `<script setup lang="ts">
import { ref, usePage } from 'vite-plugin-vue-static'

interface PagefindResultItem {
  url: string
  meta: { title?: string }
  excerpt: string
}

interface PagefindApi {
  init?: () => Promise<void>
  search: (query: string) => Promise<{
    results: Array<{ data: () => Promise<PagefindResultItem> }>
  }>
}

const page = usePage()
const pagefindUrl = \`\${page.rootPrefix}pagefind/pagefind.js\`
const query = ref('')
const results = ref<PagefindResultItem[]>([])
let client: PagefindApi | null = null

async function runSearch() {
  const keyword = query.value.trim()
  if (!keyword) {
    results.value = []
    return
  }
  if (!client) {
    client = (await import(/* @vite-ignore */ pagefindUrl)) as PagefindApi
    await client.init?.()
  }
  const response = await client.search(keyword)
  results.value = await Promise.all(response.results.slice(0, 8).map((r) => r.data()))
}
</script>

<template>
  <input v-model="query" type="search" placeholder="Search all docs" @input="runSearch" />
  <ul>
    <li v-for="item in results" :key="item.url">
      <a :href="item.url">{{ item.meta.title ?? item.url }}</a>
      <p v-html="item.excerpt"></p>
    </li>
  </ul>
</template>`,
          },
        ],
      },
      {
        id: 'search-best-practices',
        heading: 'Common Pitfalls',
        paragraphs: [],
        bullets: [
          '**Never hardcode root `/` URLs**: Always prepend `usePage().rootPrefix` so subpath `base` deployments work.',
          '**Keep `/* @vite-ignore */`**: Dynamic `import(/* @vite-ignore */ pagefindUrl)` stops Vite from bundling a file generated post-build.',
          '**Verify Pagefind against `dist/`**: `dist/pagefind/` does not exist during `vite dev`; test locally with `pnpm build && pnpm preview`.',
        ],
      },
    ],
  },
]
