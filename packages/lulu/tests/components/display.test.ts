import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileSource } from '@vue-static-template/node'
import { describe, expect, it } from 'vitest'
import {
  formatBadgeCount,
  getAvatarFontSize,
  getAvatarInitials,
  getAvatarMaxChars,
} from '../../src/utils/display.js'
import {
  clearCustomIcons,
  defineIcon,
  LU_ICON_PATHS,
  registerIcons,
  resolveIconMeta,
} from '../../src/utils/icons.js'

const pkgRoot = fileURLToPath(new URL('../..', import.meta.url))
const readSrc = (rel: string) =>
  readFileSync(fileURLToPath(new URL(`../../src/${rel}`, import.meta.url)), 'utf8')

describe('LuAvatar & LuBadge helpers', () => {
  it('extracts CJK tail characters, Latin initials, and surrogate-pair glyphs safely', () => {
    expect(getAvatarInitials('林清岚')).toBe('清岚')
    expect(getAvatarInitials('张三')).toBe('张三')
    expect(getAvatarInitials('Alice Chen')).toBe('AC')
    expect(getAvatarInitials('dev_ops')).toBe('DO')
    expect(getAvatarInitials('lulu')).toBe('LU')
    expect(getAvatarInitials('   ')).toBe('')
    expect(getAvatarInitials('🚀🎉🔥')).toBe('🚀🎉')
    expect(getAvatarInitials('🚀 Rocket')).toBe('🚀R')
    expect(getAvatarInitials('A🚀')).toBe('A🚀')
    expect(getAvatarInitials('𠀀𠀁𠀂')).toBe('𠀁𠀂')
  })

  it('clamps badge values above max, handles fractional/negative numbers, and respects showZero', () => {
    expect(formatBadgeCount(5)).toBe('5')
    expect(formatBadgeCount(99, 99)).toBe('99')
    expect(formatBadgeCount(128, 99)).toBe('99+')
    expect(formatBadgeCount(0, 99, false)).toBe('')
    expect(formatBadgeCount(0, 99, true)).toBe('0')
    expect(formatBadgeCount(0.4, 99, false)).toBe('')
    expect(formatBadgeCount(0.4, 99, true)).toBe('0')
    expect(formatBadgeCount(-3, 99, false)).toBe('')
    expect(formatBadgeCount(-3, 99, true)).toBe('0')
    expect(formatBadgeCount(Number.POSITIVE_INFINITY)).toBe('')
    expect(formatBadgeCount(undefined)).toBe('')
  })

  it('collapses compact avatar (xs = 24px) initials to a single glyph and scales font cleanly', () => {
    expect(getAvatarMaxChars(24)).toBe(1)
    expect(getAvatarMaxChars(26)).toBe(1)
    expect(getAvatarMaxChars(30)).toBe(2)
    expect(getAvatarMaxChars(38)).toBe(2)
    expect(getAvatarInitials('林清岚', getAvatarMaxChars(24))).toBe('岚')
    expect(getAvatarInitials('张三', 1)).toBe('三')
    expect(getAvatarInitials('Alice Chen', getAvatarMaxChars(24))).toBe('A')
    expect(getAvatarInitials('lulu', 1)).toBe('L')
    expect(getAvatarInitials('🚀🎉', 1)).toBe('🚀')
    expect(getAvatarInitials('林清岚', getAvatarMaxChars(30))).toBe('清岚')
    expect(getAvatarInitials('Alice Chen', getAvatarMaxChars(38))).toBe('AC')

    expect(getAvatarFontSize(24)).toBe(12)
    expect(getAvatarFontSize(30)).toBe(11)
    expect(getAvatarFontSize(38)).toBe(14)
    expect(getAvatarFontSize(46)).toBe(17)
    expect(getAvatarFontSize(58)).toBe(21)
    expect(getAvatarFontSize(30) * 2).toBeLessThanOrEqual(28)

    const sfc = readSrc('components/avatar/LuAvatar.vue')
    expect(sfc).toMatch(/\.lu-avatar-initials \{[^}]*white-space: nowrap/)
    expect(sfc).toMatch(/\.lu-avatar-initials--compact \{[^}]*letter-spacing: 0/)
  })
})

