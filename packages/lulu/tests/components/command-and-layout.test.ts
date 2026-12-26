import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileSource } from '@vue-static-template/node'
import { describe, expect, it } from 'vitest'

const pkgRoot = fileURLToPath(new URL('../..', import.meta.url))
const readSrc = (rel: string) =>
  readFileSync(fileURLToPath(new URL(`../../src/${rel}`, import.meta.url)), 'utf8')

async function compileSnippet(source: string) {
  return compileSource(source, {
    rootDir: pkgRoot,
    filePath: resolve(pkgRoot, 'src/__wave3_test__.vue'),
  })
}

async function renderCommand(attrs = ''): Promise<string> {
  const result = await compileSnippet(`<script setup lang="ts">
import LuCommand from '@vue-static-template/lulu/LuCommand.vue'
</script>

<template>
  <LuCommand ${attrs} />
</template>
`)
  return result.body
}

describe('LuCommand improvements', () => {
  it('resolves shortcut priority, uppercases shortcutKey, and supports hiding kbd', async () => {
    const defaultHtml = await renderCommand()
    expect(defaultHtml).toContain('⌘K')
    expect(defaultHtml).toContain('type="text"')
    expect(defaultHtml).not.toContain('type="search"')

    const explicitWinsHtml = await renderCommand('shortcut="Ctrl K" shortcut-key="k"')
    expect(explicitWinsHtml).toContain('Ctrl K')
    expect(explicitWinsHtml).not.toContain('⌘K')

    const uppercasedKeyHtml = await renderCommand('shortcut-key="p"')
    expect(uppercasedKeyHtml).toContain('⌘P')

    const hiddenByKeyHtml = await renderCommand('shortcut-key=""')
    expect(hiddenByKeyHtml).not.toContain('lu-cmd-trigger-kbd')

    const hiddenByShortcutHtml = await renderCommand('shortcut="" shortcut-key="k"')
    expect(hiddenByShortcutHtml).not.toContain('lu-cmd-trigger-kbd')
  })

  it('uses generic default a11y labels and allows custom label overrides + ghost triggerVariant', async () => {
    const defaultHtml = await renderCommand()
    expect(defaultHtml).toContain('aria-label="打开全局搜索"')
    expect(defaultHtml).toContain('aria-label="站内搜索"')
    expect(defaultHtml).toContain('aria-label="搜索内容"')
    expect(defaultHtml).not.toContain('lu-cmd-trigger--ghost')

    const customHtml = await renderCommand(
      'trigger-variant="ghost" trigger-aria-label="搜索文档" dialog-label="文档检索" input-aria-label="输入关键词"',
    )
    expect(customHtml).toContain('lu-cmd-trigger--ghost')
    expect(customHtml).toContain('aria-label="搜索文档"')
    expect(customHtml).toContain('aria-label="文档检索"')
    expect(customHtml).toContain('aria-label="输入关键词"')
  })

  it('handles Escape deterministically in onInputKeydown and exposes trigger CSS tokens', () => {
    const sfc = readSrc('components/command/LuCommand.vue')
    const css = readSrc('components/command/LuCommand.css')

    expect(sfc).toMatch(
      /event\.key === 'Escape'[\s\S]*?event\.preventDefault\(\)[\s\S]*?closePalette\(\)/,
    )
    for (const token of [
      '--lu-cmd-trigger-bg',
      '--lu-cmd-trigger-border',
      '--lu-cmd-trigger-color',
      '--lu-cmd-trigger-hover-bg',
      '--lu-cmd-trigger-hover-border',
      '--lu-cmd-trigger-hover-color',
      '.lu-cmd-trigger--ghost',
    ]) {
      expect(css, `LuCommand.css missing ${token}`).toContain(token)
    }
  })
})

