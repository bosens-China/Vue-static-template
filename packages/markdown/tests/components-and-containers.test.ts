import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  parseContainerBlocks,
  parseContainerHeader,
  parseFenceMeta,
} from '../src/components/meta.js'
import { stampVPreOnProseHtml } from '../src/components/prose.js'
import { getPages, markdown } from '../src/index.js'

const tempDirs: string[] = []

function makeTempDir(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-md-comp-'))
  tempDirs.push(dir)
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel)
    fs.mkdirSync(path.dirname(abs), { recursive: true })
    fs.writeFileSync(abs, content, 'utf-8')
  }
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
})

function makeCtx(dir: string, rel: string, withAssets = true) {
  const filePath = path.join(dir, 'src/pages', rel)
  return {
    filePath,
    source: fs.readFileSync(filePath, 'utf-8'),
    root: dir,
    pagesRoot: path.join(dir, 'src/pages'),
    routePath: '/post',
    htmlFileName: 'post.html',
    rootPrefix: '../',
    cleanUrls: true,
    explicitBase: null,
    ...(withAssets
      ? { resolveAssetUrl: (abs: string) => `../assets/images/${path.basename(abs)}` }
      : {}),
  }
}

describe('fence meta & container parsing', () => {
  it('parses fenced code info strings cleanly', () => {
    expect(parseFenceMeta('')).toEqual({ lang: '', meta: '', attrs: {} })
    expect(parseFenceMeta('ts')).toEqual({ lang: 'ts', meta: '', attrs: {} })
    expect(parseFenceMeta('ts title="vite.config.ts" lineNumbers')).toEqual({
      lang: 'ts',
      meta: 'title="vite.config.ts" lineNumbers',
      title: 'vite.config.ts',
      attrs: { title: 'vite.config.ts', lineNumbers: true },
    })
    expect(parseFenceMeta("js title='app.js' highlight=1-3 copy")).toEqual({
      lang: 'js',
      meta: "title='app.js' highlight=1-3 copy",
      title: 'app.js',
      attrs: { title: 'app.js', highlight: '1-3', copy: true },
    })
  })

  it('parses container headers deterministically', () => {
    expect(parseContainerHeader('')).toEqual({ params: '', attrs: {} })
    expect(parseContainerHeader('注意事项')).toEqual({
      title: '注意事项',
      params: '注意事项',
      attrs: {},
    })
    expect(parseContainerHeader('title="注意事项" open')).toEqual({
      title: '注意事项',
      params: 'title="注意事项" open',
      attrs: { title: '注意事项', open: true },
    })
    expect(parseContainerHeader('counter-basic 计数器')).toEqual({
      title: 'counter-basic 计数器',
      params: 'counter-basic 计数器',
      attrs: {},
    })
  })

  it('parses registered containers, supports nesting, and ignores unregistered or fenced :::', () => {
    const names = new Set(['tip', 'demo'])
    const md = [
      ':::unregistered Note',
      'keep me',
      ':::',
      '',
      '```md',
      ':::tip Inside fence',
      'not a container',
      ':::',
      '```',
      '',
      '~~~~md',
      ':::demo Inside tilde fence',
      ':::',
      '~~~~',
      '',
      '::::tip Outer',
      'Hello',
      ':::demo counter-basic 计数器',
      'Inner',
      ':::',
      '::::',
      '',
      ':::tip Unclosed',
      'stays markdown',
    ].join('\n')

    const segments = parseContainerBlocks(md, names)
    const containers = segments.filter((s) => s.kind === 'container')
    expect(containers).toHaveLength(1)
    expect(containers[0]).toMatchObject({
      kind: 'container',
      name: 'tip',
      header: { title: 'Outer', params: 'Outer', attrs: {} },
    })
    const innerSegments = parseContainerBlocks(containers[0]!.body, names)
    expect(innerSegments.filter((s) => s.kind === 'container')).toHaveLength(1)
    const markdownText = segments
      .filter((s) => s.kind === 'markdown')
      .map((s) => s.text)
      .join('\n')
    expect(markdownText).toContain(':::unregistered Note')
    expect(markdownText).toContain(':::tip Inside fence')
    expect(markdownText).toContain(':::demo Inside tilde fence')
    expect(markdownText).toContain(':::tip Unclosed')
  })
})

describe('stampVPreOnProseHtml', () => {
  it('stamps v-pre on top-level elements without wrappers and escapes bare {{ }}', () => {
    const out = stampVPreOnProseHtml(
      '<p>Hello {{ count }}</p><div v-pre>kept</div>\nraw {{ x }}\n<hr>',
    )
    expect(out).toContain('<p v-pre>Hello {{ count }}</p>')
    expect(out).toContain('<div v-pre>kept</div>')
    expect(out).toContain('raw &#123;&#123; x }}')
    expect(out).toContain('<hr v-pre>')
    expect(out).not.toContain('<div v-pre><p')
  })

  it('keeps ancestor open when it contains an inline component placeholder', () => {
    const out = stampVPreOnProseHtml(
      '<p>Use <code>v-if</code> with {{ count }} and <!--VST_MD_COMP_0-->.</p><p>Plain {{ y }}</p>',
      'VST_MD_COMP_',
    )
    expect(out).toContain(
      '<p>Use <code v-pre>v-if</code> with &#123;&#123; count }} and <!--VST_MD_COMP_0-->.</p>',
    )
    expect(out).toContain('<p v-pre>Plain {{ y }}</p>')
  })
})