describe('LuIcon', () => {
  it('maps every built-in icon name to non-empty SVG paths', () => {
    const names = Object.keys(LU_ICON_PATHS)
    expect(names.length).toBeGreaterThanOrEqual(30)
    for (const name of names) {
      const shapes = LU_ICON_PATHS[name as keyof typeof LU_ICON_PATHS]
      expect(Array.isArray(shapes) && shapes.length > 0, `icon "${name}" has shapes`).toBe(true)
    }
  })

  it('supports tree-shakeable defineIcon, paths prop, custom registry, and filled icons', async () => {
    const customDef = defineIcon(['M1 1L23 23'], '0 0 32 32')
    const fromDef = resolveIconMeta({ icon: customDef })
    expect(fromDef.viewBox).toBe('0 0 32 32')
    expect(fromDef.paths).toEqual(['M1 1L23 23'])
    expect(fromDef.filled).toBe(false)

    const filledDef = defineIcon(['M0 0h24v24H0z'], '0 0 24 24', true)
    expect(resolveIconMeta({ icon: filledDef }).filled).toBe(true)

    const fromPaths = resolveIconMeta({ paths: 'M0 0h10v10H0z', viewBox: '0 0 16 16' })
    expect(fromPaths.viewBox).toBe('0 0 16 16')
    expect(fromPaths.paths).toEqual(['M0 0h10v10H0z'])
    expect(fromPaths.filled).toBe(false)

    const githubMeta = resolveIconMeta({ name: 'github' })
    expect(githubMeta.filled).toBe(true)
    expect(githubMeta.paths.length).toBe(1)
    expect(githubMeta.paths[0]).toContain('M12 2a10 10 0 0 0-3.16 19.49')

    expect(resolveIconMeta({ name: 'star' }).filled).toBe(false)

    registerIcons({
      'brand-badge': defineIcon(['M2 2h20v20H2z'], '0 0 24 24', true),
    })
    const fromRegistry = resolveIconMeta({ name: 'brand-badge' })
    expect(fromRegistry.paths).toEqual(['M2 2h20v20H2z'])
    expect(fromRegistry.filled).toBe(true)
    clearCustomIcons()

    const compiled = await compileSource(
      `<script setup lang="ts">
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
</script>

<template>
  <span id="gh"><LuIcon name="github" :size="16" /></span>
  <span id="gh-custom"><LuIcon name="github" fill="#24292f" :size="16" /></span>
  <span id="star"><LuIcon name="star" :size="16" /></span>
</template>
`,
      {
        rootDir: pkgRoot,
        filePath: resolve(pkgRoot, 'src/__icon_test__.vue'),
      },
    )

    expect(compiled.scripts).toEqual([])
    const ghSvg =
      compiled.body.match(/<span id="gh">\s*(<svg[\s\S]*?<\/svg>)\s*<\/span>/)?.[1] ?? ''
    expect(ghSvg).toContain('fill="currentColor"')
    expect(ghSvg).toContain('stroke="none"')
    expect(ghSvg).not.toContain('stroke-width=')
    expect(ghSvg).not.toContain('stroke-linecap=')
    expect(ghSvg).not.toContain('stroke-linejoin=')

    const ghCustomSvg =
      compiled.body.match(/<span id="gh-custom">\s*(<svg[\s\S]*?<\/svg>)\s*<\/span>/)?.[1] ?? ''
    expect(ghCustomSvg).toContain('fill="#24292f"')
    expect(ghCustomSvg).toContain('stroke="none"')

    const starSvg =
      compiled.body.match(/<span id="star">\s*(<svg[\s\S]*?<\/svg>)\s*<\/span>/)?.[1] ?? ''
    expect(starSvg).toContain('fill="none"')
    expect(starSvg).toContain('stroke="currentColor"')
    expect(starSvg).toContain('stroke-width="1.8"')
    expect(starSvg).toContain('stroke-linecap="round"')
    expect(starSvg).toContain('stroke-linejoin="round"')
  })
})

describe('LuImage & LuImagePreview', () => {
  const preview = readSrc('components/image/LuImagePreview.vue')
  const image = readSrc('components/image/LuImage.vue')

  it('supports clamped wheel zoom with scroll prevention and reset on open/close', () => {
    expect(preview).toMatch(/@wheel\.prevent="handleWheel"/)
    expect(preview).toMatch(/const MIN_SCALE = 0\.5/)
    expect(preview).toMatch(/const MAX_SCALE = 4/)
    expect(preview).toMatch(/@close="resetZoom"/)
    expect(preview).toMatch(/function openPreview\(\) \{[\s\S]*?resetZoom\(\)/)
    expect(preview).toMatch(/@dblclick="toggleZoom"/)
    expect(preview).not.toMatch(/onMounted|v-on:|v-bind:|=>/)
  })

  it('keeps zoom logic out of the static path so preview=false stays 0 B JS', () => {
    expect(image).not.toMatch(/wheel|scale|useTemplateRef|from 'vite-plugin-vue-static'/)
    expect(image).toMatch(/v-if="preview"/)
    expect(preview).toContain('<LuIcon paths="M5 12h14" :size="15" />')
    expect(preview).toContain('<LuIcon name="plus" :size="15" />')
    expect(preview.split('\n').length).toBeLessThanOrEqual(400)
    const previewCss = readSrc('components/image/LuImagePreview.css')
    expect(previewCss).toMatch(/\.lu-image-dialog-tool \{[^}]*display: inline-flex/)
  })
})

describe('LuBackTop, LuCard, and LuSegmented polish invariants', () => {
  it('provides elevated dark-mode contrast on LuBackTop', () => {
    const backTop = readSrc('components/back-top/LuBackTop.vue')
    expect(backTop).toContain(':global(html.dark) .lu-back-top')
    expect(backTop).toContain(":global([data-lu-theme='dark']) .lu-back-top")
    expect(backTop).toContain('var(--ui-dark-border, #3f3f46)')
  })

  it('wraps LuCard header gracefully without crushing title beside long badges', () => {
    const card = readSrc('components/card/LuCard.vue')
    expect(card).toMatch(/\.lu-card-header \{[^}]*flex-wrap: wrap/)
    expect(card).toMatch(/\.lu-card-head-main \{[^}]*flex: 1 1 160px/)
    expect(card).toMatch(/\.lu-card-badge \{[^}]*flex-shrink: 0/)
  })

  it('keeps LuSegmented horizontally scrollable inside narrow viewports', () => {
    const seg = readSrc('components/segmented/LuSegmented.vue')
    expect(seg).toMatch(/\.lu-segmented \{[^}]*overflow-x: auto/)
    expect(seg).toMatch(/\.lu-segmented \{[^}]*scrollbar-width: none/)
    expect(seg).toMatch(/\.lu-segmented-item \{[^}]*flex-shrink: 0/)
  })
})
