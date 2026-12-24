import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build } from 'vite'
import {
  compileSfc,
  VueStaticCompileError,
  type CompileDiagnostic,
} from '@vue-static-template/core'
import { vueStatic } from '../../src/index.js'
import { resolveDiagnosticSeverity, validateDiagnosticRules } from '../../src/diagnostics/index.js'
import type { ContentExtension, VueStaticPluginOptions } from '../../src/types.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
afterEach(cleanup)

describe('enhanced diagnostics (frame, hint, docsUrl) and unified plugin config', () => {
  it('enriches VueStaticCompileError with frame, hint, docsUrl while keeping message English', async () => {
    const cases: Array<{ code: string; src: string }> = [
      {
        code: 'NO_INLINE_EVENT_ASSIGNMENT',
        src: `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const count = ref(0)
</script>
<template>
  <button @click="count++">Add</button>
</template>`,
      },
      {
        code: 'UNSUPPORTED_VUE_IMPORT',
        src: `<script setup lang="ts">
import { ref } from 'vue'
const count = ref(0)
</script>
<template><p>{{ count }}</p></template>`,
      },
      {
        code: 'NO_LIFECYCLE_HOOK',
        src: `<script setup lang="ts">
onMounted(() => {})
</script>
<template><p>hi</p></template>`,
      },
    ]

    for (const item of cases) {
      let caught: unknown
      try {
        await compileSfc(item.src, '/virtual/Demo.vue')
      } catch (err) {
        caught = err
      }
      expect(caught).toBeInstanceOf(VueStaticCompileError)
      const diag = (caught as VueStaticCompileError).diagnostic
      expect(diag.code).toBe(item.code)
      expect(diag.frame).toBeTruthy()
      expect(diag.frame).toContain('|')
      expect(diag.hint).toBeTruthy()
      expect(diag.docsUrl).toContain('https://')
      expect(/[\u4e00-\u9fa5]/.test(diag.message)).toBe(false)
      expect(/[\u4e00-\u9fa5]/.test(diag.hint!)).toBe(false)
    }
  })

  it('respects diagnostics.rules overrides and invokes onDiagnostic callback', async () => {
    const root = createTempProject({
      'index.html': '<!doctype html><html><head><title>Diag</title></head><body></body></html>',
      'src/pages/index.vue': `<script setup lang="ts">
const { title } = defineProps<{ title: string }>()
</script>
<template><h1>{{ title }}</h1></template>`,
    })

    // 1. Suppress MISSING_REQUIRED_PROP with rules: { MISSING_REQUIRED_PROP: 'off' }
    const collectedOff: CompileDiagnostic[] = []
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir: path.join(root, 'dist-off'), emptyOutDir: true },
      plugins: [
        vueStatic({
          strictProps: true,
          diagnostics: { rules: { MISSING_REQUIRED_PROP: 'off' } },
          onDiagnostic: (d) => collectedOff.push(d),
        }),
      ],
    })
    expect(collectedOff).toHaveLength(0)

    // 2. Downgrade strictProps via rules: { MISSING_REQUIRED_PROP: 'warn' } and capture enriched diagnostic
    const collectedWarn: CompileDiagnostic[] = []
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir: path.join(root, 'dist-warn'), emptyOutDir: true },
      plugins: [
        vueStatic({
          strictProps: true,
          diagnostics: { rules: { MISSING_REQUIRED_PROP: 'warn' } },
          onDiagnostic: (d) => collectedWarn.push(d),
        }),
      ],
    })
    expect(collectedWarn).toHaveLength(1)
    expect(collectedWarn[0]!.code).toBe('MISSING_REQUIRED_PROP')
    expect(collectedWarn[0]!.severity).toBe('warn')
    expect(collectedWarn[0]!.hint).toBeTruthy()
    expect(collectedWarn[0]!.frame).toContain('defineProps')
    expect(collectedWarn[0]!.docsUrl).toBeTruthy()

    // 3. Upgrade MISSING_REQUIRED_PROP to error even when strictProps is false
    const collectedErr: CompileDiagnostic[] = []
    await expect(
      build({
        root,
        configFile: false,
        logLevel: 'silent',
        build: { outDir: path.join(root, 'dist-err'), emptyOutDir: true },
        plugins: [
          vueStatic({
            strictProps: false,
            diagnostics: { rules: { MISSING_REQUIRED_PROP: 'error' } },
            onDiagnostic: (d) => collectedErr.push(d),
          }),
        ],
      }),
    ).rejects.toThrow(/MISSING_REQUIRED_PROP/)
    expect(collectedErr).toHaveLength(1)
    expect(collectedErr[0]!.severity).toBe('error')
    expect(fs.existsSync(path.join(root, 'dist-err'))).toBe(false)
  })

  it('supports diagnostics.rules for STRICT_STATIC_VIOLATION warn/off modes', async () => {
    const root = createTempProject({
      'index.html': '<!doctype html><html><head><title>Strict</title></head><body></body></html>',
      'src/pages/index.vue': `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
const n = ref(0)
function inc() { n.value++ }
</script>
<template><button @click="inc">{{ n }}</button></template>`,
    })

    const warns: CompileDiagnostic[] = []
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { outDir: path.join(root, 'dist'), emptyOutDir: true },
      plugins: [
        vueStatic({
          strictStatic: true,
          diagnostics: { rules: { STRICT_STATIC_VIOLATION: 'warn' } },
          onDiagnostic: (d) => warns.push(d),
        }),
      ],
    })
    expect(warns.some((d) => d.code === 'STRICT_STATIC_VIOLATION' && d.severity === 'warn')).toBe(
      true,
    )
  })
})

