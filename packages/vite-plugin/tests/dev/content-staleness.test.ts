import fs from 'node:fs'
import path from 'node:path'
import { build, createServer, type Plugin, type ViteDevServer } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { markdown } from '../../../markdown/dist/index.js'
import vueStatic from '../../src/index.js'
import { createTempTracker, repoRoot } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()

afterEach(cleanup)

async function startServer(root: string, plugin: Plugin) {
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    plugins: [plugin],
    server: { port: 0, host: '127.0.0.1', hmr: false },
  })
  await server.listen()
  const addr = server.httpServer?.address()
  const origin = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`
  return { server, read: async (url: string) => (await fetch(`${origin}${url}`)).text() }
}

async function editFile(plugin: Plugin, server: ViteDevServer, file: string, content: string) {
  fs.writeFileSync(file, content)
  const hook = plugin.handleHotUpdate
  const fn = typeof hook === 'function' ? hook : hook?.handler
  await fn!.call({} as never, {
    file,
    timestamp: Date.now(),
    modules: [],
    read: () => fs.readFileSync(file, 'utf-8'),
    server,
  })
}

/** Copy the built package: a symlinked one resolves outside `node_modules` and is not externalized. */
function installMarkdownPackage(root: string): void {
  const source = path.join(repoRoot, 'packages/markdown')
  const target = path.join(root, 'node_modules/@vue-static-template/markdown')
  fs.mkdirSync(target, { recursive: true })
  fs.cpSync(path.join(source, 'dist'), path.join(target, 'dist'), { recursive: true })
  fs.copyFileSync(path.join(source, 'package.json'), path.join(target, 'package.json'))
  fs.symlinkSync(
    path.join(source, 'node_modules'),
    path.join(target, 'node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir',
  )
}

describe('content edits in dev', () => {
  it.each(['@vue-static-template/markdown', '@vue-static-template/markdown/content'])(
    'refreshes getPages() listings imported from an installed %s',
    async (specifier) => {
      const root = createTempProject({
        'package.json': JSON.stringify({ name: 'content-staleness', type: 'module' }),
        'index.html': '<!doctype html><html><head></head><body></body></html>',
        'src/data/posts.ts': `import { getPages } from '${specifier}'\nexport const posts = await getPages<{ title: string }>('blog/**/*.md')\n`,
        'src/pages/index.vue': `<script setup lang="ts">\nimport { posts } from '../data/posts'\n</script>\n<template><ul><li v-for="p in posts" :key="p.path">{{ p.frontmatter.title }}</li></ul></template>\n`,
        'src/pages/blog/a.md': '---\ntitle: First title\n---\n\nBody\n',
      })
      installMarkdownPackage(root)
      const plugin = vueStatic({ extensions: [markdown()], format: false })
      const { server, read } = await startServer(root, plugin)
      try {
        expect(await read('/')).toContain('First title')
        expect(await read('/blog/a')).toContain('Body')
        const file = path.join(root, 'src/pages/blog/a.md')
        await editFile(plugin, server, file, '---\ntitle: Second title\n---\n\nBody\n')
        expect(await read('/')).toContain('Second title')
      } finally {
        await server.close()
      }
    },
    30_000,
  )

  it('regenerates `files` output after a content edit that only evicts affected pages', async () => {
    const root = createTempProject({
      'index.html': '<!doctype html><html><head></head><body></body></html>',
      'src/pages/a.md': 'Version one\n',
    })
    const file = path.join(root, 'src/pages/a.md')
    const plugin = vueStatic({
      extensions: [markdown()],
      files: () => ({ 'llms.txt': fs.readFileSync(file, 'utf-8') }),
    })
    const { server, read } = await startServer(root, plugin)
    try {
      expect(await read('/a')).toContain('Version one')
      expect(await read('/llms.txt')).toContain('Version one')
      await editFile(plugin, server, file, 'Version two\n')
      expect(await read('/llms.txt')).toContain('Version two')
    } finally {
      await server.close()
    }
  }, 30_000)

  it('drops meta and restores the layout when frontmatter is removed', async () => {
    const root = createTempProject({
      'index.html': '<!doctype html><html><head></head><body></body></html>',
      'src/pages/layout.vue': '<template><main class="shell"><slot /></main></template>\n',
      'src/pages/a.md': '---\ntitle: Old title\nlayout: false\n---\n\nBody\n',
      'src/pages/b.md': 'Body\n',
    })
    const plugin = vueStatic({ extensions: [markdown()], format: false })
    const { server, read } = await startServer(root, plugin)
    const [a, b] = ['a', 'b'].map((name) => path.join(root, `src/pages/${name}.md`))
    try {
      const before = await read('/a')
      expect(before).toContain('Old title')
      expect(before).not.toContain('class="shell"')
      expect(await read('/b')).toContain('class="shell"')

      await editFile(plugin, server, a!, 'Body\n')
      const after = await read('/a')
      expect(after).toContain('Body')
      expect(after).not.toContain('Old title')
      expect(after).toContain('class="shell"')

      await editFile(plugin, server, b!, '---\nlayout: false\n---\n\nBody\n')
      expect(await read('/b')).not.toContain('class="shell"')
    } finally {
      await server.close()
    }
  }, 30_000)

  it.each(['page-first', 'endpoint-first'] as const)(
    'refreshes both / and /search-index.json sharing src/data/posts.ts on edit/add/delete (%s) matching build',
    async (order) => {
      const root = createTempProject({
        'package.json': JSON.stringify({ name: 'blog-parity', type: 'module' }),
        'index.html': '<!doctype html><html><head></head><body></body></html>',
        'src/data/posts.ts': `import { getPages } from '@vue-static-template/markdown/content'
