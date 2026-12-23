import fs from 'node:fs'
import path from 'node:path'
import { createServer, type Plugin, type ViteDevServer } from 'vite'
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
  fs.symlinkSync(path.join(source, 'node_modules'), path.join(target, 'node_modules'), 'dir')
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
})
