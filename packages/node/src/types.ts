import type {
  CompileDiagnostic,
  CompiledAsset,
  FormatOption,
  PageContext,
  PageMeta,
  StaticDataResolver,
} from '@vue-static-template/core'

export interface HtmlTagDescriptor {
  tag: string
  attrs?: Record<string, string | boolean | undefined>
  children?: string
  position?: 'prepend' | 'append'
}

export type HtmlInjectionItem = string | HtmlTagDescriptor

export interface HtmlSlotInjection {
  attrs?: Record<string, string | boolean | undefined>
  tags?: HtmlInjectionItem[]
  links?: Array<Record<string, string | boolean | undefined>>
  styles?: Array<string | { content: string; attrs?: Record<string, string | boolean | undefined> }>
  scripts?: Array<
    | string
    | {
        src?: string
        type?: string
        defer?: boolean
        async?: boolean
        content?: string
        attrs?: Record<string, string | boolean | undefined>
      }
  >
  metas?: Array<Record<string, string | boolean | undefined>>
}

export interface NodeResolverOptions {
  /** Base directory for resolving default `@/` aliases and root-relative paths. Defaults to `process.cwd()`. */
  rootDir?: string
  /** Custom path alias map (e.g. `{ '@': './src', '#ui': './components' }`). */
  alias?: Record<string, string>
  /** Default `rootPrefix` forwarded to `resolveAssetUrl` when `loadStaticData` is called outside `compileFile`. Defaults to `'./'`. */
  rootPrefix?: string
  /** Optional hook to resolve static assets (`import img from './logo.png'`, `?url`, `?inline`) to external URLs or custom data URIs. */
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl']
}

export interface HtmlShellInjectOptions {
  /** Rendered inner HTML body to inject into outlet / `#app` / `</body>`. */
  bodyHtml: string
  /** `<link rel="stylesheet">` hrefs appended to `<head>`. */
  styleHrefs?: string[]
  /** Inline CSS strings wrapped in `<style>` tags appended to `<head>`. */
  inlineStyles?: string[]
  /** `<link rel="modulepreload">` hrefs appended to `<head>`. */
  modulePreloadHrefs?: string[]
  /** `<script type="module">` srcs appended before `</body>`. */
  scriptSrcs?: string[]
  /** Page metadata (`lang`, `title`, `description`, `meta`). */
  meta?: PageMeta
  /** Fallback `<html lang>` when `meta.lang` is not set. */
  lang?: string
  /** Fallback `<title>` when `meta.title` is not set. */
  title?: string
  /** Attributes merged onto `<html>` (concatenates `class` if already present). */
  htmlAttrs?: Record<string, string | boolean | undefined>
  /** Attributes and tags/metas/links/styles/scripts injected into `<head>`. */
  head?: HtmlSlotInjection | HtmlInjectionItem[]
  /** Attributes and tags/scripts injected into `<body>`. */
  body?: HtmlSlotInjection | HtmlInjectionItem[]
}