const posts = await getPages<{ title?: string; date?: string }>('./blog/**/*.md')
export default posts.sort((a, b) => (b.frontmatter.date ?? '').localeCompare(a.frontmatter.date ?? ''))
`,
        'src/pages/index.vue': `<script setup lang="ts">
import posts from '../data/posts'
</script>
<template><ul><li v-for="p in posts" :key="p.path">{{ p.frontmatter.title }}</li></ul></template>
`,
        'src/pages/search-index.json.ts': `import posts from '../data/posts'
export default function () {
  return JSON.stringify(posts.map((p) => ({ title: p.frontmatter.title ?? p.slug, path: p.path })))
}
`,
        'src/pages/blog/a.md': '---\ntitle: Alpha\ndate: 2026-12-20\n---\n\nAlpha body\n',
        'src/pages/blog/b.md': '---\ntitle: Beta\ndate: 2026-12-18\n---\n\nBeta body\n',
      })
      installMarkdownPackage(root)

      const plugin = vueStatic({ extensions: [markdown()], format: false })
      const { server, read } = await startServer(root, plugin)
      const readPair = async () => {
        if (order === 'page-first') {
          const html = await read('/')
          const json = JSON.parse(await read('/search-index.json')) as Array<{
            title: string
            path: string
          }>
          return { html, json }
        }
        const json = JSON.parse(await read('/search-index.json')) as Array<{
          title: string
          path: string
        }>
        const html = await read('/')
        return { html, json }
      }

      try {
        // Initial load
        const init = await readPair()
        expect(init.html).toContain('Alpha')
        expect(init.html).toContain('Beta')
        expect(init.json.map((p) => p.title)).toEqual(['Alpha', 'Beta'])

        // Edit existing .md
        const fileA = path.join(root, 'src/pages/blog/a.md')
        await editFile(
          plugin,
          server,
          fileA,
          '---\ntitle: Alpha Edited\ndate: 2026-12-20\n---\n\nUpdated body\n',
        )
        const afterEdit = await readPair()
        expect(afterEdit.html).toContain('Alpha Edited')
        expect(afterEdit.json.map((p) => p.title)).toEqual(['Alpha Edited', 'Beta'])

        // Add new .md
        const fileC = path.join(root, 'src/pages/blog/c.md')
        fs.writeFileSync(fileC, '---\ntitle: Gamma\ndate: 2026-12-22\n---\n\nGamma body\n')
        server.watcher.emit('add', fileC)
        const afterAdd = await readPair()
        expect(afterAdd.html).toContain('Gamma')
        expect(afterAdd.json.map((p) => p.title)).toEqual(['Gamma', 'Alpha Edited', 'Beta'])

        // Delete .md
        const fileB = path.join(root, 'src/pages/blog/b.md')
        fs.unlinkSync(fileB)
        server.watcher.emit('unlink', fileB)
        const afterDelete = await readPair()
        expect(afterDelete.html).not.toContain('Beta')
        expect(afterDelete.json.map((p) => p.title)).toEqual(['Gamma', 'Alpha Edited'])

        // Verify parity with `vite build`
        await build({
          root,
          configFile: false,
          logLevel: 'silent',
          plugins: [vueStatic({ extensions: [markdown()], format: false })],
        })
        const builtHtml = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf-8')
        const builtJson = JSON.parse(
          fs.readFileSync(path.join(root, 'dist/search-index.json'), 'utf-8'),
        ) as Array<{ title: string; path: string }>
        expect(builtHtml).toContain('Gamma')
        expect(builtHtml).toContain('Alpha Edited')
        expect(builtHtml).not.toContain('Beta')
        expect(builtJson).toEqual(afterDelete.json)
      } finally {
        await server.close()
      }
    },
    30_000,
  )

  it('refreshes both / and /search-index.json with markdown components and containers configured', async () => {
    const root = createTempProject({
      'package.json': JSON.stringify({ name: 'blog-comp-parity', type: 'module' }),
      'index.html': '<!doctype html><html><head></head><body></body></html>',
      'src/components/Callout.vue': `<script setup lang="ts">
