import type { ResolvedConfig } from 'vite'
import { describe, expect, it, vi } from 'vitest'
import type { PreparedBuildState } from '../../src/assets/build-bundle.js'
import {
  createSiteCompileSession,
  type DevModuleGraphLike,
} from '../../src/assets/helpers/site-session.js'
import type { CachedPageCompilation, PageRoute, StaticFileEntry } from '../../src/types.js'

function createMockConfig(command: 'build' | 'serve', warnSpy = vi.fn()): ResolvedConfig {
  return {
    command,
    root: '/workspace/site',
    logger: { warn: warnSpy },
  } as unknown as ResolvedConfig
}

function createCompiledPage(
  htmlFileName: string,
  opts: {
    scripts?: Array<{ fileName: string; code: string; sourceFile?: string }>
    styles?: Array<{ fileName: string; code: string; sourceFile?: string }>
    npmImports?: string[]
    warnings?: Array<{ code: string; message: string; file: string }>
  } = {},
): CachedPageCompilation {
  const route: PageRoute = {
    entryFile: `/workspace/site/src/pages/${htmlFileName.replace(/\.html$/, '.vue')}`,
    htmlFileName,
    routePath: htmlFileName === 'index.html' ? '/' : `/${htmlFileName.replace(/\.html$/, '')}`,
    pagePrefix: htmlFileName.replace(/\.html$/, ''),
    layouts: [],
  }
  return {
    route,
    result: {
      html: `<main>${htmlFileName}</main>`,
      styles: opts.styles ?? [],
      scripts: opts.scripts ?? [],
      npmImports: opts.npmImports ?? [],
      warnings: opts.warnings,
      usedFiles: [route.entryFile],
    },
  }
}