describe('markdown() components & containers pipeline', () => {
  it('keeps rawHtml fast path when no components/containers match', async () => {
    const dir = makeTempDir({
      'src/pages/plain.md': '# Plain\n\nJust a paragraph.\n',
    })
    const extDefault = markdown()
    const resDefault = await extDefault.transformPage(makeCtx(dir, 'plain.md'))
    expect((resDefault as { sfc?: string }).sfc).toBeUndefined()

    const extUnused = markdown({
      components: { code: '@/components/Code.vue' },
      containers: { tip: '@/components/Tip.vue' },
    })
    const resUnused = await extUnused.transformPage(makeCtx(dir, 'plain.md'))
    expect((resUnused as { sfc?: string }).sfc).toBeUndefined()
    expect(resUnused.html).toContain('<h1 id="plain">Plain</h1>')
  })

  it('maps all 5 elements, calls highlight once, rewrites assets/links, and guards prose', async () => {
    const dir = makeTempDir({
      'src/pages/guide/pic.png': 'png',
      'src/pages/guide/post.md': [
        '# Guide',
        '',
        'Prose with {{ count }} and `@click="noop"`.',
        '',
        '```ts title="vite.config.ts" lineNumbers',
        'const tag = "</script>"',
        '```',
        '',
        '> Quoted [Next](./next.md) and [Bad](javascript:alert(1)) and [Ext](https://example.com)',
        '',
        '| A | B |',
        '| - | - |',
        '| 1 | ![Pic](./pic.png "Caption") |',
        '',
        '<script>alert(1)</script><button onclick="evil()">ok</button>',
      ].join('\n'),
    })

    const highlight = vi.fn(
      async (code: string, lang: string) => `<pre data-l="${lang}">${code}</pre>`,
    )
    const ext = markdown({
      highlight,
      components: {
        code: '@/components/CodeBlock.vue',
        blockquote: {
          component: '@/components/Quote.vue',
          props: (ctx) => ({ summary: ctx.text.slice(0, 12) }),
        },
        table: '@/components/DataTable.vue',
        img: '@/components/SmartImg.vue',
        a: {
          component: '@/components/SmartLink.vue',
          props: (ctx) => ({
            href: ctx.href,
            external: ctx.isExternal,
          }),
        },
      },
    })

    const res = await ext.transformPage(makeCtx(dir, 'guide/post.md'))
    const sfc = (res as { sfc?: string }).sfc!
    expect(sfc).toBeDefined()
    expect(highlight).toHaveBeenCalledTimes(1)
    expect(highlight).toHaveBeenCalledWith('const tag = "</script>"', 'ts')

    // Unique component imports
    expect(sfc).toContain('import VstMdComp0 from "@/components/CodeBlock.vue"')
    expect(sfc).toContain('"@/components/Quote.vue"')
    expect(sfc).toContain('"@/components/DataTable.vue"')
    expect(sfc).toContain('"@/components/SmartImg.vue"')
    expect(sfc).toContain('"@/components/SmartLink.vue"')

    // Safe escaping of </script> inside serialized JSON props
    expect(sfc).not.toContain('const tag = "</script>"')
    expect(sfc).toContain('<\\/script>')

    // Code default props include title and highlightedHtml
    expect(sfc).toContain('"vite.config.ts"')
    expect(sfc).toContain('highlightedHtml')

    // Asset & link rewriting and dangerous URL blocking
    expect(sfc).toContain('../assets/images/pic.png')
    expect(res.usedFiles).toHaveLength(1)
    expect(sfc).toContain('../guide/next/')
    expect(sfc).not.toContain('javascript:')
    expect(sfc).toContain('= true')
    expect(sfc).toContain('= false')
    expect(sfc).toMatch(/:external="__vstMdProp_\d+"/)

    // Prose sanitization + v-pre
    expect(sfc).not.toContain('<script>alert(1)</script>')
    expect(sfc).not.toContain('onclick="evil()"')
    expect(sfc).toContain('<p v-pre>Prose with {{ count }}')

    // Fallback HTML still has clean output
    expect(res.html).toContain('<pre data-l="ts">')
    expect(res.excerpt).toContain('Prose with {{ count }}')
  })

  it('supports nested containers, preserves heading order, and extracts metadata in getPages()', async () => {
    const dir = makeTempDir({
      'src/pages/docs/index.md': [
        '# Docs Home',
        '',
        'Intro paragraph.',
        '',
        '::::tip title="Outer Tip" open',
        '## Inside Tip',
        '',
        '```ts',
        'const a = 1',
        '```',
        '',
        ':::demo counter-basic 计数器',
        '### Inside Demo',
        ':::',
        '::::',
        '',
        ':::unregistered Plain',
        'Still prose.',
        ':::',
        '',
        '## After Tip',
      ].join('\n'),
    })

    const ext = markdown({
      components: { code: '@/components/Code.vue' },
      containers: {
        tip: '@/components/Tip.vue',
        demo: {
          component: '@/components/Demo.vue',
          props: (ctx) => ({ id: ctx.params.split(/\s+/)[0], title: ctx.title }),
        },
      },
    })

    const res = await ext.transformPage(makeCtx(dir, 'docs/index.md'))
    const sfc = (res as { sfc?: string }).sfc!
    expect(sfc).toContain('"@/components/Tip.vue"')
    expect(sfc).toContain('"@/components/Demo.vue"')
    expect(sfc).toContain('"@/components/Code.vue"')
    expect(sfc).toContain('"open":true')
    expect(sfc).toContain('= "counter-basic"')
    expect(sfc).toMatch(/:id="__vstMdProp_\d+"/)
    expect(sfc).toContain(':::unregistered Plain')
    expect(res.headings!.map((h) => h.text)).toEqual([
      'Docs Home',
      'Inside Tip',
      'Inside Demo',
      'After Tip',
    ])

    ext.configure?.({ root: dir, pagesDir: 'src/pages', cleanUrls: true, explicitBase: null })
    const pages = await getPages('**/*.md', { root: dir })
    expect(pages).toHaveLength(1)
    expect(pages[0]!.headings.map((h) => h.text)).toEqual([
      'Docs Home',
      'Inside Tip',
      'Inside Demo',
      'After Tip',
    ])
    expect(pages[0]!.excerpt).toBe('Intro paragraph.')
  })

  it('fixes security/heading/fence/template/collision edge cases', async () => {
    // 1. Inline triple-backtick code span must not swallow subsequent :::tip container
    const inlineFenceMd = ['```ts``` 是行内代码', '', ':::tip After inline', 'Body', ':::'].join(
      '\n',
    )
    const parsedBlocks = parseContainerBlocks(inlineFenceMd, new Set(['tip']))
    expect(parsedBlocks.some((s) => s.kind === 'container' && s.name === 'tip')).toBe(true)

    // 2. Placeholder-containing ancestor strips Vue directives & neutralizes <template>/<slot>/<component>
    const stripped = stampVPreOnProseHtml(
      `<div v-html="'<img src=x onerror=alert(1)>'" :class="x" @click="y" .href="'javascript:alert(1)'" ref="r" is="foo">See <!--P_0--></div>` +
        `<template v-if="ok"><!--P_1--></template>`,
      'P_',
    )
    expect(stripped).not.toContain('v-html=')
    expect(stripped).not.toContain(':class=')
    expect(stripped).not.toContain('@click=')
    expect(stripped).not.toContain('.href=')
    expect(stripped).not.toContain('ref=')
    expect(stripped).not.toContain('is=')
    expect(stripped).not.toContain('<template')
    expect(stripped).toContain('&lt;template')

    // 3. Unpaired </template> and unclosed <template> are escaped
    const tplSafe = stampVPreOnProseHtml('<p>ok</p></template><template><p>unclosed</p>')
    expect(tplSafe).toContain('&lt;/template>')
    expect(tplSafe).toContain('&lt;template>')

    // 4. Headings with mapped links preserve exact text, id, firstH1Title matching getPages()
    // 5. Literal <!--VST_MD_COMP_0--> in prose does not collide with generated placeholders
    const dir = makeTempDir({
      'src/pages/edge.md': [
        '# [Getting Started](./start.md)',
        '',
        'Literal <!--VST_MD_COMP_0--> in prose.',
        '',
        '## See [API Ref](./api.md)',
      ].join('\n'),
    })
    const ext = markdown({ components: { a: '@/components/SmartLink.vue' } })
    const res = await ext.transformPage(makeCtx(dir, 'edge.md'))
    const sfc = (res as { sfc?: string }).sfc!
    expect(res.meta?.title).toBe('Getting Started')
    expect(res.headings).toEqual([
      { depth: 1, text: 'Getting Started', id: 'getting-started' },
      { depth: 2, text: 'See API Ref', id: 'see-api-ref' },
    ])
    expect(sfc).toContain('<!--VST_MD_COMP_0-->')
    expect(sfc).not.toContain('VST_MD_COMP_1')
    expect(sfc).toContain('VstMdComp0')

    ext.configure?.({ root: dir, pagesDir: 'src/pages', cleanUrls: true, explicitBase: null })
    const pages = await getPages('**/*.md', { root: dir })
    expect(pages[0]!.headings).toEqual(res.headings)
  })
})
