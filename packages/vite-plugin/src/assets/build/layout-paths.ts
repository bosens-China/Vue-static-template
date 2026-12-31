export const DEFAULT_ASSETS_DIR = 'assets'

const DEFAULT_ASSETS_PREFIX = `${DEFAULT_ASSETS_DIR}/`
const REACTIVITY_FILE_RE = /^reactivity(?:-[^/]+)?\.js$/
const DOM_FILE_RE = /^dom(?:-[^/]+)?\.js$/

export interface LayoutAssetPaths {
  /** Normalized `build.assetsDir` without leading/trailing slashes (e.g. `'assets'`, `'lulu/assets'`). */
  readonly assetsDir: string
  /** `${assetsDir}/` */
  readonly assetsPrefix: string
  /** `${assetsDir}/css` */
  readonly cssDir: string
  /** `${assetsDir}/css/` */
  readonly cssPrefix: string
  /** `${assetsDir}/css/pages/` */
  readonly cssPagesPrefix: string
  /** `${assetsDir}/css/shared/` */
  readonly cssSharedPrefix: string
  /** `${assetsDir}/css/components/` */
  readonly cssComponentsPrefix: string
  /** `${assetsDir}/css/style.css` */
  readonly styleCssFile: string
  /** `${assetsDir}/css/common.css` */
  readonly commonCssFile: string
  /** `${assetsDir}/css/uno.css` */
  readonly unoCssFile: string
  /** `${assetsDir}/css/transitions.css` */
  readonly transitionsCssFile: string
  /** `${assetsDir}/js` */
  readonly jsDir: string
  /** `${assetsDir}/js/` */
  readonly jsPrefix: string
  /** `${assetsDir}/js/pages/` */
  readonly jsPagesPrefix: string
  /** `${assetsDir}/js/components/` */
  readonly jsComponentsPrefix: string
  /** `${assetsDir}/js/composables/` */
  readonly jsComposablesPrefix: string
  /** `${assetsDir}/js/utils/` */
  readonly jsUtilsPrefix: string
  /** `${assetsDir}/js/chunks/` */
  readonly jsChunksPrefix: string
  /** `${assetsDir}/js/vendor` */
  readonly vendorJsDir: string
  /** `${assetsDir}/js/vendor/` */
  readonly vendorJsPrefix: string
  /** `${assetsDir}/images/` */
  readonly imagesPrefix: string
  /** `${assetsDir}/fonts/` */
  readonly fontsPrefix: string
  /** Business JS chunk prefixes (`pages`, `components`, `composables`, `utils`, `chunks`). */
  readonly businessJsPrefixes: readonly string[]
  /** Authored JS chunk prefixes (`pages`, `components`, `composables`, `utils`). */
  readonly authoredJsPrefixes: readonly string[]
  /** Page-data JS chunk prefixes (`pages`, `composables`, `utils`). */
  readonly pageDataJsPrefixes: readonly string[]
  /** Map a core logical path (`assets/...`) to the configured `assetsDir` (`<assetsDir>/...`). */
  toOutputPath(logicalPath: string): string
  /** Map a core logical chunk name (`assets/js/...`, no `.js`) to `<assetsDir>/js/...`. */
  toOutputChunkName(logicalName: string): string
  /** Test whether an emitted chunk key is a business JS chunk under `<assetsDir>/js/`. */
  isBusinessJsChunk(fileName: string): boolean
  /** Test whether an emitted chunk key is the reactivity vendor chunk. */
  isReactivityVendorChunk(fileName: string): boolean
  /** Test whether an emitted chunk key is the DOM runtime vendor chunk. */
  isDomVendorChunk(fileName: string): boolean
}

/**
 * Normalize Vite's `build.assetsDir`: convert backslashes, trim leading `./` or `/`,
 * strip trailing `/`, collapse duplicate slashes, and fall back to `'assets'` when empty.
 */
export function normalizeAssetsDir(raw?: string): string {
  if (typeof raw !== 'string') return DEFAULT_ASSETS_DIR
  const normalized = raw
    .trim()
    .replace(/\\/g, '/')
    .replace(/\/{2,}/g, '/')
    .replace(/^(?:\.\/|\/)+/, '')
    .replace(/\/+$/, '')
  return normalized && normalized !== '.' ? normalized : DEFAULT_ASSETS_DIR
}

