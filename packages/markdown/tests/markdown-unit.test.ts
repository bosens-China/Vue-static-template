import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { VueStaticCompileError } from '@vue-static-template/core'
import { afterEach, describe, expect, it } from 'vitest'
import { getPages, runWithMarkdownContext } from '../src/content.js'
import { parseMarkdownFrontmatter } from '../src/frontmatter.js'
import { markdown } from '../src/index.js'
import { renderMarkdownBody, sanitizeRawHtml } from '../src/render.js'
import { rewriteMarkdownHtmlAndExcerpt } from '../src/rewrite.js'

const tempDirs: string[] = []

function makeTempDir(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-md-unit-'))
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

describe('@vue-static-template/markdown unit tests', () => {
  it('parses YAML frontmatter, preserves unquoted dates as strings, and maps PageMeta + layout: false', () => {
    const src = `---
title: Vue 响应式
description: 深入浅出
lang: zh-CN
canonical: https://example.com/blog/vue
layout: false
author: 杨柳
date: 2026-12-21
tags:
  - Vue
  - SSG
meta:
  og:type: article
links:
  - rel: alternate
    hreflang: en
    href: /en/blog/vue
---

# 正文标题
`
    const parsed = parseMarkdownFrontmatter(src, 'src/pages/blog/vue.md')
    expect(parsed.layout).toBe(false)
    expect(parsed.frontmatter.author).toBe('杨柳')
    expect(parsed.frontmatter.date).toBe('2026-12-21')
    expect(parsed.frontmatter.tags).toEqual(['Vue', 'SSG'])
    expect(parsed.meta).toEqual({
      title: 'Vue 响应式',
      description: '深入浅出',
      lang: 'zh-CN',
      canonical: 'https://example.com/blog/vue',
      meta: { 'og:type': 'article' },
      links: [{ rel: 'alternate', hreflang: 'en', href: '/en/blog/vue' }],
    })
  })

  it('throws structured INVALID_FRONTMATTER error on malformed YAML', () => {
    const src = `---
title: [unclosed
---
Body
`
    try {
      parseMarkdownFrontmatter(src, 'bad.md')
      expect.unreachable('should throw INVALID_FRONTMATTER')
    } catch (err) {
      expect(err).toBeInstanceOf(VueStaticCompileError)
      const diag = (err as VueStaticCompileError).diagnostic
      expect(diag.code).toBe('INVALID_FRONTMATTER')
      expect(diag.frame).toBeTruthy()
      expect(diag.hint).toBeTruthy()
      expect(diag.docsUrl).toBeTruthy()
    }
  })

  it('extracts H1 title fallback, Unicode heading IDs, deduplicates slugs, and supports async highlight', async () => {
    const md = `# Hello World

## 什么是 ref

## 什么是 ref

\`\`\`ts
const x = 1
\`\`\`
`
    const rendered = await renderMarkdownBody(md, {
      highlight: async (code, lang) =>
        `<pre class="hl" data-lang="${lang}"><code>${code}</code></pre>`,
    })

    expect(rendered.firstH1Title).toBe('Hello World')
    expect(rendered.headings).toEqual([
      { depth: 1, text: 'Hello World', id: 'hello-world' },
      { depth: 2, text: '什么是 ref', id: '什么是-ref' },
      { depth: 2, text: '什么是 ref', id: '什么是-ref-1' },
    ])
    expect(rendered.html).toContain('id="什么是-ref"')
    expect(rendered.html).toContain('id="什么是-ref-1"')
    expect(rendered.html).toContain('<pre class="hl" data-lang="ts"><code>const x = 1</code></pre>')
  })

  it('enforces raw HTML sanitize, escape, and allow policies including unclosed tags', async () => {
    const input = `<kbd>Cmd</kbd><aside>note</aside><a href="javascript:alert(1)" onclick="evil()">bad</a><iframe src="https://evil.test"></iframe><script>alert(1)`

    const sanitized = await renderMarkdownBody(input, { html: 'sanitize' })
    expect(sanitized.html).toContain('<kbd>Cmd</kbd>')
    expect(sanitized.html).toContain('<aside>note</aside>')
    expect(sanitized.html).not.toContain('javascript:')
    expect(sanitized.html).not.toContain('onclick')
    expect(sanitized.html).not.toContain('<iframe')
    expect(sanitized.html).not.toContain('<script')
    expect(sanitized.html).not.toContain('alert(1)')

    const escaped = await renderMarkdownBody('<div>raw</div>', { html: 'escape' })
    expect(escaped.html).toContain('&lt;div&gt;raw&lt;/div&gt;')

    const allowed = await renderMarkdownBody('<button onclick="ok()">ok</button>', {
      html: 'allow',
    })
    expect(allowed.html).toContain('onclick="ok()"')

    expect(
      sanitizeRawHtml('<object data="data:text/html,<script>1</script>"></object>'),
    ).not.toContain('<object')
  })

  it('returns metadata-only entries from getPages() without body HTML', async () => {
    const root = makeTempDir({
      'src/pages/about.md': `# About\n\nAbout page text.`,
      'src/pages/blog/vue.md': `---\ntitle: Vue Guide\ndate: 2026-12-21\ntags:\n  - Vue\n---\n\n# Vue Guide\n\nFirst paragraph excerpt here.\n\n## 什么是 ref\n\nDetails.`,
      'src/pages/blog/react.md': `# React Notes\n\nComparing mental models.`,
    })

    const pages = await getPages('/blog/**/*.md', { root, pagesDir: 'src/pages', cleanUrls: true })
    expect(pages).toHaveLength(2)
    expect(pages.map((p) => p.slug).sort()).toEqual(['react', 'vue'])
    const vue = pages.find((p) => p.slug === 'vue')!
    expect(vue.path).toBe('/blog/vue/')
    expect(vue.route).toBe('/blog/vue')
    expect(vue.frontmatter.title).toBe('Vue Guide')
    expect(vue.frontmatter.date).toBe('2026-12-21')
    expect(vue.excerpt).toBe('First paragraph excerpt here.')
    expect(vue.headings.some((h) => h.id === '什么是-ref')).toBe(true)
    expect('html' in vue).toBe(false)
    expect('body' in vue).toBe(false)
  })

  it('blocks entity-encoded XSS, dangerous tags/attrs, and escape-mode dangerous URLs while keeping valid javascript* paths', async () => {
    const rawPayloads = [
      '<a href="&#106;avascript:alert(1)">a</a>',
      '<a href="&#x09;javascript:alert(1)">b</a>',
      '<a href="javascript&colon;alert(1)">c</a>',
      '<a href="java&tab;script&colon;alert(1)">d</a>',
      '<a href="java&newline;script:alert(1)">e</a>',
      '<a href="&#106avascript:alert(1)">f</a>',
      '<a href="&amp;#106;avascript:alert(1)">g</a>',
      '<svg><a xlink:href="javascript:alert(1)">x</a></svg>',
      '<div srcdoc="<script>alert(1)</script>">s</div>',
      '<img src="data:image/svg+xml,<svg onload=alert(1)>">',
      '<a href="data:application/xhtml+xml,<html/>">xh</a>',
    ]
    for (const payload of rawPayloads) {
      const clean = sanitizeRawHtml(payload)
      expect(clean).not.toMatch(/href\s*=|src\s*=|srcdoc\s*=/i)
    }

    const tags =
      '<base href="https://evil.test/"><meta http-equiv="refresh" content="0;url=javascript:1">' +
      '<applet></applet><frame src="x"><frameset></frameset>' +
      '<svg><animate attributeName="x"/><set attributeName="onmouseover" to="alert(1)"/>' +
      '<animateMotion/><animateTransform/></svg><p>safe</p>'
    const cleanedTags = sanitizeRawHtml(tags)
    for (const bad of ['<base', '<meta', '<applet', '<frame', '<frameset', '<animate', '<set']) {
      expect(cleanedTags).not.toContain(bad)
    }
    expect(cleanedTags).toContain('<p>safe</p>')

    const mdUrls =
      '[a](javascript:alert(1)) [b](&#106;avascript:alert(1)) ' +
      '![c](data:text/html,<script>1</script>) [d](vbscript:msgbox(1)) ' +
      '[JS 指南](javascript.md) ![Logo](javascript-logo.png)'
    for (const policy of ['sanitize', 'escape', false] as const) {
      const res = await renderMarkdownBody(mdUrls, { html: policy })
      expect(res.html).not.toMatch(/href="(?:javascript:|vbscript:|data:|&#106;)/i)
      expect(res.html).not.toMatch(/src="data:text\/html/i)
      expect(res.html).toContain('href="javascript.md"')
      expect(res.html).toContain('src="javascript-logo.png"')
    }
  })

  it('handles BOM without frontmatter, empty frontmatter, and trailing spaces on --- fences', () => {
    const bomOnly = parseMarkdownFrontmatter('\uFEFF# H1 Title\n\n---\n', 'bom.md')
    expect(bomOnly.frontmatter).toEqual({})
    expect(bomOnly.body.startsWith('# H1 Title')).toBe(true)

    const bomDisabled = parseMarkdownFrontmatter('\uFEFF# Raw H1\n', 'raw.md', false)
    expect(bomDisabled.body).toBe('# Raw H1\n')

    const emptyFm = parseMarkdownFrontmatter('---   \n---  \n# After Empty\n\n---\n', 'empty.md')
    expect(emptyFm.frontmatter).toEqual({})
    expect(emptyFm.body).toBe('# After Empty\n\n---\n')
  })

  it('blocks media path traversal and non-static files, tolerates bad %, double-quotes attrs, and decodes excerpt', () => {
    const root = makeTempDir({
      '.env': 'SECRET=1',
      'src/pages/guide/post.md': 'body',
      'src/pages/guide/secret.env': 'SECRET=2',
      'src/pages/guide/pic.png': 'png',
    })
    const html =
      '<script>const hidden = 1</script><style>.x{color:red}</style>' +
      '<p>A &lt;b&gt; &amp; &quot;c&quot; &#39;d&#39; &apos;e&apos; &#65;</p>' +
      '<img src="../../../../.env"><img src="./secret.env"><img src="./pic.png">' +
      "<a href='./100%.md'>bad</a><a href='./next.md'>next</a>"
    const rewritten = rewriteMarkdownHtmlAndExcerpt({
      html,
      frontmatter: {},
      ctx: {
        root,
        filePath: path.join(root, 'src/pages/guide/post.md'),
        pagesRoot: path.join(root, 'src/pages'),
        rootPrefix: '../',
        cleanUrls: true,
        resolveAssetUrl: (abs) => `../assets/${path.basename(abs)}`,
      },
    })
    expect(rewritten.html).not.toContain('assets/.env')
    expect(rewritten.html).not.toContain('assets/secret.env')
    expect(rewritten.html).toContain('src="../assets/pic.png"')
    expect(rewritten.html).toContain('href="../guide/next/"')
    expect(rewritten.usedFiles).toHaveLength(1)
    expect(rewritten.excerpt).toBe("A <b> & \"c\" 'd' 'e' A")
    expect(rewritten.excerpt).not.toContain('hidden')
    expect(rewritten.excerpt).not.toContain('color:red')
  })

  it('supports ./ globs and honors configured custom extensions in getPages()', async () => {
    const root = makeTempDir({
      'src/pages/blog/one.md': '# One\n\nBody one.',
      'src/pages/blog/two.mdx': '---\ntitle: Two MDX\n---\n\nBody two.',
    })
    const relPages = await getPages('./blog/**/*.md', { root, pagesDir: 'src/pages' })
    expect(relPages.map((p) => p.slug)).toEqual(['one'])

    const ext = markdown({ extensions: ['.mdx'], frontmatter: true })
    ext.configure?.({ root, pagesDir: 'src/pages', cleanUrls: true, explicitBase: null })
    const customPages = await getPages('./blog/**/*.mdx')
    expect(customPages.map((p) => p.slug)).toEqual(['two'])
    expect(customPages[0]?.frontmatter.title).toBe('Two MDX')
    expect(customPages[0]?.path).toBe('/blog/two/')
  })

  it('isolates concurrent/nested runWithMarkdownContext calls without mutating fallback context', async () => {
    const rootA = makeTempDir({ 'src/pages/blog/a.md': '---\ntitle: Site A\n---\n\nA.' })
    const rootB = makeTempDir({ 'src/pages/blog/b.md': '---\ntitle: Site B\n---\n\nB.' })
    const rootC = makeTempDir({ 'src/pages/blog/c.md': '---\ntitle: Site C\n---\n\nC.' })

    const ext = markdown()
    ext.configure?.({ root: rootA, pagesDir: 'src/pages', cleanUrls: false, explicitBase: null })

    const [resB, resC, resNested] = await Promise.all([
      runWithMarkdownContext(
        { root: rootB, pagesDir: 'src/pages', cleanUrls: true, explicitBase: null },
        async () => {
          await new Promise((r) => setTimeout(r, 10))
          return getPages('**/*.md')
        },
      ),
      runWithMarkdownContext(
        { root: rootC, pagesDir: 'src/pages', cleanUrls: false, explicitBase: '/c/' },
        async () => {
          const nested = await runWithMarkdownContext(
            { root: rootA, pagesDir: 'src/pages', cleanUrls: true, explicitBase: null },
            () => getPages('**/*.md'),
          )
          const outer = await getPages('**/*.md')
          return { nested, outer }
        },
      ),
      ext.runWithContext?.(
        { root: rootB, pagesDir: 'src/pages', cleanUrls: true, explicitBase: '/b/' },
        () => getPages('**/*.md'),
      ),
    ])

    expect(resB.map((p) => p.frontmatter.title)).toEqual(['Site B'])
    expect(resB[0]?.path).toBe('/blog/b/')
    expect(resC.nested.map((p) => p.frontmatter.title)).toEqual(['Site A'])
    expect(resC.nested[0]?.path).toBe('/blog/a/')
    expect(resC.outer.map((p) => p.frontmatter.title)).toEqual(['Site C'])
    expect(resC.outer[0]?.path).toBe('/c/blog/c.html')
    expect(resNested?.map((p) => p.frontmatter.title)).toEqual(['Site B'])
    expect(resNested?.[0]?.path).toBe('/b/blog/b/')

    const fallbackPages = await getPages('**/*.md')
    expect(fallbackPages.map((p) => p.frontmatter.title)).toEqual(['Site A'])
  })

  it('strips mismatched nested dangerous tags, <link>, and xml/js data: URIs while preserving safe siblings', () => {
    expect(sanitizeRawHtml('<object><applet></object><p>正文</p>')).toBe('<p>正文</p>')
    expect(sanitizeRawHtml('<div><object><applet></div><p>正文</p>')).toBe('<div></div><p>正文</p>')
    expect(sanitizeRawHtml('<svg><animate attributeName="x"></svg><p>正文</p>')).toBe(
      '<svg></svg><p>正文</p>',
    )
    expect(sanitizeRawHtml('<object><iframe src="x"></iframe></object><p>正文</p>')).toBe(
      '<p>正文</p>',
    )
    // Per HTML5 RAWTEXT rules, an unclosed <iframe> consumes trailing text up to EOF
    const unclosedIframe = sanitizeRawHtml('<object><iframe src="x"></object><p>正文</p>')
    expect(unclosedIframe).not.toContain('<object')
    expect(unclosedIframe).not.toContain('<iframe')

    expect(
      sanitizeRawHtml('<link rel="stylesheet" href="https://evil.test/a.css"><p>kept</p>'),
    ).toBe('<p>kept</p>')
    expect(
      sanitizeRawHtml('<link rel="stylesheet" href="https://evil.test/a.css" /><p>kept</p>'),
    ).toBe('<p>kept</p>')

    const xmlAndJsDataUris = [
      '<a href="data:text/xml,<foo/>">xml</a>',
      '<a href="data:application/xml;base64,PHg+PC94Pg==">appxml</a>',
      '<a href="data:text/javascript,alert(1)">tjs</a>',
      '<a href="data:application/javascript,alert(1)">ajs</a>',
    ]
    for (const payload of xmlAndJsDataUris) {
      expect(sanitizeRawHtml(payload)).not.toMatch(/href\s*=/i)
    }
    expect(sanitizeRawHtml('<img src="data:image/png;base64,iVBORw0KGgo=">')).toContain(
      'src="data:image/png;base64,iVBORw0KGgo="',
    )
  })

  it('avoids highlight placeholder collisions when prose contains literal <!--VST_MD_CODE_1-->', async () => {
    const md = `Intro <!--VST_MD_CODE_1-->

\`\`\`ts
const answer = 42
\`\`\`
`
    const highlight = async (code: string, lang: string) =>
      `<pre class="hl" data-lang="${lang}"><code>${code}</code></pre>`

    const sanitized = await renderMarkdownBody(md, { html: 'sanitize', highlight })
    expect(sanitized.html).toContain('<!--VST_MD_CODE_1-->')
    expect(sanitized.html).toContain(
      '<pre class="hl" data-lang="ts"><code>const answer = 42</code></pre>',
    )
    expect(sanitized.html.indexOf('<!--VST_MD_CODE_1-->')).toBeLessThan(
      sanitized.html.indexOf('<pre class="hl"'),
    )

    const allowed = await renderMarkdownBody(md, { html: 'allow', highlight })
    expect(allowed.html).toContain('<!--VST_MD_CODE_1-->')
    expect(allowed.html).toContain(
      '<pre class="hl" data-lang="ts"><code>const answer = 42</code></pre>',
    )
  })
})