export interface NodeCompileOptions {
  /** Base directory used by the default resolver, relative `entryFile`, and template paths. Defaults to `process.cwd()`. */
  rootDir?: string
  /** Static props passed into the entry `.vue` component. */
  props?: Record<string, unknown>
  /** Optional layout `.vue` files ordered outermost -> innermost. */
  layouts?: string[]
  /** Custom resolver. Defaults to `createNodeResolver({ rootDir, alias })`. */
  resolver?: StaticDataResolver
  /** Custom path aliases passed to the default Node.js resolver. */
  alias?: Record<string, string>
  /** Optional hook to resolve static assets (`import img from './logo.png'`, `?url`, `?inline`) to external URLs or custom data URIs when using the default resolver. */
  resolveAssetUrl?: StaticDataResolver['resolveAssetUrl']
  /** Output prefix for page CSS/JS asset file names (e.g. `'about'`). Defaults to `'index'`. */
  pagePrefix?: string
  /** Route path passed to layouts as `currentPath`. */
  routePath?: string
  /** Path prefix for asset URLs injected into HTML and `rootPrefix` prop. Defaults to `'./'`. */
  rootPrefix?: string
  /** Use clean directory-style URLs (`/about/` instead of `/about.html`) when resolving `href()`. */
  cleanUrls?: boolean
  /** Known directory index routes (e.g. `new Set(['/docs'])`) for `href()` resolution. */
  indexRoutes?: ReadonlySet<string>
  /** Partial page context merged into `usePage()` during compilation. */
  pageContext?: Partial<PageContext>
  /** Page metadata override merged on top of `definePageMeta()`. */
  metaOverride?: PageMeta
  /** Custom output CSS file name for the entry page. */
  styleFileName?: string
  /** Custom output JS file name for the entry page. */
  scriptFileName?: string
  /**
   * Optional HTML document template shell.
   * - Omit or `false`: return clean HTML fragment (no `<!doctype html>` wrapper).
   * - `true`: wrap with built-in HTML5 shell.
   * - String containing `<html` or `<!doctype`: use directly as raw HTML template.
   * - Any other string: load as a template file path resolved against `rootDir`.
   */
  template?: boolean | string
  /** Output key inside `files` for the assembled HTML document when `template` is enabled. Defaults to `'index.html'`. */
  htmlFileName?: string
  /** Inline all compiled CSS into `<head><style>` when `template` is enabled (and omit CSS files from `files`). Defaults to `false`. */
  inlineCss?: boolean
  /** Fallback `<html lang>` when `template` is enabled and `definePageMeta` does not set `lang`. */
  lang?: string
  /** Fallback `<title>` when `template` is enabled and `definePageMeta` does not set `title`. */
  title?: string
  /** Attributes merged onto `<html>` when `template` is enabled. */
  htmlAttrs?: Record<string, string | boolean | undefined>
  /** Custom `<head>` attributes and tags/metas/links/styles/scripts when `template` is enabled. */
  head?: HtmlSlotInjection | HtmlInjectionItem[]
  /** Custom `<body>` attributes and tags/scripts when `template` is enabled. */
  body?: HtmlSlotInjection | HtmlInjectionItem[]
  /** Optional mapper for bare npm specifiers in emitted JS (e.g. `(pkg) => \`https://esm.sh/\${pkg}\``). */
  resolveImport?: (specifier: string) => string
  /** Format output HTML/CSS/JS using the built-in formatter or a custom callback. Defaults to `true`. */
  format?: FormatOption
  /** Throw `VueStaticCompileError` (`MISSING_REQUIRED_PROP`) when required entry template props are missing. Defaults to `false` (emit warning). */
  strictProps?: boolean
  /** Optional callback invoked for compiler warnings (such as `[MISSING_REQUIRED_PROP]`). Defaults to `console.warn` for missing required props. */
  onWarn?: (message: string, diagnostic: CompileDiagnostic) => void
}

export interface NodeCompileSourceOptions extends NodeCompileOptions {
  /** Virtual file path for diagnostics and relative import resolution. Defaults to `<rootDir>/__inline__.vue`. */
  filePath?: string
}

export type CreateCompilerOptions = NodeCompileOptions

export interface NodeCompileResult {
  /** Assembled HTML document when `template` is enabled, otherwise the clean rendered HTML fragment. */
  html: string
  /** Clean rendered inner HTML fragment without document shell. */
  body: string
  /** Combined CSS across compiled components and entry template. */
  css: string
  /** Individual compiled CSS assets. */
  styles: CompiledAsset[]
  /** Individual compiled JS assets (with bare npm specifiers or `resolveImport`-mapped specifiers). */
  scripts: CompiledAsset[]
  /** Complete in-memory map of output relative file paths to file contents (zero disk writes). */
  files: Record<string, string>
  /** Unique bare npm package specifiers imported by browser scripts. */
  npmImports: string[]
  /** Source files read during compilation. */
  usedFiles: string[]
  /** Non-fatal compiler warnings (e.g. reactive prop passed to a pure static child component). */
  warnings?: CompileDiagnostic[]
  /** Resolved page metadata from `definePageMeta()` and `metaOverride`. */
  meta?: PageMeta
}

export interface NodeCompiler {
  compile(entryFile: string, overrides?: NodeCompileOptions): Promise<NodeCompileResult>
  compileSource(source: string, overrides?: NodeCompileSourceOptions): Promise<NodeCompileResult>
  clearCache(): void
}