const layoutPathsCache = new Map<string, LayoutAssetPaths>()

/** Return a cached, single-source-of-truth set of Layout A paths for `build.assetsDir`. */
export function createLayoutAssetPaths(rawAssetsDir?: string): LayoutAssetPaths {
  const assetsDir = normalizeAssetsDir(rawAssetsDir)
  const cached = layoutPathsCache.get(assetsDir)
  if (cached) return cached

  const assetsPrefix = `${assetsDir}/`
  const cssDir = `${assetsPrefix}css`
  const cssPrefix = `${cssDir}/`
  const cssPagesPrefix = `${cssPrefix}pages/`
  const cssSharedPrefix = `${cssPrefix}shared/`
  const cssComponentsPrefix = `${cssPrefix}components/`
  const jsDir = `${assetsPrefix}js`
  const jsPrefix = `${jsDir}/`
  const jsPagesPrefix = `${jsPrefix}pages/`
  const jsComponentsPrefix = `${jsPrefix}components/`
  const jsComposablesPrefix = `${jsPrefix}composables/`
  const jsUtilsPrefix = `${jsPrefix}utils/`
  const jsChunksPrefix = `${jsPrefix}chunks/`
  const vendorJsDir = `${jsPrefix}vendor`
  const vendorJsPrefix = `${vendorJsDir}/`
  const imagesPrefix = `${assetsPrefix}images/`
  const fontsPrefix = `${assetsPrefix}fonts/`
  const businessJsPrefixes: readonly string[] = [
    jsPagesPrefix,
    jsComponentsPrefix,
    jsComposablesPrefix,
    jsUtilsPrefix,
    jsChunksPrefix,
  ]
  const authoredJsPrefixes: readonly string[] = [
    jsPagesPrefix,
    jsComponentsPrefix,
    jsComposablesPrefix,
    jsUtilsPrefix,
  ]
  const pageDataJsPrefixes: readonly string[] = [jsPagesPrefix, jsComposablesPrefix, jsUtilsPrefix]

  const mapLogical = (logical: string): string => {
    if (assetsDir === DEFAULT_ASSETS_DIR) return logical
    return logical.startsWith(DEFAULT_ASSETS_PREFIX)
      ? `${assetsPrefix}${logical.slice(DEFAULT_ASSETS_PREFIX.length)}`
      : logical
  }

  const paths: LayoutAssetPaths = {
    assetsDir,
    assetsPrefix,
    cssDir,
    cssPrefix,
    cssPagesPrefix,
    cssSharedPrefix,
    cssComponentsPrefix,
    styleCssFile: `${cssPrefix}style.css`,
    commonCssFile: `${cssPrefix}common.css`,
    unoCssFile: `${cssPrefix}uno.css`,
    transitionsCssFile: `${cssPrefix}transitions.css`,
    jsDir,
    jsPrefix,
    jsPagesPrefix,
    jsComponentsPrefix,
    jsComposablesPrefix,
    jsUtilsPrefix,
    jsChunksPrefix,
    vendorJsDir,
    vendorJsPrefix,
    imagesPrefix,
    fontsPrefix,
    businessJsPrefixes,
    authoredJsPrefixes,
    pageDataJsPrefixes,
    toOutputPath: mapLogical,
    toOutputChunkName: mapLogical,
    isBusinessJsChunk(fileName: string): boolean {
      const normalized = fileName.replace(/\\/g, '/')
      return businessJsPrefixes.some((prefix) => normalized.startsWith(prefix))
    },
    isReactivityVendorChunk(fileName: string): boolean {
      const normalized = fileName.replace(/\\/g, '/')
      if (!normalized.startsWith(vendorJsPrefix)) return false
      return REACTIVITY_FILE_RE.test(normalized.slice(vendorJsPrefix.length))
    },
    isDomVendorChunk(fileName: string): boolean {
      const normalized = fileName.replace(/\\/g, '/')
      if (!normalized.startsWith(vendorJsPrefix)) return false
      return DOM_FILE_RE.test(normalized.slice(vendorJsPrefix.length))
    },
  }

  if (layoutPathsCache.size > 128) layoutPathsCache.clear()
  layoutPathsCache.set(assetsDir, paths)
  return paths
}

export const DEFAULT_LAYOUT_PATHS: LayoutAssetPaths = createLayoutAssetPaths(DEFAULT_ASSETS_DIR)
