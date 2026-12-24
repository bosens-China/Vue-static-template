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
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0f172a;
    --surface: #1e293b;
    --text: #f8fafc;
    --muted: #94a3b8;
    --border: #334155;
    --accent: #2dd4bf;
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

definePageMeta({
  title: '${ctx.packageName}',
  description: 'Static site compiled to pure HTML and CSS with 0 B client JavaScript.',
})
</script>

<template>
  <section class="hero">
    <h1>Welcome to ${ctx.packageName}</h1>
    <p>
      This page compiles to pure static HTML and CSS with <strong>0 B</strong> of client-side
      JavaScript. Edit <code>src/pages/index.vue</code> to build your site, and add local
      reactivity (<code>ref</code> / <code>computed</code>) only where interactivity is needed.
    </p>
    <p class="links">
      <a :href="href('/')">Home</a>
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
  }
}