describe('LuGrid, LuLayout, and LuDrawer responsive & scrollbar decoupling', () => {
  it('aligns LuGrid and LuLayout breakpoints to standard 1024px / 768px / 640px', () => {
    const gridSfc = readSrc('components/grid/LuGrid.vue')
    expect(gridSfc).toContain('@media (max-width: 1024px)')
    expect(gridSfc).toContain('@media (max-width: 640px)')
    expect(gridSfc).not.toContain('960px')

    const layoutCss = readSrc('components/layout/LuLayout.css')
    expect(layoutCss).toContain('var(--lu-layout-header-bg, var(--ui-page-bg, #ffffff))')
    expect(layoutCss).toContain('var(--lu-layout-sider-bg, var(--ui-light, #f7f9fa))')
    expect(layoutCss).toContain('var(--lu-layout-footer-bg, var(--ui-light, #f7f9fa))')
    expect(layoutCss).toContain('@media (max-width: 1024px)')
    expect(layoutCss).toContain('@media (max-width: 768px)')
    expect(layoutCss).toContain('@media (max-width: 640px)')
    expect(layoutCss).not.toContain('960px')
  })

  it('decouples LuLayout and LuDrawer from LuScrollbar so zero scrollbar component CSS is pulled in', async () => {
    const layoutSfc = readSrc('components/layout/LuLayout.vue')
    const drawerSfc = readSrc('components/drawer/LuDrawer.vue')
    expect(layoutSfc).not.toContain('LuScrollbar')
    expect(drawerSfc).not.toContain('LuScrollbar')

    const compiled = await compileSnippet(`<script setup lang="ts">
import LuLayout from '@vue-static-template/lulu/LuLayout.vue'
import LuDrawer from '@vue-static-template/lulu/LuDrawer.vue'
</script>

<template>
  <LuLayout mobile-breakpoint="md">
    <template #sider><nav>Menu</nav></template>
    <LuDrawer title="Nav"><p>Content</p></LuDrawer>
  </LuLayout>
</template>
`)
    expect(compiled.body).toContain('lu-layout--mobile-md')
    expect(compiled.body).toContain('lu-layout-sider-scroll')
    expect(compiled.body).toContain('lu-drawer-body')
    expect(compiled.css).not.toContain('.lu-scrollbar--thin')
  })
})