type RuleSeverity = 'error' | 'warn' | 'off'

const POLICY_CODES = [
  'MISSING_REQUIRED_PROP',
  'STRICT_STATIC_VIOLATION',
  'BROKEN_STATIC_LINK',
  'MISSING_STATIC_ASSET',
  'LARGE_INLINE_DATA',
  'LARGE_PAGE_SCRIPT',
  'LARGE_IMAGE_ASSET',
  'BARE_SIDE_EFFECT_VENDOR',
] as const

function rules(code: string, severity: RuleSeverity): VueStaticPluginOptions {
  return { diagnostics: { rules: { [code]: severity } } }
}

describe('resolveDiagnosticSeverity precedence', () => {
  it('uses the call-site default when nothing is configured', () => {
    for (const code of POLICY_CODES) {
      expect(resolveDiagnosticSeverity(code, 'warn')).toBe('warn')
      expect(resolveDiagnosticSeverity(code, 'error')).toBe('error')
      expect(resolveDiagnosticSeverity(code, 'warn', {})).toBe('warn')
    }
  })

  it('lets diagnostics.rules override every policy code in both directions', () => {
    for (const code of POLICY_CODES) {
      for (const defaultSeverity of ['warn', 'error'] as const) {
        expect(resolveDiagnosticSeverity(code, defaultSeverity, rules(code, 'error'))).toBe('error')
        expect(resolveDiagnosticSeverity(code, defaultSeverity, rules(code, 'warn'))).toBe('warn')
        expect(resolveDiagnosticSeverity(code, defaultSeverity, rules(code, 'off'))).toBe('off')
      }
    }
  })

  it('does not let rules downgrade non-policy hard errors, but still escalates warnings', () => {
    expect(
      resolveDiagnosticSeverity('NO_LIFECYCLE_HOOK', 'error', rules('NO_LIFECYCLE_HOOK', 'off')),
    ).toBe('error')
    expect(
      resolveDiagnosticSeverity('NO_LIFECYCLE_HOOK', 'error', rules('NO_LIFECYCLE_HOOK', 'warn')),
    ).toBe('error')
    expect(resolveDiagnosticSeverity('SOME_WARNING', 'warn', rules('SOME_WARNING', 'error'))).toBe(
      'error',
    )
    expect(resolveDiagnosticSeverity('SOME_WARNING', 'warn', rules('SOME_WARNING', 'off'))).toBe(
      'off',
    )
  })

  it('strictProps escalates MISSING_REQUIRED_PROP only when no rule is configured', () => {
    expect(resolveDiagnosticSeverity('MISSING_REQUIRED_PROP', 'warn', { strictProps: true })).toBe(
      'error',
    )
    expect(resolveDiagnosticSeverity('MISSING_REQUIRED_PROP', 'warn', { strictProps: false })).toBe(
      'warn',
    )
    for (const severity of ['error', 'warn', 'off'] as const) {
      expect(
        resolveDiagnosticSeverity('MISSING_REQUIRED_PROP', 'warn', {
          strictProps: true,
          ...rules('MISSING_REQUIRED_PROP', severity),
        }),
      ).toBe(severity)
    }
  })

  it('strictProps never affects other codes', () => {
    expect(resolveDiagnosticSeverity('LARGE_IMAGE_ASSET', 'warn', { strictProps: true })).toBe(
      'warn',
    )
    expect(resolveDiagnosticSeverity('BROKEN_STATIC_LINK', 'warn', { strictProps: true })).toBe(
      'warn',
    )
  })

  it('strictStatic (true or pattern list) escalates only when no rule is configured', () => {
    for (const strictStatic of [true, ['/docs/**']] as const) {
      expect(resolveDiagnosticSeverity('STRICT_STATIC_VIOLATION', 'warn', { strictStatic })).toBe(
        'error',
      )
      for (const severity of ['error', 'warn', 'off'] as const) {
        expect(
          resolveDiagnosticSeverity('STRICT_STATIC_VIOLATION', 'warn', {
            strictStatic,
            ...rules('STRICT_STATIC_VIOLATION', severity),
          }),
        ).toBe(severity)
      }
    }
    expect(
      resolveDiagnosticSeverity('STRICT_STATIC_VIOLATION', 'warn', { strictStatic: false }),
    ).toBe('warn')
  })

  it('strictStatic never affects other codes', () => {
    expect(resolveDiagnosticSeverity('LARGE_INLINE_DATA', 'warn', { strictStatic: true })).toBe(
      'warn',
    )
    expect(
      resolveDiagnosticSeverity('BARE_SIDE_EFFECT_VENDOR', 'warn', { strictStatic: true }),
    ).toBe('warn')
  })

  it('rules for one code do not leak into other codes or flags', () => {
    const options: VueStaticPluginOptions = {
      strictProps: true,
      strictStatic: true,
      diagnostics: { rules: { MISSING_REQUIRED_PROP: 'off' } },
    }
    expect(resolveDiagnosticSeverity('MISSING_REQUIRED_PROP', 'warn', options)).toBe('off')
    expect(resolveDiagnosticSeverity('STRICT_STATIC_VIOLATION', 'warn', options)).toBe('error')
    expect(resolveDiagnosticSeverity('LARGE_IMAGE_ASSET', 'warn', options)).toBe('warn')
  })
})

