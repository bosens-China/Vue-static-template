import { buildSharedFiles, type SharedTemplateContext } from './shared.js'

export function createMinimalTemplate(ctx: SharedTemplateContext): Record<string, string> {
  return {
    ...buildSharedFiles(ctx),
    'vite.config.ts': `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'

export default defineConfig({
  plugins: [vueStatic()],
})
`,
    'src/styles/main.css': `:root {
  color-scheme: light dark;
  --bg: #f8fafc;
  --surface: #ffffff;
  --text: #0f172a;
  --muted: #475569;
  --border: #e2e8f0;
  --accent: #0f766e;
  --accent-hover: #115e59;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0f172a;
    --surface: #1e293b;
    --text: #f8fafc;
    --muted: #94a3b8;
    --border: #334155;
    --accent: #2dd4bf;
    --accent-hover: #5eead4;
  }
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  line-height: 1.6;
  background: var(--bg);
  color: var(--text);
}

a {
  color: var(--accent);
  text-decoration: none;
}

a:hover {
  text-decoration: underline;
}

.shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.container {
  width: min(100% - 2rem, 48rem);
  margin-inline: auto;
}

.site-header {
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  padding: 1rem 0;
}

.brand {
  font-weight: 700;
  color: var(--text);
}

.site-main {
  flex: 1;
  padding: 3rem 0;
}

.site-footer {
  border-top: 1px solid var(--border);
  color: var(--muted);
  font-size: 0.875rem;
  padding: 1.25rem 0;
}
`,
    'src/pages/layout.vue': `<script setup lang="ts">
import '../styles/main.css'
import { href, usePage } from 'vite-plugin-vue-static'

const page = usePage()
</script>

<template>
  <div class="shell">
    <header class="site-header">
      <div class="container">
        <a class="brand" :href="href('/')">${ctx.packageName}</a>
      </div>
    </header>
    <main class="site-main">
      <div class="container">
        <slot />
      </div>
    </main>
    <footer class="site-footer">
      <div class="container">
        <span>Built with Vue Static Template ({{ page.route }})</span>
      </div>
    </footer>
  </div>
</template>
`,
    'src/pages/index.vue': `<script setup lang="ts">
import { definePageMeta, href } from 'vite-plugin-vue-static'
import Counter from '../components/Counter.vue'

definePageMeta({
  title: '${ctx.packageName}',
  description: 'Static multi-page site compiled with zero-VDOM Vue Static Template.',
})
</script>

<template>
  <section class="hero">
    <h1>Welcome to ${ctx.packageName}</h1>
    <p>
      Edit <code>src/pages/index.vue</code> to customize this page. Pure static markup stays
      zero-JS while the counter below compiles to lightweight direct DOM updates.
    </p>
    <Counter />
    <p class="links">
      <a :href="href('/')">Reload home</a>
    </p>
  </section>
</template>

<style scoped>
.hero {
  display: grid;
  gap: 1rem;
  justify-items: start;
}

.hero h1 {
  margin: 0;
  font-size: clamp(1.75rem, 4vw, 2.5rem);
  line-height: 1.2;
}

.hero p {
  margin: 0;
  color: var(--muted);
  max-width: 60ch;
}

.links {
  font-size: 0.9rem;
}
</style>
`,
    'src/components/Counter.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'

const count = ref(0)

function increment() {
  count.value++
}
</script>

<template>
  <button class="counter" type="button" @click="increment">
    Count is {{ count }}
  </button>
</template>

<style scoped>
.counter {
  appearance: none;
  border: 1px solid var(--accent);
  border-radius: 0.5rem;
  background: var(--accent);
  color: #ffffff;
  font: inherit;
  font-weight: 600;
  padding: 0.55rem 1.1rem;
  cursor: pointer;
}

.counter:hover {
  background: var(--accent-hover);
  border-color: var(--accent-hover);
}
</style>
`,
  }
}
