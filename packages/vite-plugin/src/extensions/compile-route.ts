import path from 'node:path'
import {
  VueStaticCompileError,
  compilePage,
  type CompilePageResult,
  type StaticDataResolver,
} from '@vue-static-template/core'
import type { ResolvedConfig, ViteDevServer } from 'vite'
import type { HmrStagingContext } from '../assets/helpers/dev-css.js'
import { viteCompilerRuntime, type SiteCompileSession } from '../assets/helpers/site-session.js'
import { checkViteRouteRequiredProps } from '../assets/report/entry-props.js'
import { computeRootPrefix } from '../pages.js'
import {
  applySiteMetaDefaults,
  buildRoutePageContext,
  resolveRouteExplicitBase,
} from '../routing/seo.js'
import type { CachedPageCompilation, PageRoute, VueStaticPluginOptions } from '../types.js'
import { buildExtensionMap, findContentExtension } from './index.js'

export async function compileViteRoute(params: {
  route: PageRoute
  staging?: HmrStagingContext
  resolvedConfig: ResolvedConfig
  resolver: StaticDataResolver
  options: VueStaticPluginOptions
  pagesDirOption: string
  cleanUrls: boolean
  explicitBase: string | null
  indexRoutes?: ReadonlySet<string>
  session: SiteCompileSession
  devServer?: ViteDevServer
}): Promise<CachedPageCompilation> {
  const {
    route,
    staging,
    resolvedConfig,
    resolver,
    options,
    pagesDirOption,
    cleanUrls,
    explicitBase,
    indexRoutes,
    session,
    devServer,
  } = params
  const extMap = buildExtensionMap(options.extensions)
  const contentMatch = findContentExtension(route.entryFile, extMap)
  const routeBase = resolveRouteExplicitBase(explicitBase, resolvedConfig)
  const rootPrefix = computeRootPrefix(route.htmlFileName, routeBase)
  const pagesRoot = path.isAbsolute(pagesDirOption)
    ? pagesDirOption
    : path.resolve(resolvedConfig.root, pagesDirOption)

  let entryWarnings: NonNullable<CompilePageResult['warnings']> = []
  let result: CompilePageResult
  let recordedRoute = route

  if (!contentMatch) {
    entryWarnings = checkViteRouteRequiredProps({
      route,
      resolvedConfig,
      resolver,
      strictProps: options.strictProps,
      pluginOptions: options,
      emittedWarnings: session.emittedWarnings,
      requiredPropsCache: session.requiredPropsCache,
    })
  }

  try {
    if (contentMatch) {
      const source = resolver.readFile(route.entryFile)
      const transformed = await contentMatch.handler.transformPage({
        filePath: route.entryFile,
        source,
        root: resolvedConfig.root,
        pagesRoot,
        routePath: route.routePath,
        htmlFileName: route.htmlFileName,
        rootPrefix,
        cleanUrls,
        explicitBase: routeBase,
        resolveAssetUrl: resolver.resolveAssetUrl,
        resolveImport: resolver.resolveImport,
        ...(resolver.resolvePublicAsset ? { resolvePublicAsset: resolver.resolvePublicAsset } : {}),
        ...(resolver.resolveImageDimensions
          ? { resolveImageDimensions: resolver.resolveImageDimensions }
          : {}),
      })
      // `route` was scanned before later edits, so fields the transform omits come from the current source.
      const inspected = contentMatch.handler.inspectPage?.({
        filePath: route.entryFile,
        source,
        root: resolvedConfig.root,
        pagesRoot,
      })
      const effectiveMeta = applySiteMetaDefaults(transformed.meta ?? inspected?.meta, options)
      const usesLayout = (transformed.layout ?? inspected?.layout) !== false
      recordedRoute = {
        ...route,
        layouts: usesLayout ? (route.inheritedLayouts ?? route.layouts) : [],
      }
      const pageContext = buildRoutePageContext({
        route: recordedRoute,
        explicitBase: routeBase,
        site: options.site,
        frontmatter: transformed.frontmatter ?? inspected?.frontmatter,
        headings: transformed.headings,
        meta: effectiveMeta,
      })
      result = await compilePage({
        entryFile: route.entryFile,
        ...(transformed.sfc !== undefined
          ? { inlineSource: transformed.sfc }
          : { rawHtml: transformed.html }),
        resolver,
        format: false,
        layouts: recordedRoute.layouts,
        pagePrefix: route.pagePrefix,
        routePath: route.routePath,
        rootPrefix,
        cleanUrls,
        indexRoutes,
        metaOverride: effectiveMeta,
        pageContext,
        styleFileName: route.styleFileName,
        identityRegistry: staging
          ? staging.identityRegistry
          : (session.identityRegistry ?? undefined),
        compileCache: session.compileCache,
        runtime: viteCompilerRuntime,
      })
      if (transformed.usedFiles?.length) {
        const merged = new Set([...result.usedFiles, ...transformed.usedFiles])
        result.usedFiles = [...merged]
      }
      if (transformed.warnings?.length) {
        entryWarnings = transformed.warnings
      }
    } else {
      const pageMetaForContext = applySiteMetaDefaults(route.meta, options)
      const pageContext = buildRoutePageContext({
        route,
        explicitBase: routeBase,
        site: options.site,
        frontmatter: route.frontmatter,
        meta: pageMetaForContext,
      })
      result = await compilePage({
        entryFile: route.entryFile,
        props: route.props,
        resolver,
        format: false,
        layouts: route.layouts,
        pagePrefix: route.pagePrefix,
        routePath: route.routePath,
        rootPrefix,
        cleanUrls,
        indexRoutes,
        metaOverride: route.meta,
        transformMeta: (meta) => applySiteMetaDefaults(meta, options),
        pageContext,
        styleFileName: route.styleFileName,
        identityRegistry: staging
          ? staging.identityRegistry
          : (session.identityRegistry ?? undefined),
        compileCache: session.compileCache,
        runtime: viteCompilerRuntime,
      })
    }
  } catch (err) {
    if (err instanceof VueStaticCompileError) options.onDiagnostic?.(err.diagnostic)
    throw err
  }

  if (entryWarnings.length > 0) {
    result.warnings = [...entryWarnings, ...(result.warnings ?? [])]
  }

  return session.recordCompiledPage({
    compiled: { route: recordedRoute, result },
    resolvedConfig,
    devServer,
    targetPages: staging?.pages,
    pluginOptions: options,
  })
}
