import path from 'node:path'
import { VueStaticCompileError } from '@vue-static-template/core'
import { afterEach, describe, expect, it } from 'vitest'
import { injectHtmlShell } from '../../../node/src/html-shell.js'
import { createSiteCompileSession } from '../../src/assets/helpers/site-session.js'
import { analyzeHtmlShell } from '../../src/dev/html-analyzer.js'
import {
  buildExtensionMap,
  findContentExtension,
  handleDevFileAdded,
} from '../../src/extensions/index.js'
import { applyPageMeta, injectIntoHtmlShell } from '../../src/html.js'
import { scanPages } from '../../src/pages.js'
import { buildRoutePageContext, resolveRouteExplicitBase } from '../../src/routing/seo.js'
import type { ContentExtension } from '../../src/types.js'
import { createTempTracker } from '../helpers.js'

const { createTempProject, cleanup } = createTempTracker()
afterEach(cleanup)

describe('HTML canonical overlap, attr validation, SEO base, and content extensions', () => {
  it('avoids MagicString double-overwrite when index.html has relative canonical link', () => {
    const shell =
      '<!doctype html><html><head><link rel="canonical" href="/" /><link rel="icon" href="/favicon.svg" /></head><body></body></html>'
    const analyzed = analyzeHtmlShell(shell)
    expect(analyzed.canonicalLinkSpan).not.toBeNull()
    expect(analyzed.headLinkHrefs.map((h) => h.value)).toEqual(['/favicon.svg'])

    const output = injectIntoHtmlShell(shell, {
      bodyHtml: '<h1>Hi</h1>',
      styleHrefs: [],
      scriptSrcs: [],
      meta: { canonical: 'https://example.com/about/' },
      resolveHeadHref: (p) => `./${p}`,
    })
    expect(output).toContain('<link rel="canonical" href="https://example.com/about/" />')
    expect(output).toContain('href="./favicon.svg"')
  })

  it('rejects invalid meta.links attribute names and non-string values in vite-plugin and node', () => {
    const badAttr = 'rel="alternate" /><script>alert(1)</script><link x'
    expect(() =>
      applyPageMeta('<!doctype html><html><head></head><body></body></html>', {
        links: [{ [badAttr]: 'evil' }],
      }),
    ).toThrow(/Invalid attribute name/)

    expect(() =>
      applyPageMeta('<!doctype html><html><head></head><body></body></html>', {
        links: [{ rel: 123 as unknown as string }],
      }),
    ).toThrow(/Expected string value/)

    expect(() =>
      injectHtmlShell('<!doctype html><html><head></head><body></body></html>', {
        bodyHtml: '<p>ok</p>',
        meta: { links: [{ [badAttr]: 'evil' }] },
      }),
    ).toThrow(/Invalid HTML attribute name/)

    expect(() =>
      injectHtmlShell('<!doctype html><html><head></head><body></body></html>', {
        bodyHtml: '<p>ok</p>',
        meta: { links: [{ rel: 123 as unknown as string }] },
      }),
    ).toThrow(/Expected string or boolean value/)
  })

  it('handles protocol-relative CDN base, external origin base, and subpath site without duplication', () => {
    const route = {
      entryFile: '/proj/src/pages/about.vue',
      htmlFileName: 'about/index.html',
      pagePrefix: 'about',
      routePath: '/about/',
      layouts: [],
    }

    const protoRelCtx = buildRoutePageContext({
      route,
      explicitBase: '//cdn.example.com/app/',
      site: 'https://example.com',
    })
    expect(protoRelCtx.url).toBe('https://example.com/about/')
    expect(protoRelCtx.rootPrefix).toBe('../')

    const subpathCtx = buildRoutePageContext({
      route,
      explicitBase: '/sub/',
      site: 'https://example.com/sub',
    })
    expect(subpathCtx.url).toBe('https://example.com/sub/about/')
    expect(subpathCtx.rootPrefix).toBe('/sub/')

    expect(
      resolveRouteExplicitBase('https://cdn.example.com/app/', {
        command: 'serve',
        base: '/app/',
      }),
    ).toBe('/app/')
    expect(
      resolveRouteExplicitBase('https://cdn.example.com/app/', {
        command: 'build',
        base: 'https://cdn.example.com/app/',
      }),
    ).toBeNull()
  })

  it('matches content extensions by longest suffix, rejects [param] filenames, and refreshes dev cache on asset add', async () => {
    const mdExt: ContentExtension = {
      name: 'md',
      extensions: ['.md'],
      transformPage: async () => ({ html: '<p>md</p>' }),
    }
    const docMdExt: ContentExtension = {
      name: 'doc-md',
      extensions: ['.doc.md'],
      transformPage: async () => ({ html: '<p>doc</p>' }),
    }
    const extMap = buildExtensionMap([mdExt, docMdExt])
    expect(findContentExtension('/a/guide.doc.md', extMap)?.handler.name).toBe('doc-md')

    const root = createTempProject({
      'src/pages/[slug].md': '# Dynamic',
    })
    let caught: unknown
    try {
      await scanPages(root, 'src/pages', false, undefined, undefined, [mdExt])
    } catch (err) {
      caught = err
    }
    expect(caught).toBeInstanceOf(VueStaticCompileError)
    expect((caught as VueStaticCompileError).diagnostic.code).toBe('INVALID_ROUTE_SEGMENT')

    const session = createSiteCompileSession({
      virtualPrefix: '\0vue-static:',
      devPrefix: '/__vue-static/',
      vendorPrefix: 'assets/js/vendor/',
    })
    session.cachedPages.set('index.html', {
      route: {
        entryFile: path.join(root, 'src/pages/index.md'),
        htmlFileName: 'index.html',
        pagePrefix: 'index',
        routePath: '/',
        layouts: [],
      },
      result: { html: '', styles: [], scripts: [], npmImports: [], usedFiles: [] },
    })
    const events: unknown[] = []
    handleDevFileAdded({
      changedFile: path.join(root, 'src/pages/hero.png'),
      pagesRoot: path.join(root, 'src/pages'),
      session,
      server: {
        moduleGraph: { idToModuleMap: new Map(), invalidateModule() {} },
        ws: { send: (e: unknown) => events.push(e) },
      } as unknown as Parameters<typeof handleDevFileAdded>[0]['server'],
      extensions: [mdExt],
    })
    expect(session.cachedPages.size).toBe(0)
    expect(events).toEqual([{ type: 'full-reload' }])
  })
})