defineProps<{ title?: string }>()
</script>
<template><aside class="callout"><strong v-if="title">{{ title }}</strong><slot /></aside></template>
`,
      'src/data/posts.ts': `import { getPages } from '@vue-static-template/markdown/content'
export default await getPages<{ title?: string }>('./blog/**/*.md')
`,
      'src/pages/index.vue': `<script setup lang="ts">
import posts from '../data/posts'
</script>
<template><ul><li v-for="p in posts" :key="p.path">{{ p.frontmatter.title }}: {{ p.excerpt }}</li></ul></template>
`,
      'src/pages/search-index.json.ts': `import posts from '../data/posts'
export default function () {
  return JSON.stringify(posts.map((p) => ({ title: p.frontmatter.title ?? p.slug, excerpt: p.excerpt })))
}
`,
      'src/pages/blog/note.md': `---
title: Note One
---

:::tip Info
First tip excerpt.
:::
`,
    })
    installMarkdownPackage(root)

    const makeMdExt = () =>
      markdown({
        containers: {
          tip: path.join(root, 'src/components/Callout.vue'),
        },
      })

    const plugin = vueStatic({ extensions: [makeMdExt()], format: false })
    const { server, read } = await startServer(root, plugin)
    try {
      expect(await read('/blog/note')).toContain('class="callout"')
      expect(await read('/')).toContain('First tip excerpt.')
      const initJson = JSON.parse(await read('/search-index.json')) as Array<{
        title: string
        excerpt: string
      }>
      expect(initJson[0]?.excerpt).toContain('First tip excerpt.')

      // Edit .md container body
      const noteFile = path.join(root, 'src/pages/blog/note.md')
      await editFile(
        plugin,
        server,
        noteFile,
        `---\ntitle: Note Updated\n---\n\n:::tip Info\nSecond tip excerpt.\n:::\n`,
      )
      expect(await read('/blog/note')).toContain('Second tip excerpt.')
      expect(await read('/')).toContain('Note Updated')
      expect(await read('/')).toContain('Second tip excerpt.')
      const afterEditJson = JSON.parse(await read('/search-index.json')) as Array<{
        title: string
        excerpt: string
      }>
      expect(afterEditJson[0]).toMatchObject({
        title: 'Note Updated',
        excerpt: 'Second tip excerpt.',
      })

      // Add a second .md file and delete the first
      const extraFile = path.join(root, 'src/pages/blog/extra.md')
      fs.writeFileSync(extraFile, `---\ntitle: Extra\n---\n\n:::tip Hi\nExtra body.\n:::\n`)
      server.watcher.emit('add', extraFile)
      expect(await read('/')).toContain('Extra')
      expect(
        (JSON.parse(await read('/search-index.json')) as Array<{ title: string }>).map(
          (p) => p.title,
        ),
      ).toEqual(['Extra', 'Note Updated'])

      fs.unlinkSync(noteFile)
      server.watcher.emit('unlink', noteFile)
      expect(await read('/')).not.toContain('Note Updated')
      const finalDevJson = JSON.parse(await read('/search-index.json')) as Array<{
        title: string
        excerpt: string
      }>
      expect(finalDevJson).toEqual([{ title: 'Extra', excerpt: 'Extra body.' }])

      await build({
        root,
        configFile: false,
        logLevel: 'silent',
        plugins: [vueStatic({ extensions: [makeMdExt()], format: false })],
      })
      const builtJson = JSON.parse(
        fs.readFileSync(path.join(root, 'dist/search-index.json'), 'utf-8'),
      ) as Array<{ title: string; excerpt: string }>
      expect(builtJson).toEqual(finalDevJson)
    } finally {
      await server.close()
    }
  }, 30_000)
})
