import { execFile } from 'node:child_process'
import path from 'node:path'
import { promisify } from 'node:util'
import { VueStaticCompileError, type CompileDiagnostic } from '@vue-static-template/core'
import { afterEach, describe, expect, it } from 'vitest'
import * as nodeReactivity from '../../../node/src/utils/reactivity.js'
import { reportAndEnforceClientJs } from '../../src/assets/report/strict-static.js'
import { checkSite } from '../../src/cli/check.js'
import { checkPageStaticLinks } from '../../src/cli/links.js'
import { resolveDiagnosticSeverity } from '../../src/diagnostics/index.js'
import { assertNoExternalCompileOnlyMacroImports } from '../../src/diagnostics/macro-guard.js'
import { vueStatic } from '../../src/index.js'
import { createTempTracker } from '../helpers.js'

const execFileAsync = promisify(execFile)
const { createTempProject, cleanup } = createTempTracker()
const cliBin = path.resolve(import.meta.dirname, '../../dist/cli.js')

afterEach(cleanup)

describe('diagnostics, CLI, strictStatic, and node reactivity regressions', () => {
  it('re-exports shallowRef and nextTick from node reactivity entry', () => {
    expect(typeof nodeReactivity.shallowRef).toBe('function')
    expect(typeof nodeReactivity.nextTick).toBe('function')
    const s = nodeReactivity.shallowRef({ n: 1 })
    expect(s.value.n).toBe(1)
  })

  it('prevents diagnostics.rules from silencing hard compiler syntax errors', () => {
    const opts = {
      diagnostics: {
        rules: {
          NO_LIFECYCLE_HOOK: 'off' as const,
          UNSUPPORTED_VUE_IMPORT: 'warn' as const,
          MISSING_REQUIRED_PROP: 'off' as const,
          STRICT_STATIC_VIOLATION: 'warn' as const,
          BARE_SIDE_EFFECT_VENDOR: 'off' as const,
        },
      },
    }
    expect(resolveDiagnosticSeverity('NO_LIFECYCLE_HOOK', 'error', opts)).toBe('error')
    expect(resolveDiagnosticSeverity('UNSUPPORTED_VUE_IMPORT', 'error', opts)).toBe('error')
    expect(resolveDiagnosticSeverity('MISSING_REQUIRED_PROP', 'error', opts)).toBe('off')
    expect(resolveDiagnosticSeverity('STRICT_STATIC_VIOLATION', 'error', opts)).toBe('warn')
    expect(resolveDiagnosticSeverity('BARE_SIDE_EFFECT_VENDOR', 'warn', opts)).toBe('off')
  })

  it('throws VueStaticCompileError and invokes onDiagnostic for external compile-only macros', () => {
    const captured: CompileDiagnostic[] = []
    let caught: unknown
    try {
      assertNoExternalCompileOnlyMacroImports(
        `import { usePage, href } from 'vite-plugin-vue-static'\nexport const p = usePage()\nexport const u = href('/')\n`,
        '/proj/src/utils/nav.ts',
        '/proj',
        (d) => captured.push(d),
      )
    } catch (err) {
      caught = err
    }
    expect(caught).toBeInstanceOf(VueStaticCompileError)
    const err = caught as VueStaticCompileError
    expect(err.diagnostic.code).toBe('EXTERNAL_COMPILE_ONLY_MACRO')
    expect(err.message).toContain('usePage')
    expect(err.message).toContain('href')
    expect(captured).toHaveLength(1)
    expect(captured[0]!.code).toBe('EXTERNAL_COMPILE_ONLY_MACRO')
  })

  it('defaults strictStatic to true when STRICT_STATIC_VIOLATION rule is error and throws VueStaticCompileError', () => {
    const captured: CompileDiagnostic[] = []
    let caught: unknown
    try {
      reportAndEnforceClientJs({
        compiledList: [
          {
            route: {
              entryFile: '/proj/src/pages/index.vue',
              htmlFileName: 'index.html',
              pagePrefix: 'index',
              routePath: '/',
              layouts: [],
            },
            result: {
              html: '<button>0</button>',
              styles: [],
              scripts: [
                {
                  fileName: 'assets/js/pages/index.js',
                  code: 'console.log("interactive")',
                },
              ],
              npmImports: [],
              usedFiles: [],
            },
          },
        ],
        sharedBatchScripts: new Map(),
        emittedScriptMap: new Map([['assets/js/pages/index.js', 'console.log("interactive")']]),
        emittedVendorFiles: new Set(),
        actualScriptByLogical: new Map([['assets/js/pages/index.js', 'assets/js/pages/index.js']]),
        chunkImportsByFile: new Map(),
        localModuleByFile: new Map(),
        renderedHtmlPages: [
          {
            htmlFileName: 'index.html',
            finalHtml: '<script type="module" src="./assets/js/pages/index.js"></script>',
          },
        ],
        resolvedConfig: {
          root: '/proj',
          logger: { info() {}, warn() {} },
        } as unknown as Parameters<typeof reportAndEnforceClientJs>[0]['resolvedConfig'],
        pluginOptions: {
          diagnostics: { rules: { STRICT_STATIC_VIOLATION: 'error' } },
          onDiagnostic: (d) => captured.push(d),
        },
      })
    } catch (err) {
      caught = err
    }
    expect(caught).toBeInstanceOf(VueStaticCompileError)
    expect((caught as VueStaticCompileError).diagnostic.code).toBe('STRICT_STATIC_VIOLATION')
    expect(captured).toHaveLength(1)
  })

  it('catches broken ./assets/* links and enforces subpath explicitBase in links.ts', () => {
    const known = new Set(['index.html', 'about.html', 'assets/js/app.js'])
    const diags = checkPageStaticLinks({
      html: [
        '<a href="/sub">Home</a>',
        '<a href="/sub/about.html">About</a>',
        '<a href="/about.html">MissingBase</a>',
        '<a href="./assets/missing.js">MissingAssetLink</a>',
        '<a href="/sub/assets/js/app.js">ValidAssetLink</a>',
      ].join('\n'),
      htmlFileName: 'index.html',
      entryFile: '/proj/src/pages/index.vue',
      explicitBase: '/sub/',
      knownOutputs: known,
    })
    expect(diags.map((d) => d.code)).toEqual(['BROKEN_STATIC_LINK', 'BROKEN_STATIC_LINK'])
    expect(diags.some((d) => d.message.includes('"/about.html"'))).toBe(true)
    expect(diags.some((d) => d.message.includes('"./assets/missing.js"'))).toBe(true)
  })

  it('exposes getExplicitBase(), validates cross-file required props in fast mode, and rejects missing CLI flag value', async () => {
    const plugin = vueStatic()
    const api = plugin.api as { getExplicitBase: () => string | null }
    expect(api.getExplicitBase()).toBeNull()

    const root = createTempProject({
      'src/types.ts': 'export interface PageProps { title: string }',
      'src/pages/index.vue': `<script setup lang="ts">
import type { PageProps } from '../types'
const { title } = defineProps<PageProps>()
</script>
<template><h1>{{ title }}</h1></template>`,
      'src/pages/bad.vue': `<script setup lang="ts">
onMounted(() => {})
</script>
<template><p>Bad</p></template>`,
    })
    const res = await checkSite({
      root,
      configFile: false,
      pluginOptions: {
        diagnostics: { rules: { NO_LIFECYCLE_HOOK: 'off' } },
      },
    })
    expect(res.ok).toBe(false)
    const codes = res.diagnostics.map((d) => d.code)
    expect(codes).toContain('NO_LIFECYCLE_HOOK')
    expect(codes).toContain('MISSING_REQUIRED_PROP')

    await expect(
      execFileAsync(process.execPath, [cliBin, 'check', '--root', '--full']),
    ).rejects.toThrow(/Missing value for --root/)
  })
})
