import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { build, type Logger } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { vueStatic } from '../../src/index.js'
import {
  analyzeBuildInlineData,
  formatInlineDataWarningMessage,
} from '../../src/assets/report/inline-data.js'

const tempDirs: string[] = []

function makeTempProject(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vue-static-inline-report-'))
  tempDirs.push(dir)
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf-8')
  }
  return dir
}

function createCaptureLogger(): { logger: Logger; warnings: string[] } {
  const warnings: string[] = []
  const noop = () => {}
  const logger: Logger = {
    hasWarned: false,
    info: noop,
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
  return { logger, warnings }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('layout cross-depth deduplication and large inline data build report', () => {
  it('emits a single deduplicated layout.js across root and nested pages and warns on large client inline data', async () => {
    const bigItems = Array.from({ length: 160 }, (_, idx) => ({
      id: idx + 1,
      title: `Repository Entry Number ${idx + 1} with Descriptive Summary`,
      desc: `Detailed explanation for repository entry ${idx + 1} used for full-text filtering in archive view.`,
      path: `issues/${String(idx + 1).padStart(3, '0')}.html`,
    }))

    const root = makeTempProject({
      'index.html': `<!doctype html><html><head></head><body><div id="app"></div></body></html>`,
      'src/data/catalog.json': JSON.stringify(bigItems),
      'src/components/SearchBox.vue': `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

interface Entry {
  title: string
  href: string
}

const { items = [] } = defineProps<{ items?: Entry[] }>()
const q = ref('')
const hits = computed(() =>
  items.filter((i) => i.title.toLowerCase().includes(q.value.toLowerCase())),
)
</script>
<template>
  <div class="search">
    <input v-model="q" />
    <ul>
      <li v-for="hit in hits"><a :href="hit.href">{{ hit.title }}</a></li>
    </ul>
  </div>
</template>`,
      'src/pages/layout.vue': `<script setup lang="ts">
import SearchBox from '../components/SearchBox.vue'
import catalog from '../data/catalog.json'

const { rootPrefix = './' } = defineProps<{ rootPrefix?: string }>()
const navItems = catalog.map((item) => ({
  title: item.title,
  href: \`\${rootPrefix}\${item.path}\`,
}))
</script>
<template>
  <div class="layout">
    <SearchBox :items="navItems" />
    <main><slot /></main>
  </div>
</template>`,
      'src/pages/index.vue': `<template><h1>Home</h1></template>`,
      'src/pages/issues/001.vue': `<template><h1>Issue 001</h1></template>`,
    })

    const { logger, warnings } = createCaptureLogger()
    await build({
      root,
      logLevel: 'warn',
      customLogger: logger,
      build: { minify: false },
      plugins: [vueStatic({ hash: 'external' })],
    })

    const compJsDir = path.join(root, 'dist', 'assets', 'js', 'components')
    const compFiles = fs.readdirSync(compJsDir).sort()
    expect(compFiles.filter((f) => f.startsWith('layout'))).toEqual(['layout.js'])

    const inlineWarning = warnings.find((w) =>
      w.includes('Large client-side inline data detected in build output'),
    )
    expect(inlineWarning).toBeDefined()
    expect(inlineWarning).toContain('assets/js/components/layout.js')
    expect(inlineWarning).toMatch(/const (?:navItems|catalog)/)
    expect(inlineWarning).toContain('search-index.json.ts')
    expect(inlineWarning).toContain('fetch()')
  })

  it('reports duplicate component variants and stays silent when all chunks are below threshold', () => {
    const small = analyzeBuildInlineData({
      emittedScriptMap: new Map([['assets/js/pages/index.js', 'const small = [1, 2, 3]\n']]),
      actualScriptByLogical: new Map(),
      compiledList: [],
      thresholdBytes: 1024,
    })
    expect(formatInlineDataWarningMessage(small)).toBeNull()

    const payload = JSON.stringify(Array.from({ length: 80 }, (_, i) => `item-${i}-payload`))
    const codeA = `export function initLayout(root) {\n  initCmd(root, { items: ${payload} })\n}\n`
    const codeB = `export function initLayout(root) {\n  initCmd(root, { items: ${payload}, extra: 1 })\n}\n`
    const analysis = analyzeBuildInlineData({
      emittedScriptMap: new Map([
        ['assets/js/components/layout.js', codeA],
        ['assets/js/components/layout-deadbeef.js', codeB],
      ]),
      actualScriptByLogical: new Map([
        ['assets/js/components/layout.js', 'assets/js/components/layout.js'],
        ['assets/js/components/layout-deadbeef.js', 'assets/js/components/layout-deadbeef.js'],
      ]),
      compiledList: [
        {
          route: {
            entryFile: '/a.vue',
            htmlFileName: 'index.html',
            pagePrefix: 'index',
            routePath: '/',
            layouts: [],
          },
          result: {
            html: '',
            styles: [],
            scripts: [{ fileName: 'assets/js/components/layout.js', code: codeA }],
            npmImports: [],
            usedFiles: [],
          },
        },
        {
          route: {
            entryFile: '/b.vue',
            htmlFileName: 'sub/page.html',
            pagePrefix: 'sub/page',
            routePath: '/sub/page',
            layouts: [],
          },
          result: {
            html: '',
            styles: [],
            scripts: [
              {
                fileName: 'assets/js/components/layout-deadbeef.js',
                baseFileName: 'assets/js/components/layout.js',
                code: codeB,
              },
            ],
            npmImports: [],
            usedFiles: [],
          },
        },
      ],
      thresholdBytes: 1024,
    })

    const msg = formatInlineDataWarningMessage(analysis)
    expect(msg).not.toBeNull()
    expect(msg).toContain('initCmd({ items })')
    expect(msg).toContain('Duplicate component variants for assets/js/components/layout.js')
    expect(msg).toContain('2 files')

    const chainedCode = `const filtered = ${payload}.filter(Boolean).map((x) => x)\nconst merged = ${payload}.concat(${payload})\n`
    const chained = analyzeBuildInlineData({
      emittedScriptMap: new Map([['assets/js/pages/archive.js', chainedCode]]),
      actualScriptByLogical: new Map(),
      compiledList: [],
      thresholdBytes: 1024,
    })
    expect(chained.largeChunks).toHaveLength(1)
    expect(chained.largeChunks[0]!.sources.map((s) => s.label)).toEqual([
      'const merged',
      'const filtered',
    ])
  })
})
