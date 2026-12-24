import fs from 'node:fs'
import path from 'node:path'
import { build, createServer, type Logger } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { VueStaticCompileError, vueStatic, type VueStaticPluginOptions } from '../../src/index.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()

function createCaptureLogger(): { logger: Logger; warnings: string[]; infos: string[] } {
  const warnings: string[] = []
  const infos: string[] = []
  const noop = () => {}
  const logger: Logger = {
    hasWarned: false,
    info(msg) {
      infos.push(msg)
    },
    warn(msg) {
      this.hasWarned = true
      warnings.push(msg)
    },
    warnOnce(msg) {
      this.hasWarned = true
      warnings.push(msg)
    },
    error: noop,
    clearScreen: noop,
    hasErrorLogged: () => false,
  }
  return { logger, warnings, infos }
}

afterEach(cleanup)

describe('vite-plugin-vue-static [MISSING_REQUIRED_PROP] on batch .paths.ts entries', () => {
  function createBatchFixture() {
    return createTempProject({
      'index.html': `<!doctype html><html><head><title>Props Check</title></head><body><div id="app"></div></body></html>`,
      'src/types/article.ts': `export interface ArticleProps {
  title: string
  views: number
  featured: boolean
  summary: string
  tag?: string
  author?: string
}
`,
      'src/pages/posts/[slug].paths.ts': `export default [
  {
    params: { slug: 'valid-falsy' },
    props: { title: '', views: 0, featured: false, summary: '' },
  },
  {
    params: { slug: 'typo-prop' },
    props: { tilte: 'Oops', views: 10, featured: true, summary: 'Body' },
  },
]
`,
      'src/pages/posts/[slug].vue': `<script setup lang="ts">
import type { ArticleProps } from '@/types/article'

const {
  title,
  views,
  featured,
  summary,
  author = 'Editorial',
} = defineProps<ArticleProps>()
</script>
<template>
  <article>
    <h1>{{ title }}</h1>
    <p>{{ views }} | {{ featured }} | {{ summary }} | {{ author }}</p>
  </article>
</template>
`,
    })
  }

  it('emits [MISSING_REQUIRED_PROP] warnings in build & dev for missing/typoed props while accepting valid falsy values (0, false, "")', async () => {
    const root = createBatchFixture()
    const { logger, warnings } = createCaptureLogger()

    await build({
      root,
      configFile: false,
      logLevel: 'warn',
      customLogger: logger,
      plugins: [vueStatic()],
    })

    const missingWarnings = warnings.filter((w) => w.includes('[MISSING_REQUIRED_PROP]'))
    expect(missingWarnings).toHaveLength(1)
    expect(missingWarnings[0]).toContain('Required prop "title" is missing')
    expect(missingWarnings[0]).toContain('route "/posts/typo-prop"')
    expect(missingWarnings[0]).toContain('src/pages/posts/[slug].vue')
    expect(missingWarnings[0]).toContain('src/pages/posts/[slug].paths.ts')

    const validHtml = fs.readFileSync(path.join(root, 'dist/posts/valid-falsy.html'), 'utf-8')
    expect(validHtml).toContain('0 | false | | Editorial')

    const devLogger = createCaptureLogger()
    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'warn',
      customLogger: devLogger.logger,
      plugins: [vueStatic()],
      optimizeDeps: { holdUntilCrawlEnd: false, noDiscovery: true },
      server: { middlewareMode: true },
    })
    try {
      const rawHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf-8')
      await server.transformIndexHtml('/posts/valid-falsy', rawHtml)
      expect(devLogger.warnings.filter((w) => w.includes('[MISSING_REQUIRED_PROP]'))).toHaveLength(
        0,
      )

      await server.transformIndexHtml('/posts/typo-prop', rawHtml)
      const devMissing = devLogger.warnings.filter((w) => w.includes('[MISSING_REQUIRED_PROP]'))
      expect(devMissing).toHaveLength(1)
      expect(devMissing[0]).toContain(
        'Required prop "title" is missing for route "/posts/typo-prop"',
      )

      // HMR invalidates requiredPropsCache when [slug].vue adds a new required prop
      const slugVueFile = path.join(root, 'src/pages/posts/[slug].vue')
      fs.writeFileSync(
        slugVueFile,
        `<script setup lang="ts">
import type { ArticleProps } from '@/types/article'
const { title, views, featured, summary, category } = defineProps<ArticleProps & { category: string }>()
</script>
<template><article><h1>{{ title }}</h1><p>{{ category }} | {{ views }} | {{ featured }} | {{ summary }}</p></article></template>\n`,
        'utf-8',
      )
      const plugin = server.config.plugins.find((p) => p.name === 'vite-plugin-vue-static')
      if (plugin && typeof plugin.handleHotUpdate === 'function') {
        await plugin.handleHotUpdate.call({} as never, {
          file: slugVueFile,
          timestamp: Date.now(),
          modules: [],
          read: () => Promise.resolve(fs.readFileSync(slugVueFile, 'utf-8')),
          server,
        })
      }
      await server.transformIndexHtml('/posts/valid-falsy', rawHtml)
      expect(
        devLogger.warnings.some(
          (w) =>
            w.includes('[MISSING_REQUIRED_PROP]') &&
            w.includes('Required prop "category" is missing for route "/posts/valid-falsy"'),
        ),
      ).toBe(true)
    } finally {
      await server.close()
    }
  }, 30_000)

  it('throws VueStaticCompileError (MISSING_REQUIRED_PROP) when strictProps: true is configured in VueStaticPluginOptions', async () => {
    const root = createBatchFixture()
    const opts: VueStaticPluginOptions = { strictProps: true }

    await expect(
      build({
        root,
        configFile: false,
        logLevel: 'silent',
        plugins: [vueStatic(opts)],
      }),
    ).rejects.toSatisfy((err: unknown) => {
      const inner =
        err &&
        typeof err === 'object' &&
        'errors' in err &&
        Array.isArray((err as { errors?: unknown[] }).errors) &&
        (err as { errors: unknown[] }).errors.length > 0
          ? (err as { errors: unknown[] }).errors[0]
          : err
      expect(inner).toBeInstanceOf(VueStaticCompileError)
      const compileErr = inner as VueStaticCompileError
      expect(compileErr.diagnostic.code).toBe('MISSING_REQUIRED_PROP')
      expect(compileErr.message).toContain('Required prop "title" is missing')
      expect(compileErr.message).toContain('/posts/typo-prop')
      expect(compileErr.message).toContain('src/pages/posts/[slug].vue')
      return true
    })
  }, 30_000)
})