describe('validateDiagnosticRules with ContentExtension codes and typo detection', () => {
  const customExt: ContentExtension = {
    name: 'custom-mdx',
    extensions: ['.mdx'],
    diagnosticCodes: ['CUSTOM_MDX_RULE'],
    transformPage: () => ({ html: '' }),
  }

  it('allows realistic custom extension rule codes without UNKNOWN_DIAGNOSTIC_RULE false positives', () => {
    const diags = validateDiagnosticRules({
      extensions: [customExt],
      diagnostics: {
        rules: {
          MDX_PARSE_ERROR: 'error',
          DOC_COMPILE_ERROR: 'warn',
          API_ROUTE_CONFLICT: 'error',
          MISSING_POST_FILE: 'off',
          CUSTOM_MDX_RULE: 'warn',
        },
      },
    })
    expect(diags).toEqual([])
  })

  it('still catches genuine typos like STRICT_STATIC_VIOLATON and typos of extension diagnosticCodes', () => {
    const diags = validateDiagnosticRules({
      extensions: [customExt],
      diagnostics: {
        rules: {
          STRICT_STATIC_VIOLATON: 'error',
          CUSTOM_MDX_RUL: 'warn',
        },
      },
    })
    expect(diags).toHaveLength(2)
    expect(diags[0]!.code).toBe('UNKNOWN_DIAGNOSTIC_RULE')
    expect(diags[0]!.message).toContain('STRICT_STATIC_VIOLATION')
    expect(diags[1]!.code).toBe('UNKNOWN_DIAGNOSTIC_RULE')
    expect(diags[1]!.message).toContain('CUSTOM_MDX_RULE')
  })

  it('still warns on unknown rules when no extensions are registered', () => {
    const diags = validateDiagnosticRules({
      diagnostics: {
        rules: {
          MDX_PARSE_ERROR: 'warn',
        },
      },
    })
    expect(diags).toHaveLength(1)
    expect(diags[0]!.code).toBe('UNKNOWN_DIAGNOSTIC_RULE')
  })
})
