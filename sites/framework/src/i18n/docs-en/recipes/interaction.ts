import type { DocEntry } from '../../../data/doc-types.js'
import { enDocMeta } from '../../docs-en-meta.js'

export const interactionRecipeDocs: DocEntry[] = [
  {
    slug: 'recipe-interaction',
    ...enDocMeta['recipe-interaction']!,
    sections: [
      {
        id: 'recipe-theme',
        heading: 'Theme Toggle & Anti-Flash Head Script',
        paragraphs: [
          'If you only need OS theme matching, pure CSS `prefers-color-scheme` keeps **0 B JS**.',
          'For manual toggling with persistence, read `localStorage` in a tiny inline `<script>` inside `index.html` `<head>` so dark-mode visitors never see a white flash.',
          'Handle runtime toggles with `useLocalStorage` or `defineStore()` below (see [Hooks Docs](../../hooks/overview.html)).',
        ],
        code: {
          lang: 'html',
          title: 'index.html',
          content: `<script>
  try {
    const saved = localStorage.getItem('theme')
    const dark = saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
    document.documentElement.classList.toggle('dark', dark)
  } catch {}
</script>`,
        },
        bullets: [
          'Custom theme composables must be named `useXxx` and import reactivity primitives from `@vue-static-template/core/reactivity` (or your framework package).',
          'Prefer `defineStore()` with `persist` and `htmlAttrs` below if you want the plugin to inject the anti-flash script automatically.',
        ],
      },
      {
        id: 'recipe-shared-store',
        heading: 'Cross-Page Shared State (defineStore)',
        paragraphs: [
          'When multiple components or pages share theme or font-size state, use [defineStore()](../../hooks/store.html) from `@vue-static-template/use`.',
          'With `persist` and `htmlAttrs` configured, `vite-plugin-vue-static` injects the anti-flash `<head>` script only into pages that actually use that store, keeping unused pages at 0 B.',
        ],
        code: {
          lang: 'ts',
          title: 'src/stores/theme.ts',
          content: `import { computed, ref } from 'vite-plugin-vue-static'
import { defineStore } from '@vue-static-template/use'

export const useThemeStore = defineStore(
  'theme',
  () => {
    const mode = ref<'light' | 'dark'>('light')
    const isDark = computed(() => mode.value === 'dark')
    const toggle = () => {
      mode.value = mode.value === 'dark' ? 'light' : 'dark'
    }
    return { mode, isDark, toggle }
  },
  { persist: 'local', htmlAttrs: { mode: 'data-theme' } },
)`,
        },
        bullets: [
          'Use `useLocalStorage` for a single standalone value, or plain `ref()` for component-local state.',
          'See [Shared Store Docs](../../hooks/store.html) for `pick`/`omit`, `$reset()`, `$dispose()`, and custom serializers.',
        ],
      },
      {
        id: 'recipe-click-outside',
        heading: 'Close Menus on Outside Click',
        paragraphs: [
          'Use [useClickOutside](../../hooks/use-click-outside.html) from `@vue-static-template/use` for dropdowns and popovers. Pass the toggle button in `ignore` so clicking it to close does not immediately reopen.',
        ],
        code: {
          lang: 'vue',
          title: 'src/components/DropdownMenu.vue',
          content: `<script setup lang="ts">
import { href, ref, useTemplateRef } from 'vite-plugin-vue-static'
import { useClickOutside } from '@vue-static-template/use'

const open = ref(false)
const trigger = useTemplateRef<HTMLButtonElement>('trigger')
const menu = useTemplateRef<HTMLDivElement>('menu')
const docsHref = href('/docs/[slug]', { slug: 'introduction' })

function toggleMenu() {
  open.value = !open.value
}

useClickOutside(
  menu,
  () => {
    open.value = false
  },
  { ignore: [trigger] },
)
</script>

<template>
  <button ref="trigger" type="button" :aria-expanded="open" @click="toggleMenu">Menu</button>
  <div v-if="open" ref="menu" role="menu"><a :href="docsHref">Read Docs</a></div>
</template>`,
        },
      },
      {
        id: 'recipe-form-submit',
        heading: 'Form Submission: Native Action vs. Async Feedback',
        paragraphs: [
          'Static forms typically submit to Formspree or a serverless endpoint. Use native `<form action method>` for **0 B JS** when no inline state is needed, or `@submit.prevent` + `fetch` for sending/done/error feedback.',
        ],
        code: {
          lang: 'vue',
          title: 'src/components/ContactForm.vue',
          content: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

const status = ref<'idle' | 'sending' | 'done' | 'error'>('idle')

async function submit(event: SubmitEvent) {
  const form = event.currentTarget as HTMLFormElement
  status.value = 'sending'
  try {
    const res = await fetch('https://formspree.io/f/your-id', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: new FormData(form),
    })
    status.value = res.ok ? 'done' : 'error'
    if (res.ok) form.reset()
  } catch {
    status.value = 'error'
  }
}
</script>

<template>
  <form @submit.prevent="submit($event)">
    <input type="email" name="email" required />
    <textarea name="message" required></textarea>
    <button type="submit" :disabled="status === 'sending'">Send</button>
    <p v-if="status === 'done'">Sent.</p>
    <p v-if="status === 'error'">Submission failed. Please try again later.</p>
  </form>
</template>`,
        },
        tip: {
          title: 'Never Ship Secrets in Client Code',
          body: 'Any token inside browser JS is public; authenticated writes must go through a third-party form backend or your own serverless endpoint.',
          variant: 'destructive',
        },
      },
      {
        id: 'recipe-rich-island',
        heading: 'Lazy-Mount Heavy Interactive Islands',
        paragraphs: [
          'High-frequency streaming widgets (such as AI chat panels or collaborative canvases) do not require converting the whole site into an SPA.',
          'Render a placeholder container in `.vue`, then dynamically `import()` a standalone Web Component or lightweight renderer once visible via `useIntersectionObserver` (see [DOM Hooks](../../hooks/dom.html)), leaving the rest of the page at 0 B JS.',
        ],
      },
    ],
  },
]
