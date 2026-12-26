import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { vueStatic } from 'vite-plugin-vue-static'
import { describe, expect, it } from 'vitest'

const pkgRoot = fileURLToPath(new URL('../..', import.meta.url))

const DYNAMIC_PROP_PAGE = `<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
import LuButton from '@vue-static-template/lulu/LuButton.vue'

const dark = ref(false)
const iconName = computed(() => (dark.value ? 'moon' : 'sun'))

function toggle() {
  dark.value = !dark.value
}
</script>

<template>
  <LuButton :icon="iconName" @click="toggle">主题</LuButton>
</template>
`

const ICON_SLOT_PAGE = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'

const dark = ref(false)

function toggle() {
  dark.value = !dark.value
}
</script>

<template>
  <LuButton @click="toggle">
    <template #icon>
      <LuIcon v-show="!dark" name="sun" />
      <LuIcon v-show="dark" name="moon" />
    </template>
    主题
  </LuButton>
</template>
`

function collectFiles(dir: string, ext: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name)
    return entry.isDirectory() ? collectFiles(full, ext) : full.endsWith(ext) ? [full] : []
  })
}

async function compilePage(
  page: string,
): Promise<{ html: string; chunks: Record<string, string> }> {
  const root = mkdtempSync(join(pkgRoot, '.tmp-lu-button-test-'))
  try {
    mkdirSync(join(root, 'pages'))
    writeFileSync(join(root, 'pages', 'index.vue'), page)
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [vueStatic({ pagesDir: 'pages', cleanUrls: false })],
      build: { outDir: 'out', emptyOutDir: true },
    })
    const out = join(root, 'out')
    const chunks: Record<string, string> = {}
    for (const file of collectFiles(out, '.js')) {
      chunks[file.slice(out.length + 1).replaceAll('\\', '/')] = readFileSync(file, 'utf8')
    }
    return { html: readFileSync(join(out, 'index.html'), 'utf8'), chunks }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function findUnboundHelper(chunks: Record<string, string>, name: string): string[] {
  const used = new RegExp(`\\b${name}\\(`)
  const declared = new RegExp(
    `function\\s+${name}\\b|import\\s*\\{[^}]*\\b${name}\\b[^}]*\\}|(?:const|let|var)\\s+${name}\\b`,
  )
  return Object.entries(chunks)
    .filter(([, code]) => used.test(code) && !declared.test(code))
    .map(([file]) => file)
}

describe('LuButton compilation', () => {
  it('switches static icons in #icon slot + v-show without resolveIconMeta or extra component JS', async () => {
    const { html, chunks } = await compilePage(ICON_SLOT_PAGE)
    expect(findUnboundHelper(chunks, 'resolveIconMeta')).toEqual([])
    expect(Object.keys(chunks).some((file) => file.includes('components/lu-button'))).toBe(false)
    expect((html.match(/<svg\b/g) ?? []).length).toBe(2)
    expect(html).toMatch(/display: none/)
    const pageChunk = Object.values(chunks).join('\n')
    expect(pageChunk).toMatch(/style\.display/)
  }, 30_000)

  it('imports resolveIconMeta cleanly when reactive :icon is passed', async () => {
    const { chunks } = await compilePage(DYNAMIC_PROP_PAGE)
    expect(findUnboundHelper(chunks, 'resolveIconMeta')).toEqual([])
  }, 30_000)

  it('keeps static :icon button at 0 B JS with crisp integer icon sizes across sm/md/lg', async () => {
    const { html, chunks } = await compilePage(
      `<script setup lang="ts">
import LuButton from '@vue-static-template/lulu/LuButton.vue'
</script>

<template>
  <LuButton size="sm" icon="github">Small</LuButton>
  <LuButton icon="zap">Medium</LuButton>
  <LuButton size="lg" icon="plus">Large</LuButton>
</template>
`,
    )
    expect(Object.keys(chunks)).toEqual([])
    const widths = [...html.matchAll(/<svg\b[^>]*\bwidth="(\d+)"[^>]*\bheight="(\d+)"/g)].map(
      (m) => `${m[1]}x${m[2]}`,
    )
    expect(widths).toEqual(['15x15', '16x16', '18x18'])
  }, 30_000)
})
