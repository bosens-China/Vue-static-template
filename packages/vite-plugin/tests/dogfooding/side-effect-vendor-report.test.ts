import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { build, type Logger } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { vueStatic } from '../../src/index.js'
import {
  analyzeSideEffectVendorImports,
  formatSideEffectVendorWarningMessage,
} from '../../src/assets/report/inline-data.js'

const tempDirs: string[] = []

function makeTempProject(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vue-static-vendor-report-'))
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

describe('side-effect-only vendor import build report', () => {
  it('detects bare vendor imports in business chunks and ignores named, default, namespace, and non-vendor imports', () => {
    const bigVendor = `globalThis.__marked = "${'x'.repeat(4096)}";\n`
    const smallVendor = `globalThis.__tiny = true;\n`
    const emittedScriptMap = new Map<string, string>([
      [
        'assets/js/utils/markdown.js',
        [
          `import '../vendor/marked-abcd1234.js'`,
          `import '../vendor/marked-abcd1234.js'`,
          `import './local-side-effect.js'`,
          `import { safeUtil } from '../vendor/safe-1111.js'`,
          `import defaultUtil from '../vendor/default-2222.js'`,
          `import * as nsUtil from '../vendor/ns-3333.js'`,
          `export const run = () => [safeUtil, defaultUtil, nsUtil]`,
        ].join('\n'),
      ],
      ['assets/js/pages/docs/guide.js', `import '../../vendor/tiny-9999.js'\nconsole.log('ok')\n`],
      ['assets/js/composables/use-theme.js', `import '../vendor/missing-0000.js'\n`],
      ['assets/js/components/card.js', `import '../utils/local-side-effect.js'\n`],
      ['assets/js/vendor/wrapper-aaaa.js', `import './marked-abcd1234.js'\n`],
      ['assets/js/vendor/marked-abcd1234.js', bigVendor],
      ['assets/js/vendor/tiny-9999.js', smallVendor],
    ])

    const hits = analyzeSideEffectVendorImports(emittedScriptMap)
    expect(hits).toEqual([
      {
        importerFileName: 'assets/js/utils/markdown.js',
        vendorFileName: 'assets/js/vendor/marked-abcd1234.js',
        vendorBytes: Buffer.byteLength(bigVendor, 'utf-8'),
      },
      {
        importerFileName: 'assets/js/pages/docs/guide.js',
        vendorFileName: 'assets/js/vendor/tiny-9999.js',
        vendorBytes: Buffer.byteLength(smallVendor, 'utf-8'),
      },
      {
        importerFileName: 'assets/js/composables/use-theme.js',
        vendorFileName: 'assets/js/vendor/missing-0000.js',
        vendorBytes: 0,
      },
    ])

    const message = formatSideEffectVendorWarningMessage(hits)
    expect(message).not.toBeNull()
    expect(message).toContain('[vite-plugin-vue-static]')
    expect(message).toContain(
      'assets/js/utils/markdown.js -> assets/js/vendor/marked-abcd1234.js (4.0 KB)',
    )
    expect(message).toContain('assets/js/pages/docs/guide.js -> assets/js/vendor/tiny-9999.js')
    expect(message).toContain(
      'assets/js/composables/use-theme.js -> assets/js/vendor/missing-0000.js',
    )
    expect(message).toContain('separate `.ts` module')
    expect(formatSideEffectVendorWarningMessage([])).toBeNull()
  })

  it('pre-filters business chunks using chunkImportsByFile and skips chunks without vendor imports', () => {
    const vendorCode = `globalThis.__vendor = true;\n`
    const emittedScriptMap = new Map<string, string>([
      // Even though code contains a bare vendor import, chunkImportsByFile says it has no vendor deps,
      // proving pre-filtering skips parsing completely when Rolldown reports no vendor imports.
      ['assets/js/pages/no-vendor.js', `import '../vendor/marked-abcd1234.js'\n`],
      ['assets/js/pages/has-vendor.js', `import '../vendor/marked-abcd1234.js'\n`],
      [
        'assets/js/pages/type-only.js',
        `import type {} from '../vendor/marked-abcd1234.js'\nimport { ok } from '../vendor/marked-abcd1234.js'\nexport { ok }\n`,
      ],
      ['assets/js/vendor/marked-abcd1234.js', vendorCode],
    ])
    const chunkImportsByFile = new Map<string, readonly string[]>([
      ['assets/js/pages/no-vendor.js', ['assets/js/components/card.js']],
      ['assets/js/pages/has-vendor.js', ['assets/js/vendor/marked-abcd1234.js']],
      ['assets/js/pages/type-only.js', ['assets/js/vendor/marked-abcd1234.js']],
    ])

    const hits = analyzeSideEffectVendorImports(emittedScriptMap, chunkImportsByFile)
    expect(hits).toEqual([
      {
        importerFileName: 'assets/js/pages/has-vendor.js',
        vendorFileName: 'assets/js/vendor/marked-abcd1234.js',
        vendorBytes: Buffer.byteLength(vendorCode, 'utf-8'),
      },
    ])
  })

  it('warns on vite build when a mixed .ts util retains a bare side-effect vendor import', async () => {
    const padding = 'm'.repeat(3072)
    const root = makeTempProject({
      'index.html': `<!doctype html><html><head></head><body><div id="app"></div></body></html>`,
      'node_modules/fake-marked/package.json': JSON.stringify({
        name: 'fake-marked',
        version: '1.0.0',
        type: 'module',
        main: './index.js',
        exports: { '.': './index.js' },
      }),
      'node_modules/fake-marked/index.js': [
        `const PAYLOAD = ${JSON.stringify(padding)};`,
        `globalThis.__fakeMarkedLoaded = PAYLOAD.length;`,
        `export function parseMarkdown(md) { return '<p>' + md + '</p>'; }`,
      ].join('\n'),
      'src/utils/markdown.ts': [
        `import { parseMarkdown } from 'fake-marked'`,
        `export function renderBuildDoc(input: string): string {`,
        `  return parseMarkdown(input)`,
        `}`,
        `export function formatClientLabel(text: string): string {`,
        `  return text.trim().toUpperCase()`,
        `}`,
      ].join('\n'),
      'src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { formatClientLabel, renderBuildDoc } from '../utils/markdown'

const html = renderBuildDoc('Hello Build')
const label = ref('ready')

function onClick() {
  label.value = formatClientLabel('clicked')
}
</script>
<template>
  <article v-html="html"></article>
  <button type="button" @click="onClick">{{ label }}</button>
</template>`,
    })

    const { logger, warnings } = createCaptureLogger()
    await build({
      root,
      logLevel: 'warn',
      customLogger: logger,
      build: { minify: false },
      plugins: [vueStatic({ hash: 'external' })],
    })

    const vendorDir = path.join(root, 'dist', 'assets', 'js', 'vendor')
    const vendorFiles = fs.readdirSync(vendorDir)
    const markedVendor = vendorFiles.find((f) => f.startsWith('fake-marked-'))
    expect(markedVendor).toBeDefined()

    const sideEffectWarning = warnings.find((w) =>
      w.includes('Side-effect-only vendor import detected in client build output'),
    )
    expect(sideEffectWarning).toBeDefined()
    expect(sideEffectWarning).toContain('assets/js/utils/markdown.js (from src/utils/markdown.ts)')
    expect(sideEffectWarning).toContain(`assets/js/vendor/${markedVendor}`)
    expect(sideEffectWarning).toContain('KB')
    expect(sideEffectWarning).toContain('separate `.ts` module')
  }, 30_000)

  it('produces zero warnings after splitting browser helpers into an independent .ts module', async () => {
    const root = makeTempProject({
      'index.html': `<!doctype html><html><head></head><body><div id="app"></div></body></html>`,
      'node_modules/fake-marked/package.json': JSON.stringify({
        name: 'fake-marked',
        version: '1.0.0',
        type: 'module',
        main: './index.js',
        exports: { '.': './index.js' },
      }),
      'node_modules/fake-marked/index.js': [
        `globalThis.__fakeMarkedLoaded = true;`,
        `export function parseMarkdown(md) { return '<p>' + md + '</p>'; }`,
      ].join('\n'),
      'src/utils/markdown-build.ts': [
        `import { parseMarkdown } from 'fake-marked'`,
        `export function renderBuildDoc(input: string): string {`,
        `  return parseMarkdown(input)`,
        `}`,
      ].join('\n'),
      'src/utils/client-label.ts': [
        `export function formatClientLabel(text: string): string {`,
        `  return text.trim().toUpperCase()`,
        `}`,
      ].join('\n'),
      'src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { renderBuildDoc } from '../utils/markdown-build'
import { formatClientLabel } from '../utils/client-label'

const html = renderBuildDoc('Hello Clean Build')
const label = ref('ready')

function onClick() {
  label.value = formatClientLabel('clicked')
}
</script>
<template>
  <article v-html="html"></article>
  <button type="button" @click="onClick">{{ label }}</button>
</template>`,
    })

    const { logger, warnings } = createCaptureLogger()
    await build({
      root,
      logLevel: 'warn',
      customLogger: logger,
      plugins: [vueStatic()],
    })

    const vendorDir = path.join(root, 'dist', 'assets', 'js', 'vendor')
    const vendorFiles = fs.existsSync(vendorDir) ? fs.readdirSync(vendorDir) : []
    expect(vendorFiles.some((f) => f.startsWith('fake-marked-'))).toBe(false)

    const sideEffectWarning = warnings.find((w) =>
      w.includes('Side-effect-only vendor import detected in client build output'),
    )
    expect(sideEffectWarning).toBeUndefined()
  }, 30_000)

  it('does not false-positive on legitimate named runtime vendor imports during vite build', async () => {
    const root = makeTempProject({
      'index.html': `<!doctype html><html><head></head><body><div id="app"></div></body></html>`,
      'node_modules/client-badge/package.json': JSON.stringify({
        name: 'client-badge',
        version: '1.0.0',
        type: 'module',
        main: './index.js',
        exports: { '.': './index.js' },
      }),
      'node_modules/client-badge/index.js': [
        `globalThis.__badgeInit = true;`,
        `export function formatBadge(name) { return '[' + name.toUpperCase() + ']'; }`,
      ].join('\n'),
      'src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { formatBadge } from 'client-badge'

const badge = ref('init')

function onClick() {
  badge.value = formatBadge('active')
}
</script>
<template>
  <button type="button" @click="onClick">{{ badge }}</button>
</template>`,
    })

    const { logger, warnings } = createCaptureLogger()
    await build({
      root,
      logLevel: 'warn',
      customLogger: logger,
      plugins: [vueStatic()],
    })

    const vendorDir = path.join(root, 'dist', 'assets', 'js', 'vendor')
    const vendorFiles = fs.readdirSync(vendorDir)
    expect(
      vendorFiles.some((f) => f.startsWith('client-badge-') || f.startsWith('vendor-shared-')),
    ).toBe(true)

    const sideEffectWarning = warnings.find((w) =>
      w.includes('Side-effect-only vendor import detected in client build output'),
    )
    expect(sideEffectWarning).toBeUndefined()
  }, 30_000)
})
