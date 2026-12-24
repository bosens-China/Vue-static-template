import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { build, createServer } from 'vite'
import { afterEach, describe, expect, it } from 'vitest'
import { loadStaticFileEntries } from '../../src/assets/static-files.js'
import { vueStatic } from '../../src/index.js'
import { viteCompilerRuntime } from '../../src/assets/helpers/site-session.js'
import {
  assertNoExternalCompileOnlyMacroImports,
  buildLocalModuleSourceMap,
  collectTransitiveJsPreloads,
  registerChunkLogicalMappings,
  rewriteStaticModuleSources,
} from '../../src/assets/post-process.js'
import { isWithinDevBase } from '../../src/path-utils.js'
import { collectVendorBindings } from '../../src/assets/vendor.js'
import { createSharedModuleRunner, createStaticDataResolver } from '../../src/resolver.js'

const tempDirs: string[] = []

function makeTempProject(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vue-static-wave2-'))
  tempDirs.push(dir)
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf-8')
  }
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('post-process module metadata and zero-parse preloads', () => {
  it('collects and rewrites static imports and multi-specifier re-exports without duplicating moduleRequest spans', () => {
    const code = [
      `import { ref } from '../vendor/reactivity.js'`,
      `import './side.js'`,
      `export { a, b, c as d } from './shared.js'`,
      `export * from './all.js'`,
      `export * as ns from './ns.js'`,
      `export const local = ref(1)`,
    ].join('\n')

    const sources = viteCompilerRuntime.scanModuleMetadata!(code).sources
    expect(sources.map((s) => s.value)).toEqual([
      '../vendor/reactivity.js',
      './side.js',
      './shared.js',
      './all.js',
      './ns.js',
    ])

    for (let i = 1; i < sources.length; i++) {
      expect(sources[i]!.start).toBeGreaterThan(sources[i - 1]!.end)
    }

    const rewritten = rewriteStaticModuleSources(code, (spec) =>
      spec.startsWith('./') ? `./rewritten/${spec.slice(2)}` : null,
    )
    expect(rewritten).toBe(
      [
        `import { ref } from '../vendor/reactivity.js'`,
        `import './rewritten/side.js'`,
        `export { a, b, c as d } from './rewritten/shared.js'`,
        `export * from './rewritten/all.js'`,
        `export * as ns from './rewritten/ns.js'`,
        `export const local = ref(1)`,
      ].join('\n'),
    )
  })

  it('collects transitive JS preloads directly from chunkImportsByFile without parsing chunk code', () => {
    // Deliberately use syntactically invalid JS to prove zero JS parsing occurs when chunkImportsByFile is provided.
    const scriptCodeByFile = new Map<string, string>([
      ['assets/js/pages/index.js', '<<<not parsed>>>'],
      ['assets/js/components/card.js', '<<<not parsed>>>'],
      ['assets/js/utils/format.js', '<<<not parsed>>>'],
    ])
    const vendorFiles = new Set<string>([
      'assets/js/vendor/reactivity-aaaa1111.js',
      'assets/js/vendor/dayjs-bbbb2222.js',
    ])
    const chunkImportsByFile = new Map<string, readonly string[]>([
      [
        'assets/js/pages/index.js',
        ['assets/js/components/card.js', 'assets/js/vendor/reactivity-aaaa1111.js'],
      ],
      [
        'assets/js/components/card.js',
        [
          'assets/js/utils/format.js',
          'assets/js/vendor/reactivity-aaaa1111.js',
          'assets/js/pages/index.js',
          'assets/js/unknown-external.js',
        ],
      ],
      ['assets/js/utils/format.js', ['assets/js/vendor/dayjs-bbbb2222.js']],
      ['assets/js/vendor/reactivity-aaaa1111.js', []],
      ['assets/js/vendor/dayjs-bbbb2222.js', []],
    ])

    const preloads = collectTransitiveJsPreloads(
      ['assets/js/pages/index.js'],
      scriptCodeByFile,
      vendorFiles,
      chunkImportsByFile,
    )
    expect(preloads).toEqual([
      'assets/js/components/card.js',
      'assets/js/vendor/reactivity-aaaa1111.js',
      'assets/js/utils/format.js',
      'assets/js/vendor/dayjs-bbbb2222.js',
    ])
  })

  it('falls back to parsing scriptCodeByFile when chunkImportsByFile is omitted', () => {
    const scriptCodeByFile = new Map<string, string>([
      [
        'assets/js/pages/index.js',
        `import { initCard } from '../components/card.js'\ninitCard()\n`,
      ],
      [
        'assets/js/components/card.js',
        `import { ref } from '../vendor/reactivity-1234.js'\nexport const initCard = () => ref(0)\n`,
      ],
    ])
    const vendorFiles = new Set<string>(['assets/js/vendor/reactivity-1234.js'])

    expect(
      collectTransitiveJsPreloads(['assets/js/pages/index.js'], scriptCodeByFile, vendorFiles),
    ).toEqual(['assets/js/components/card.js', 'assets/js/vendor/reactivity-1234.js'])
  })

  it('collects default, namespace, and named vendor bindings while ignoring type-only imports', () => {
    const bindings = collectVendorBindings(
      [
        {
          fileName: 'assets/js/pages/index.js',
          code: [
            `import dayjs, { extend as ext, type ConfigType } from '../vendor/dayjs.js'`,
            `import * as lodash from '../vendor/lodash-es.js'`,
            `import type { Foo } from '../vendor/type-only.js'`,
            `export { dayjs, ext, lodash }`,
          ].join('\n'),
        },
      ],
      ['dayjs', 'lodash-es'],
    )

    const dayjs = bindings.find((b) => b.pkgName === 'dayjs')
    const lodash = bindings.find((b) => b.pkgName === 'lodash-es')
    expect(bindings.find((b) => b.pkgName === 'type-only')).toBeUndefined()
    expect(dayjs).toEqual({ pkgName: 'dayjs', fileName: 'dayjs.js', hasDefault: true })
    expect(lodash).toEqual({ pkgName: 'lodash-es', fileName: 'lodash-es.js', hasDefault: false })
  })

  it('implements viteCompilerRuntime syntax checking, expression parsing, and module metadata scanning via Vite parseSync', () => {
    expect(viteCompilerRuntime.checkScriptSyntax?.('const x: number = 1')).toBeNull()
    expect(viteCompilerRuntime.checkScriptSyntax?.('const x = ;')).toMatchObject({
      offset: expect.any(Number),
    })

    const exprRes = viteCompilerRuntime.parseJsExpression('a + b')
    expect(exprRes.offsetShift).toBe(1)
    expect(exprRes.expr.type).toBe('BinaryExpression')

    const meta = viteCompilerRuntime.scanModuleMetadata?.(
      [
        `import './side.js'`,
        `import type {} from './type-side.js'`,
        `export { a, b } from './re.js'`,
        `export const url = import.meta.url`,
      ].join('\n'),
    )
    expect(meta?.hasError).toBe(false)
    expect(meta?.hasImportMeta).toBe(true)
    expect(meta?.sources.map((s) => s.value)).toEqual(['./side.js', './type-side.js', './re.js'])
    expect(
      meta?.imports.map((i) => ({
        source: i.source,
        side: i.isSideEffectOnly,
        typeOnly: i.isTypeOnly,
      })),
    ).toEqual([
      { source: './side.js', side: true, typeOnly: false },
      { source: './type-side.js', side: false, typeOnly: true },
    ])
  })

  it('reuses one headless ModuleRunner across multiple .ts modules and memoizes resolveImport', async () => {
    const root = makeTempProject({
      'src/data/shared.ts': [
        `const g = globalThis as { __vstSharedRunnerLoads?: number }`,
        `g.__vstSharedRunnerLoads = (g.__vstSharedRunnerLoads ?? 0) + 1`,
        `export const sharedVal = 'ok'`,
      ].join('\n'),
      'src/data/a.ts': `import { sharedVal } from './shared'\nexport const a = sharedVal + ':a'\n`,
      'src/data/b.ts': `import { sharedVal } from './shared'\nexport const b = sharedVal + ':b'\n`,
    })
    const g = globalThis as { __vstSharedRunnerLoads?: number }
    g.__vstSharedRunnerLoads = 0

    const runner = createSharedModuleRunner({ root })
    try {
      const modA = await runner.loadModule(path.join(root, 'src/data/a.ts'))
      const modB = await runner.loadModule(path.join(root, 'src/data/b.ts'))
      expect(modA.a).toBe('ok:a')
      expect(modB.b).toBe('ok:b')
      expect(g.__vstSharedRunnerLoads).toBe(1)
    } finally {
      await runner.close()
    }

    const resolver = createStaticDataResolver({ root })
    const importer = path.join(root, 'src/data/a.ts')
    const first = resolver.resolveImport('./shared', importer)
    expect(first).toBe(path.join(root, 'src/data/shared.ts'))
    expect(resolver.resolveImport('./shared', importer)).toBe(first)
    expect(resolver.resolveImport('./does-not-exist', importer)).toBeNull()
    expect(resolver.resolveImport('./does-not-exist', importer)).toBeNull()
  }, 30_000)

  it('collects OutputChunk viteMetadata.importedCss for pages loading chunks that import CSS', async () => {
    const root = makeTempProject({
      'index.html': `<!doctype html><html><head><title>Imported CSS</title></head><body></body></html>`,
      'src/utils/widget.css': `.ext-widget { color: rgb(12, 34, 56); }\n`,
      'src/utils/widget.ts': `import './widget.css'\nexport function labelWidget(v: string) { return 'W:' + v }\n`,
      'src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import { labelWidget } from '@/utils/widget'

const text = ref('init')
function run() {
  text.value = labelWidget('go')
}
</script>
<template>
  <button class="ext-widget" type="button" @click="run">{{ text }}</button>
</template>`,
      'src/pages/plain.vue': `<template><main>Plain page</main></template>`,
    })

    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic()],
    })

    const indexHtml = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf-8')
    const plainHtml = fs.readFileSync(path.join(root, 'dist/plain.html'), 'utf-8')
    const cssMatch = /href="(\.\/assets\/css\/(?!common-)[^"]+\.css)"/.exec(indexHtml)
    expect(cssMatch?.[1]).toBeTruthy()
    expect(plainHtml).not.toContain(cssMatch![1]!)
    const emittedCss = fs.readFileSync(
      path.join(root, 'dist', cssMatch![1]!.replace(/^\.\//, '')),
      'utf-8',
    )
    expect(emittedCss).toContain('.ext-widget')
  }, 30_000)

  it('rejects empty or non-file object returns from static endpoints with a JSON.stringify hint', async () => {
    const emptyRoot = makeTempProject({
      'src/pages/data.json.ts': `export default () => ({})\n`,
    })
    await expect(
      loadStaticFileEntries({ root: emptyRoot, pagesDirOption: 'src/pages' }),
    ).rejects.toThrow(/JSON\.stringify/)

    const rawObjRoot = makeTempProject({
      'src/pages/search.json.ts': `export default () => ({ count: 42 })\n`,
    })
    await expect(
      loadStaticFileEntries({ root: rawObjRoot, pagesDirOption: 'src/pages' }),
    ).rejects.toThrow(/JSON\.stringify/)
  }, 30_000)

  it('rejects runtime imports of .vue-only macros in external .ts modules in build and dev while allowing type-only imports', async () => {
    expect(() =>
      assertNoExternalCompileOnlyMacroImports(
        `import type { TemplateRef } from 'vite-plugin-vue-static'\nexport type X = TemplateRef\n`,
        '/proj/src/composables/useOk.ts',
        '/proj',
      ),
    ).not.toThrow()

    expect(() =>
      assertNoExternalCompileOnlyMacroImports(
        `import { useId } from 'vite-plugin-vue-static'\nexport const id = useId()\n`,
        '/proj/src/composables/useBad.ts',
        '/proj',
      ),
    ).toThrow(/Compile-time macro `useId` cannot be imported in non-\.vue module/)

    const root = makeTempProject({
      'index.html': `<!doctype html><html><head><title>Macro Guard</title></head><body></body></html>`,
      'src/composables/useBad.ts': `import { ref, useTemplateRef } from 'vite-plugin-vue-static'
export function useBad() {
  const el = useTemplateRef('btn')
  return { count: ref(0), el }
}
`,
      'src/pages/index.vue': `<script setup lang="ts">
import { useBad } from '@/composables/useBad'
const { count } = useBad()
function inc() { count.value++ }
</script>
<template><button @click="inc">{{ count }}</button></template>`,
    })

    await expect(
      build({
        root,
        configFile: false,
        logLevel: 'silent',
        plugins: [vueStatic()],
      }),
    ).rejects.toThrow(/useTemplateRef/)

    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic()],
      server: { middlewareMode: true, hmr: false },
    })
    try {
      await expect(server.transformRequest('/src/composables/useBad.ts')).rejects.toThrow(
        /useTemplateRef/,
      )
    } finally {
      await server.close()
    }
  }, 30_000)

  it('reuses hoisted localBySource across chunks and validates isWithinDevBase boundaries', () => {
    const localModuleByFile = new Map<string, string>([
      ['assets/js/utils/fmt.js', '/proj/src/utils/fmt.ts'],
      ['assets/js/composables/use-nav.js', '/proj/src/composables/useNav.ts'],
    ])
    const localBySource = buildLocalModuleSourceMap(localModuleByFile)
    const actualScriptByLogical = new Map<string, string>()

    registerChunkLogicalMappings({
      chunkFileName: 'assets/js/pages/index.js',
      facadeModuleId: '\0vue-static:assets/js/pages/index.js',
      moduleIds: ['\0vue-static:assets/js/components/card.js', '/proj/src/utils/fmt.ts?import'],
      virtualPrefix: '\0vue-static:',
      localBySource,
      actualScriptByLogical,
    })
    registerChunkLogicalMappings({
      chunkFileName: 'assets/js/composables/use-nav.js',
      facadeModuleId: null,
      moduleIds: ['/proj/src/composables/useNav.ts'],
      virtualPrefix: '\0vue-static:',
      localBySource,
      actualScriptByLogical,
    })

    expect(actualScriptByLogical.get('assets/js/pages/index.js')).toBe('assets/js/pages/index.js')
    expect(actualScriptByLogical.get('assets/js/components/card.js')).toBe(
      'assets/js/pages/index.js',
    )
    expect(actualScriptByLogical.get('assets/js/utils/fmt.js')).toBe('assets/js/pages/index.js')
    expect(actualScriptByLogical.get('assets/js/composables/use-nav.js')).toBe(
      'assets/js/composables/use-nav.js',
    )

    expect(isWithinDevBase('/any', '/')).toBe(true)
    expect(isWithinDevBase('/any', 'https://cdn.example.com/app/')).toBe(true)
    expect(isWithinDevBase('/sub', '/sub/')).toBe(true)
    expect(isWithinDevBase('/sub/about', '/sub/')).toBe(true)
    expect(isWithinDevBase('/sub2/about', '/sub/')).toBe(false)
    expect(isWithinDevBase('/other', '/sub/')).toBe(false)
  })
})
