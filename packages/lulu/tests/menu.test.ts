import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileSource } from '@vue-static-template/node'
import { describe, expect, it } from 'vitest'

const pkgRoot = fileURLToPath(new URL('..', import.meta.url))

async function compileMenu(source: string) {
  return compileSource(source, {
    rootDir: pkgRoot,
    filePath: resolve(pkgRoot, 'src/__menu_test__.vue'),
    template: true,
  })
}

describe('LuMenu', () => {
  it('preserves default vertical and horizontal pill modes at 0 B JS', async () => {
    const result = await compileMenu(`<script setup lang="ts">
import LuMenu from '@vue-static-template/lulu/LuMenu.vue'

const groups = [
  {
    title: '基础组件',
    items: [
      { label: '按钮', href: '/button', icon: 'zap', badge: '0 B' },
      { label: '禁用项', href: '/disabled', disabled: true },
      { label: 'GitHub', href: 'https://github.com', icon: 'github', external: true },
    ],
  },
]
const topItems = [
  { label: '指南', href: '/guide' },
  { label: '组件', href: '/components' },
]
</script>

<template>
  <LuMenu :groups="groups" active-href="/button" aria-label="组件目录" />
  <LuMenu mode="horizontal" collapsible :items="topItems" active-href="/components" aria-label="顶部导航" />
</template>
`)

    expect(result.scripts).toEqual([])
    expect(result.npmImports).toEqual([])
    expect(result.html).not.toMatch(/<script\b/i)
    expect(result.body).toContain('lu-menu--vertical')
    expect(result.body).toContain('lu-menu--horizontal')
    expect(result.body).not.toContain('lu-menu--tree')
    expect(result.body).not.toContain('<details')
    expect(result.body).toContain('lu-menu-group-title')
    expect(result.body).toContain('aria-current="page"')
    expect(result.body).toContain('lu-menu-link--active')
    expect(result.body).toContain('lu-menu-link--disabled')
    expect(result.body).toContain('lu-menu-badge')
    expect(result.body).toContain('lu-menu-ext')
  })

  it('renders 0 B JS collapsible 2-level tree mode with open state precedence and counts', async () => {
    const result = await compileMenu(`<script setup lang="ts">
import LuMenu from '@vue-static-template/lulu/LuMenu.vue'

const groups = [
  {
    title: '快速开始',
    count: 9,
    items: [
      { label: '安装', href: '/install' },
      { label: '主题', href: '/theme' },
    ],
  },
  {
    title: '布局导航',
    items: [
      { label: 'LuLayout', href: '/layout' },
      { label: 'LuMenu', href: '/menu', active: true },
    ],
  },
  {
    title: '显式展开',
    open: true,
    items: [{ label: 'LuIcon', href: '/icon' }],
  },
  {
    title: '显式收起',
    open: false,
    items: [{ label: '激活但收起', href: '/closed-active', active: true }],
  },
]
</script>

<template>
  <LuMenu
    mode="vertical"
    variant="tree"
    collapsible
    :default-open="false"
    show-count
    :groups="groups"
    aria-label="侧边导航树"
  />
</template>
`)

    expect(result.scripts).toEqual([])
    expect(result.npmImports).toEqual([])
    expect(result.html).not.toMatch(/<script\b/i)
    expect(result.body).toContain('lu-menu--tree')
    expect(result.body).toContain('lu-menu-group-summary')
    expect(result.body).toContain('lu-menu-group-chevron')
    expect(result.body).toContain('<span class="lu-menu-group-count">9</span>')
    expect(result.body).toContain('<span class="lu-menu-group-count">2</span>')
    expect(result.body).toContain('<span class="lu-menu-group-count">1</span>')

    const detailsMatches = [
      ...result.body.matchAll(
        /<details\b([^>]*)>[\s\S]*?<span class="lu-menu-group-summary-title">([^<]+)<\/span>/g,
      ),
    ]
    expect(detailsMatches.map((m) => [m[2], /\bopen\b/.test(m[1])])).toEqual([
      ['快速开始', false],
      ['布局导航', true],
      ['显式展开', true],
      ['显式收起', false],
    ])

    expect(result.css).toContain('.lu-menu--vertical.lu-menu--tree')
    expect(result.css).toContain('left: -13px')
  })

  it('defaults collapsible groups to open when defaultOpen is omitted', async () => {
    const result = await compileMenu(`<script setup lang="ts">
import LuMenu from '@vue-static-template/lulu/LuMenu.vue'

const groups = [
  {
    title: '默认展开分组',
    items: [{ label: '按钮', href: '/button' }],
  },
  {
    title: '手动关闭分组',
    open: false,
    items: [{ label: '输入框', href: '/input' }],
  },
]
</script>

<template>
  <LuMenu variant="tree" collapsible :groups="groups" />
</template>
`)

    expect(result.scripts).toEqual([])
    expect(result.body).not.toContain('lu-menu-group-count')
    const detailsMatches = [
      ...result.body.matchAll(
        /<details\b([^>]*)>[\s\S]*?<span class="lu-menu-group-summary-title">([^<]+)<\/span>/g,
      ),
    ]
    expect(detailsMatches.map((m) => [m[2], /\bopen\b/.test(m[1])])).toEqual([
      ['默认展开分组', true],
      ['手动关闭分组', false],
    ])
  })
})
