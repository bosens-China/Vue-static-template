import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileSource } from '@vue-static-template/node'
import { describe, expect, it } from 'vitest'
import { buildConfigTokenVars, serializeConfigStyle } from '../../src/utils/config.js'

const pkgRoot = fileURLToPath(new URL('../..', import.meta.url))
const readSrc = (rel: string) =>
  readFileSync(fileURLToPath(new URL(`../../src/${rel}`, import.meta.url)), 'utf8')

describe('LuConfigProvider', () => {
  it('resolves density presets, brand/semantic colors, space, motion, and custom tokens', () => {
    const vars = buildConfigTokenVars({
      size: 'sm',
      primaryColor: '#109966',
      successColor: '#16a34a',
      warningColor: '#d97706',
      dangerColor: '#dc2626',
      radius: 8,
      space: 16,
      motion: 'fast',
      scrollbarSize: 10,
      zIndex: 300,
      tokens: {
        border: '#27272a',
        '--custom-gap': '12px',
      },
    })

    expect(vars['--ui-component-height']).toBe('32px')
    expect(vars['--ui-font']).toBe('13px')
    expect(vars['--ui-space']).toBe('16px')
    expect(vars['--ui-space-md']).toBe('16px')
    expect(vars['--ui-animate-time']).toBe('0.1s')
    expect(vars['--ui-blue']).toBe('#109966')
    expect(vars['--ui-green']).toBe('#16a34a')
    expect(vars['--ui-orange']).toBe('#d97706')
    expect(vars['--ui-red']).toBe('#dc2626')
    expect(vars['--ui-dark-blue']).toBe('color-mix(in srgb, #109966 84%, #000000)')
    expect(vars['--ui-focus-ring']).toBe('color-mix(in srgb, #109966 28%, transparent)')
    expect(vars['--ui-list-selected']).toBe(
      'color-mix(in srgb, #109966 14%, var(--ui-white, #ffffff))',
    )
    expect(vars['--ui-radius']).toBe('8px')
    expect(vars['--ui-scrollbar-size']).toBe('10px')
    expect(vars['--ui-z-index']).toBe('300')
    expect(vars['--ui-border']).toBe('#27272a')
    expect(vars['--custom-gap']).toBe('12px')
  })

  it('derives lightened --ui-dark-blue in dark theme and syncs --ui-space-md with density/space', () => {
    const darkVars = buildConfigTokenVars({
      theme: 'dark',
      size: 'sm',
      primaryColor: '#3b82f6',
    })
    expect(darkVars['--ui-dark-blue']).toBe('color-mix(in srgb, #3b82f6 82%, #ffffff)')
    expect(darkVars['--ui-space']).toBe('8px')
    expect(darkVars['--ui-space-md']).toBe('8px')

    const overriddenSpaceMd = buildConfigTokenVars({
      space: 20,
      tokens: { 'space-md': '14px' },
    })
    expect(overriddenSpaceMd['--ui-space']).toBe('20px')
    expect(overriddenSpaceMd['--ui-space-md']).toBe('14px')
  })

  it('lets explicit tokens override derived focus-ring and list-selected variables', () => {
    const vars = buildConfigTokenVars({
      primaryColor: '#4f46e5',
      tokens: {
        'focus-ring': 'rgba(79, 70, 229, 0.35)',
        '--ui-list-selected': '#eef2ff',
      },
    })

    expect(vars['--ui-blue']).toBe('#4f46e5')
    expect(vars['--ui-focus-ring']).toBe('rgba(79, 70, 229, 0.35)')
    expect(vars['--ui-list-selected']).toBe('#eef2ff')
  })

  it('lets explicit componentHeight/fontSize override size preset and returns undefined when empty', () => {
    expect(serializeConfigStyle({})).toBeUndefined()

    const style = serializeConfigStyle({
      size: 'sm',
      componentHeight: 44,
      fontSize: '15px',
      primaryColor: '#3b82f6',
      primaryHoverColor: '#2563eb',
    })
    expect(style).toBeTruthy()
    expect(style).toMatch(/--ui-component-height: 44px/)
    expect(style).toMatch(/--ui-font: 15px/)
    expect(style).toMatch(/--ui-dark-blue: #2563eb/)
  })
})

describe('LuCodeBlock & LuDemoBlock DOM code reads', () => {
  it('LuCodeBlock reads rendered DOM code text instead of serializing code prop into runtime handlers', () => {
    const sfc = readSrc('components/code-block/LuCodeBlock.vue')
    expect(sfc).toContain("useTemplateRef<HTMLDivElement>('codeRoot')")
    expect(sfc).toContain("querySelector('pre code, code')?.textContent")

    const handleCopyMatch = sfc.match(/async function handleCopy\(\)\s*\{[\s\S]*?\n\}/)
    expect(handleCopyMatch).toBeTruthy()
    expect(handleCopyMatch?.[0]).not.toMatch(/\bcopyText\(\s*code\s*\)/)
  })

  it('LuDemoBlock reads active rendered DOM code text instead of serializing code prop into runtime handlers', () => {
    const sfc = readSrc('components/demo-block/LuDemoBlock.vue')
    expect(sfc).toContain("useTemplateRef<HTMLDivElement>('demoCodeBox')")
    expect(sfc).toContain("querySelectorAll<HTMLElement>('pre code, code')")

    const handleCopyMatch = sfc.match(/async function handleCopy\(\)\s*\{[\s\S]*?\n\}/)
    expect(handleCopyMatch).toBeTruthy()
    expect(handleCopyMatch?.[0]).not.toMatch(/\bcopyText\(\s*code\s*\)/)
  })

  it('deduplicates redundant LuCodeBlock lang, uses 32px action buttons, and softens prose API code cells', async () => {
    const codeSfc = readSrc('components/code-block/LuCodeBlock.vue')
    const demoSfc = readSrc('components/demo-block/LuDemoBlock.vue')
    const proseTables = readSrc('prose-tables.css')
    const layoutCss = readSrc('components/layout/LuLayout.css')

    expect(codeSfc).toMatch(/\.lu-code-copy \{[^}]*height: 32px/)
    expect(codeSfc).toMatch(/\.lu-code-copy \{[^}]*border: 1px solid transparent/)
    expect(codeSfc).toMatch(/\.lu-code-copy \{[^}]*background-color: transparent/)
    expect(demoSfc).toMatch(/\.lu-demo-btn \{[^}]*height: 32px/)
    expect(proseTables).toMatch(
      /td code\.api-type \{[^}]*padding: 0[^}]*background-color: transparent/,
    )
    expect(proseTables).toMatch(
      /td code\.api-default \{[^}]*padding: 0[^}]*background-color: transparent/,
    )
    expect(layoutCss).toContain('scrollbar-width: auto;')
    expect(layoutCss).toContain('scrollbar-color: auto;')
    expect(layoutCss).toContain('&:hover::-webkit-scrollbar-thumb')

    const compiled = await compileSource(
      `<script setup lang="ts">
import LuCodeBlock from '@vue-static-template/lulu/LuCodeBlock.vue'
</script>

<template>
  <div id="empty-title"><LuCodeBlock lang="vue" code="<div />" /></div>
  <div id="same-title"><LuCodeBlock title="VUE" lang="vue" code="<div />" /></div>
  <div id="distinct-title"><LuCodeBlock title="App.vue" lang="vue" code="<div />" /></div>
</template>
`,
      {
        rootDir: pkgRoot,
        filePath: resolve(pkgRoot, 'src/__code_block_test__.vue'),
      },
    )

    const emptyBlock =
      compiled.body.match(/<div id="empty-title">([\s\S]*?)<\/div>\s*<div id="same-title">/)?.[1] ??
      ''
    const sameBlock =
      compiled.body.match(
        /<div id="same-title">([\s\S]*?)<\/div>\s*<div id="distinct-title">/,
      )?.[1] ?? ''
    const distinctBlock = compiled.body.match(/<div id="distinct-title">([\s\S]*)$/)?.[1] ?? ''

    expect(emptyBlock).not.toContain('lu-code-lang')
    expect(sameBlock).toContain('lu-code-title')
    expect(sameBlock).not.toContain('lu-code-lang')
    expect(distinctBlock).toContain('lu-code-title')
    expect(distinctBlock).toContain('lu-code-lang')
  })
})