describe('P3-B: SiteCompileSession unified build/dev session state', () => {
  it('memoizes routes/staticFiles and resets all build state while preserving Map references', async () => {
    const session = createSiteCompileSession({
      virtualPrefix: '\0vue-static:',
      devPrefix: '/__vue-static/',
      vendorPrefix: 'assets/js/vendor/',
    })
    session.configure('/workspace/site')

    const vendorRef = session.knownVendorByPath
    const localModRef = session.localModuleNameByPath

    let routeLoads = 0
    let staticLoads = 0
    const mockRoute = createCompiledPage('index.html').route
    const mockStatic: StaticFileEntry = {
      fileName: 'llms.txt',
      urlPath: '/llms.txt',
      content: 'hello',
      contentType: 'text/plain; charset=utf-8',
    }

    const r1 = await session.getRoutes(async () => {
      routeLoads++
      return [mockRoute]
    })
    const r2 = await session.getRoutes(async () => {
      routeLoads++
      return []
    })
    expect(r1).toBe(r2)
    expect(routeLoads).toBe(1)

    const s1 = await session.getStaticFiles(async () => {
      staticLoads++
      return new Map([[mockStatic.urlPath, mockStatic]])
    })
    const s2 = await session.getStaticFiles(async () => {
      staticLoads++
      return new Map()
    })
    expect(s1).toBe(s2)
    expect(staticLoads).toBe(1)

    const firstId = session.identityRegistry!.resolve('/workspace/site/src/components/Card.vue')
    const secondId = session.identityRegistry!.resolve('/workspace/site/src/other/Card.vue')
    expect(firstId.kebabName).toBe('card')
    expect(secondId.kebabName).not.toBe('card')

    session.moduleCache.set('/workspace/site/src/data.ts', { version: 1 })
    session.knownVendorByPath.set('/node_modules/pkg/index.js', 'pkg')
    session.emittedWarnings.add('W1')

    const buildState: PreparedBuildState = {
      routes: [mockRoute],
      compiledList: [],
      sharedBatchScripts: new Map(),
      entryScripts: new Set(['assets/js/pages/index.js']),
      virtualScripts: new Map([['assets/js/pages/index.js', 'console.log(1)']]),
      allNpmImports: [],
      localModuleByFile: new Map(),
      localModuleNameByPath: new Map([['/workspace/site/src/utils/a.ts', 'assets/js/utils/a']]),
    }
    session.applyBuildState(buildState)

    expect(session.localModuleNameByPath).toBe(localModRef)
    expect(session.localModuleNameByPath.get('/workspace/site/src/utils/a.ts')).toBe(
      'assets/js/utils/a',
    )
    expect(session.loadVirtualScript('assets/js/pages/index.js', 'build')).toEqual({
      code: 'console.log(1)',
      moduleType: 'js',
    })
    expect(session.loadVirtualScript('assets/js/pages/missing.js', 'build')).toBeNull()

    session.resetForBuild()

    expect(session.knownVendorByPath).toBe(vendorRef)
    expect(session.localModuleNameByPath).toBe(localModRef)
    expect(session.knownVendorByPath.size).toBe(0)
    expect(session.localModuleNameByPath.size).toBe(0)
    expect(session.moduleCache.size).toBe(0)
    expect(session.cachedPages.size).toBe(0)
    expect(session.emittedWarnings.size).toBe(0)
    expect(session.buildState).toBeNull()

    // Identity registry was cleared: the second Card.vue can now claim the clean base name
    const freshId = session.identityRegistry!.resolve('/workspace/site/src/other/Card.vue')
    expect(freshId.kebabName).toBe('card')

    // Routes and static files are re-loaded after reset
    await session.getRoutes(async () => {
      routeLoads++
      return [mockRoute]
    })
    await session.getStaticFiles(async () => {
      staticLoads++
      return new Map()
    })
    expect(routeLoads).toBe(2)
    expect(staticLoads).toBe(2)
  })

  it('deduplicates warnings, resolves dev scripts/variants, and invalidates only plugin modules', () => {
    const warnSpy = vi.fn()
    const serveConfig = createMockConfig('serve', warnSpy)
    const session = createSiteCompileSession({
      virtualPrefix: '\0vue-static:',
      devPrefix: '/__vue-static/',
      vendorPrefix: 'assets/js/vendor/',
    })
    session.configure('/workspace/site')

    const pageA = createCompiledPage('index.html', {
      scripts: [
        {
          fileName: 'assets/js/pages/index.js',
          code: `import { initCard } from '../components/card.js'\ninitCard(document.body)`,
        },
        {
          fileName: 'assets/js/components/card.js',
          code: `export function initCard() { return 'v1' }`,
          sourceFile: '/workspace/site/src/components/Card.vue',
        },
      ],
      warnings: [{ code: 'W_TEST', message: 'sample warning', file: 'index.vue' }],
    })
    const pageB = createCompiledPage('about.html', {
      scripts: [
        {
          fileName: 'assets/js/pages/about.js',
          code: `import { initCard } from '../components/card.js'\ninitCard(document.body)`,
        },
        {
          fileName: 'assets/js/components/card.js',
          code: `export function initCard() { return 'v2' }`,
          sourceFile: '/workspace/site/src/components/Card.vue',
        },
      ],
      warnings: [{ code: 'W_TEST', message: 'sample warning', file: 'index.vue' }],
    })

    session.recordCompiledPage({ compiled: pageA, resolvedConfig: serveConfig })
    session.recordCompiledPage({ compiled: pageB, resolvedConfig: serveConfig })

    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(session.cachedPages.size).toBe(2)
    expect(session.loadVirtualScript('assets/js/pages/index.js', 'serve')).toContain('initCard')
    // Divergent dev component script variant was disambiguated for pageB
    const pageBCompScript = pageB.result.scripts.find((s) => s.fileName.includes('components/card'))
    expect(pageBCompScript?.fileName).not.toBe('assets/js/components/card.js')

    const invalidated: unknown[] = []
    const modVirtual = { id: '\0vue-static:assets/js/pages/index.js' }
    const modDev = { id: '/__vue-static/assets/css/uno.css' }
    const modOther = { id: '/workspace/site/src/main.ts' }
    const fakeServer: DevModuleGraphLike = {
      moduleGraph: {
        idToModuleMap: new Map([
          [modVirtual.id, modVirtual],
          [modDev.id, modDev],
          [modOther.id, modOther],
        ]) as unknown as DevModuleGraphLike['moduleGraph']['idToModuleMap'],
        invalidateModule: (mod) => {
          invalidated.push(mod)
        },
      },
    }

    session.invalidateDev(fakeServer)
    expect(session.cachedPages.size).toBe(0)
    expect(invalidated).toEqual([modVirtual, modDev])
  })
})
