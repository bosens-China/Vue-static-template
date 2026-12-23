import { buildSharedFiles, type SharedTemplateContext } from './shared.js'

export function createBlogTemplate(ctx: SharedTemplateContext): Record<string, string> {
  return {
    ...buildSharedFiles(ctx),
    'vite.config.ts': `import { defineConfig } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { markdown } from '@vue-static-template/markdown'

export default defineConfig({
  plugins: [
    vueStatic({
      site: 'https://example.com',
      metaDefaults: {
        lang: 'en',
        titleTemplate: '%s · ${ctx.packageName}',
      },
      extensions: [markdown()],
    }),
  ],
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
  --tag-bg: #ccfbf1;
  --tag-text: #115e59;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0f172a;
    --surface: #1e293b;
    --text: #f8fafc;
    --muted: #94a3b8;
    --border: #334155;
    --accent: #2dd4bf;
    --tag-bg: #134e4a;
    --tag-text: #99f6e4;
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
  line-height: 1.7;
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
  width: min(100% - 2rem, 50rem);
  margin-inline: auto;
}

.site-header {
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  padding: 1rem 0;
}

.header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.brand {
  font-weight: 700;
  color: var(--text);
}

.nav {
  display: flex;
  gap: 1rem;
  font-size: 0.9rem;
}

.site-main {
  flex: 1;
  padding: 2.5rem 0 3.5rem;
}

.prose h1,
.prose h2,
.prose h3 {
  line-height: 1.25;
}

.prose pre {
  overflow-x: auto;
  padding: 1rem;
  border-radius: 0.5rem;
  border: 1px solid var(--border);
  background: var(--surface);
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.tag {
  display: inline-block;
  padding: 0.15rem 0.55rem;
  border-radius: 999px;
  background: var(--tag-bg);
  color: var(--tag-text);
  font-size: 0.75rem;
  font-weight: 600;
}

.site-footer {
  border-top: 1px solid var(--border);
  color: var(--muted);
  font-size: 0.875rem;
  padding: 1.25rem 0;
}
`,
    'src/data/posts.ts': `import { getPages } from '@vue-static-template/markdown/content'

export interface BlogFrontmatter extends Record<string, unknown> {
  title?: string
  description?: string
  date?: string
  tags?: string[]
}

const posts = await getPages<BlogFrontmatter>('./blog/**/*.md')

export default posts.sort((a, b) =>
  (b.frontmatter.date ?? '').localeCompare(a.frontmatter.date ?? ''),
)
`,
    'src/pages/search-index.json.ts': `import { getPages } from '@vue-static-template/markdown/content'
import type { BlogFrontmatter } from '../data/posts'

export default async function () {
  const posts = await getPages<BlogFrontmatter>('./blog/**/*.md')
  const index = posts
    .sort((a, b) => (b.frontmatter.date ?? '').localeCompare(a.frontmatter.date ?? ''))
    .map((post) => ({
      title: post.frontmatter.title ?? post.slug,
      description: post.frontmatter.description ?? '',
      date: post.frontmatter.date ?? '',
      tags: post.frontmatter.tags ?? [],
      path: post.path,
      excerpt: post.excerpt,
      headings: post.headings.map((h) => h.text),
    }))

  return JSON.stringify(index, null, 2)
}
`,
    'src/pages/layout.vue': `<script setup lang="ts">
import '../styles/main.css'
import { href, usePage } from 'vite-plugin-vue-static'

interface LayoutFrontmatter extends Record<string, unknown> {
  title?: string
  date?: string
  tags?: string[]
}

const page = usePage<LayoutFrontmatter>()
const isArticle = page.route.startsWith('/blog/')
const postDate = typeof page.frontmatter.date === 'string' ? page.frontmatter.date : ''
const postTags = Array.isArray(page.frontmatter.tags) ? page.frontmatter.tags : []
</script>

<template>
  <div class="shell">
    <header class="site-header">
      <div class="container header-row">
        <a class="brand" :href="href('/')">${ctx.packageName}</a>
        <nav class="nav" aria-label="Primary">
          <a :href="href('/')">Posts</a>
          <a :href="\`\${page.rootPrefix}search-index.json\`">Search JSON</a>
        </nav>
      </div>
    </header>
    <main class="site-main">
      <div class="container">
        <article v-if="isArticle" class="prose">
          <p v-if="postDate" class="meta">{{ postDate }}</p>
          <div v-if="postTags.length > 0" class="tags">
            <span v-for="tag in postTags" :key="tag" class="tag">{{ tag }}</span>
          </div>
          <slot />
        </article>
        <slot v-else />
      </div>
    </main>
    <footer class="site-footer">
      <div class="container">
        <span>Published with Vue Static Template &amp; Markdown.</span>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.meta {
  margin: 0 0 0.5rem;
  color: var(--muted);
  font-size: 0.875rem;
}
</style>
`,
    'src/pages/index.vue': `<script setup lang="ts">
import { definePageMeta, href } from 'vite-plugin-vue-static'
import posts from '../data/posts'

definePageMeta({
  title: 'Posts',
  description: 'Articles built as pure static HTML with Vue Static Template.',
})
</script>

<template>
  <section class="intro">
    <h1>${ctx.packageName}</h1>
    <p>Zero-VDOM static blog powered by Markdown and Vite 8.</p>
  </section>

  <ul class="post-list">
    <li v-for="post in posts" :key="post.path" class="post-card">
      <a class="post-title" :href="href(post.route)">{{ post.frontmatter.title || post.slug }}</a>
      <p v-if="post.frontmatter.date" class="post-date">{{ post.frontmatter.date }}</p>
      <p class="post-desc">{{ post.frontmatter.description || post.excerpt }}</p>
      <div v-if="post.frontmatter.tags?.length" class="tags">
        <span v-for="tag in post.frontmatter.tags" :key="tag" class="tag">{{ tag }}</span>
      </div>
    </li>
  </ul>
</template>

<style scoped>
.intro {
  margin-bottom: 2rem;
}

.intro h1 {
  margin: 0 0 0.25rem;
  font-size: clamp(1.85rem, 4vw, 2.5rem);
}

.intro p {
  margin: 0;
  color: var(--muted);
}

.post-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 1rem;
}

.post-card {
  border: 1px solid var(--border);
  border-radius: 0.75rem;
  background: var(--surface);
  padding: 1.25rem;
  display: grid;
  gap: 0.45rem;
}

.post-title {
  font-size: 1.2rem;
  font-weight: 700;
}

.post-date {
  margin: 0;
  color: var(--muted);
  font-size: 0.85rem;
}

.post-desc {
  margin: 0;
  color: var(--muted);
}
</style>
`,
    'src/pages/blog/welcome.md': `---
title: Welcome to ${ctx.packageName}
description: Start writing Markdown posts with zero client-side runtime overhead.
date: 2026-12-20
tags:
  - guide
  - markdown
---

# Welcome to ${ctx.packageName}

Every \`.md\` file under \`src/pages/blog/\` compiles directly into static HTML wrapped by \`src/pages/layout.vue\`.

## What ships in this template

- Frontmatter metadata (\`title\`, \`description\`, \`date\`, \`tags\`) automatically feeds your listing page.
- \`src/pages/search-index.json.ts\` emits a lightweight JSON search index at build time.
- \`AGENTS.md\`, \`.oxlintrc.json\`, and \`vue-static check\` enforce Vue Static Template rules automatically.

## Next steps

Edit this post or add a new Markdown file next to it, then run \`build\` or \`check\`.
`,
    'src/pages/blog/zero-vdom-architecture.md': `---
title: Why Zero-VDOM Static HTML
description: Ship readable HTML and minimal DOM updates instead of hydrating an entire app.
date: 2026-12-18
tags:
  - architecture
  - performance
---

# Why Zero-VDOM Static HTML

Traditional SSG frameworks render HTML at build time and then download a full virtual DOM runtime just to make small interactive widgets work.

## Compile-time simplicity

With Vue Static Template:

1. Pure content pages emit **0 B** of JavaScript.
2. Local scalar state compiles away into direct DOM updates.
3. Complex interactive islands opt into a tiny shared reactivity kernel on demand.

Code examples containing \`{{ count }}\` or \`@click="increment"\` inside Markdown stay literal text and are never re-parsed as Vue templates.
`,
  }
}