describe('compile-time $slots static pruning in LuCard and LuLayout', () => {
  it('prunes unused cover/header/footer in LuCard (section and link) at 0 B JS', async () => {
    const bare = await compileSnippet(`<script setup lang="ts">
import LuCard from '@vue-static-template/lulu/LuCard.vue'
</script>

<template>
  <LuCard><p>Body only</p></LuCard>
</template>
`)
    expect(bare.scripts).toEqual([])
    expect(bare.body).toContain('lu-card-body')
    expect(bare.body).not.toContain('lu-card-cover')
    expect(bare.body).not.toContain('lu-card-header')
    expect(bare.body).not.toContain('lu-card-footer')

    const linkBare = await compileSnippet(`<script setup lang="ts">
import LuCard from '@vue-static-template/lulu/LuCard.vue'
</script>

<template>
  <LuCard href="/docs">Link body</LuCard>
</template>
`)
    expect(linkBare.scripts).toEqual([])
    expect(linkBare.body).toContain('<a ')
    expect(linkBare.body).not.toContain('lu-card-cover')
    expect(linkBare.body).not.toContain('lu-card-header')
    expect(linkBare.body).not.toContain('lu-card-footer')

    const full = await compileSnippet(`<script setup lang="ts">
import LuCard from '@vue-static-template/lulu/LuCard.vue'
</script>

<template>
  <LuCard title="Title" badge="New">
    <template #cover><img src="/cover.png" alt="Cover" /></template>
    <p>Card body</p>
    <template #footer><span>Footer</span></template>
  </LuCard>
</template>
`)
    expect(full.scripts).toEqual([])
    expect(full.body).toContain('lu-card-cover')
    expect(full.body).toContain('lu-card-header')
    expect(full.body).toContain('lu-card-head-main')
    expect(full.body).toContain('lu-card-extra')
    expect(full.body).toContain('lu-card-body')
    expect(full.body).toContain('lu-card-footer')
  })

  it('preserves #header slot under reactive :title without Light DOM <slot> or icon dictionary pull', async () => {
    const reactiveWithSlot = await compileSnippet(`<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuCard from '@vue-static-template/lulu/LuCard.vue'

const dynamicTitle = ref('Initial')
function update() {
  dynamicTitle.value = 'Updated'
}
</script>

<template>
  <button type="button" @click="update">Update</button>
  <LuCard :title="dynamicTitle">
    <template #header><h3>Custom Header</h3></template>
    <p>Body</p>
  </LuCard>
</template>
`)
    const allJs = reactiveWithSlot.scripts.map((s) => s.code).join('\n')
    expect(reactiveWithSlot.body).toContain('Custom Header')
    expect(allJs).not.toContain('createElement("slot")')
    expect(allJs).not.toContain("createElement('slot')")
    expect(allJs).not.toContain('utils/icons')

    const reactiveWithoutIcon = await compileSnippet(`<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuCard from '@vue-static-template/lulu/LuCard.vue'

const dynamicTitle = ref('Dynamic')
function update() {
  dynamicTitle.value = 'Changed'
}
</script>

<template>
  <button type="button" @click="update">Update</button>
  <LuCard :title="dynamicTitle"><p>Body</p></LuCard>
</template>
`)
    const noIconJs = reactiveWithoutIcon.scripts.map((s) => s.code).join('\n')
    expect(reactiveWithoutIcon.body).toContain('Dynamic')
    expect(noIconJs).not.toContain('createElement("slot")')
    expect(noIconJs).not.toContain('utils/icons')
  })

  it('prunes unused cover/header/footer when bare LuCard is inlined inside reactive v-for', async () => {
    const inFor = await compileSnippet(`<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuCard from '@vue-static-template/lulu/LuCard.vue'

const items = ref(['Alpha', 'Beta'])
function add() {
  items.value = [...items.value, 'Gamma']
}
</script>

<template>
  <button type="button" @click="add">Add</button>
  <LuCard v-for="item in items" :key="item"><p>{{ item }}</p></LuCard>
</template>
`)
    const allJs = inFor.scripts.map((s) => s.code).join('\n')
    expect(inFor.body).toContain('Alpha')
    expect(inFor.body).not.toContain('lu-card-header')
    expect(inFor.body).not.toContain('lu-card-cover')
    expect(inFor.body).not.toContain('lu-card-footer')
    expect(allJs).not.toContain('lu-card-header')
    expect(allJs).not.toContain('lu-card-cover')
    expect(allJs).not.toContain('lu-card-footer')
  })

  it('prunes unused header/sider/footer shells in LuLayout at 0 B JS', async () => {
    const mainOnly = await compileSnippet(`<script setup lang="ts">
import LuLayout from '@vue-static-template/lulu/LuLayout.vue'
</script>

<template>
  <LuLayout sider-persist-key="docs-nav"><main>Main content</main></LuLayout>
</template>
`)
    expect(mainOnly.scripts).toEqual([])
    expect(mainOnly.body).toContain('lu-layout--mobile-lg')
    expect(mainOnly.body).toContain('Main content')
    expect(mainOnly.body).not.toContain('<header')
    expect(mainOnly.body).not.toContain('<aside')
    expect(mainOnly.body).not.toContain('<footer')
    expect(mainOnly.body).not.toContain('lu-layout-sider-restore')

    const withHeaderAndSider = await compileSnippet(`<script setup lang="ts">
import LuLayout from '@vue-static-template/lulu/LuLayout.vue'
</script>

<template>
  <LuLayout sider-persist-key="docs-nav">
    <template #header><div>Top</div></template>
    <template #sider><nav>Side</nav></template>
    <main>Body</main>
  </LuLayout>
</template>
`)
    expect(withHeaderAndSider.scripts).toEqual([])
    expect(withHeaderAndSider.body).toContain('<header')
    expect(withHeaderAndSider.body).toContain('<aside')
    expect(withHeaderAndSider.body).toContain('lu-layout-sider-scroll')
    expect(withHeaderAndSider.body).toContain('lu-layout-sider-restore')
    expect(withHeaderAndSider.body).not.toContain('lu-layout-sider-header')
    expect(withHeaderAndSider.body).not.toContain('<footer')
  })
})
