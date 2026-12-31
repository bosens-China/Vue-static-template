import { createHighlighter, type Highlighter, type ShikiTransformer } from 'shiki'

const DEFAULT_LIGHT_THEME = 'github-light'
const DEFAULT_DARK_THEME = 'github-dark'
const DEFAULT_FG_KEY = '#24292e|#e1e4e8||'

const GITHUB_DUAL_CLASS_MAP: Record<string, string> = {
  '#d73a49|#f97583||': 'sh-1',
  '#6f42c1|#b392f0||': 'sh-2',
  '#005cc5|#79b8ff||': 'sh-3',
  '#032f62|#9ecbff||': 'sh-4',
  '#22863a|#85e89d||': 'sh-5',
  '#e36209|#ffab70||': 'sh-6',
  '#6a737d|#6a737d||': 'sh-7',
  '#b31d28|#fdaeb7|italic|': 'sh-8',
  '#032f62|#dbedff||': 'sh-9',
  '#22863a|#85e89d||bold': 'sh-a',
  '#b31d28|#fdaeb7||': 'sh-b',
  '#005cc5|#79b8ff||bold': 'sh-c',
  '#24292e|#e1e4e8|italic|': 'sh-d',
  '#24292e|#e1e4e8||bold': 'sh-e',
  '#6a737d|#6a737d|italic|': 'sh-f',
}

const KNOWN_SHIKI_PROPS = new Set([
  '--shiki-light',
  '--shiki-dark',
  '--shiki-light-font-style',
  '--shiki-dark-font-style',
  '--shiki-light-font-weight',
  '--shiki-dark-font-weight',
])

function resolveCompactTokenStyle(styleStr: string): 'default' | string | null {
  const decls = new Map<string, string>()
  for (const part of styleStr.split(';')) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const idx = trimmed.indexOf(':')
    if (idx === -1) return null
    const prop = trimmed.slice(0, idx).trim().toLowerCase()
    const val = trimmed
      .slice(idx + 1)
      .trim()
      .toLowerCase()
    if (!KNOWN_SHIKI_PROPS.has(prop)) return null
    decls.set(prop, val)
  }

  const light = decls.get('--shiki-light')
  const dark = decls.get('--shiki-dark')
  if (!light || !dark) return null

  const lightStyle = decls.get('--shiki-light-font-style') ?? ''
  const darkStyle = decls.get('--shiki-dark-font-style') ?? ''
  if (lightStyle !== darkStyle) return null

  const lightWeight = decls.get('--shiki-light-font-weight') ?? ''
  const darkWeight = decls.get('--shiki-dark-font-weight') ?? ''
  if (lightWeight !== darkWeight) return null

  const key = `${light}|${dark}|${lightStyle}|${lightWeight}`
  if (key === DEFAULT_FG_KEY) return 'default'
  return GITHUB_DUAL_CLASS_MAP[key] ?? null
}

const COMPACT_GITHUB_TRANSFORMER: ShikiTransformer = {
  name: 'compact-github-classes',
  pre(node) {
    node.properties.class = 'shiki'
    delete node.properties.style
  },
  code(node) {
    const flatChildren: typeof node.children = []
    for (const child of node.children) {
      if (child.type === 'element' && child.tagName === 'span') {
        for (const token of child.children) {
          if (
            token.type === 'element' &&
            token.tagName === 'span' &&
            typeof token.properties?.style === 'string'
          ) {
            const mapped = resolveCompactTokenStyle(token.properties.style)
            if (mapped === 'default') {
              flatChildren.push(...token.children)
              continue
            }
            if (mapped) {
              token.properties.class = mapped
              delete token.properties.style
            }
          }
          flatChildren.push(token)
        }
      } else {
        flatChildren.push(child)
      }
    }
    node.children = flatChildren
  },
}

const PRELOADED_LANGS = [
  'vue',
  'html',
  'css',
  'ts',
  'tsx',
  'js',
  'jsx',
  'json',
  'bash',
  'sh',
  'markdown',
  'md',
  'yaml',
  'diff',
] as const

const LANG_ALIASES: Record<string, string> = {
  typescript: 'ts',
  javascript: 'js',
  shell: 'sh',
  zsh: 'sh',
  yml: 'yaml',
  txt: 'text',
  plaintext: 'text',
  plain: 'text',
  tree: 'text',
  '': 'text',
}

const PRELOADED_LANG_SET = new Set<string>(PRELOADED_LANGS)

export interface HighlightOptions {
  lang?: string
  lightTheme?: string
  darkTheme?: string
}

let highlighterPromise: Promise<Highlighter> | null = null

function getHighlighter(): Promise<Highlighter> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighter({
      themes: [DEFAULT_LIGHT_THEME, DEFAULT_DARK_THEME],
      langs: [...PRELOADED_LANGS],
    }).catch((err) => {
      highlighterPromise = null
      throw err
    })
  }
  return highlighterPromise
}

function normalizeLang(rawLang?: string): string {
  const cleaned = (rawLang ?? '').trim().toLowerCase()
  const mapped = LANG_ALIASES[cleaned] ?? cleaned
  if (mapped === 'text' || PRELOADED_LANG_SET.has(mapped)) {
    return mapped
  }
  return 'text'
}

export async function highlightCode(
  code: string,
  options?: string | HighlightOptions,
): Promise<string> {
  const opts: HighlightOptions = typeof options === 'string' ? { lang: options } : (options ?? {})
  const lang = normalizeLang(opts.lang)
  const lightTheme = opts.lightTheme ?? DEFAULT_LIGHT_THEME
  const darkTheme = opts.darkTheme ?? DEFAULT_DARK_THEME

  const highlighter = await getHighlighter()
  const loadedThemes = new Set<string>(highlighter.getLoadedThemes())
  if (!loadedThemes.has(lightTheme)) {
    await highlighter.loadTheme(lightTheme as Parameters<Highlighter['loadTheme']>[0])
  }
  if (!loadedThemes.has(darkTheme) && darkTheme !== lightTheme) {
    await highlighter.loadTheme(darkTheme as Parameters<Highlighter['loadTheme']>[0])
  }

  const useCompactClasses = lightTheme === DEFAULT_LIGHT_THEME && darkTheme === DEFAULT_DARK_THEME

  return highlighter.codeToHtml(code, {
    lang,
    themes: {
      light: lightTheme,
      dark: darkTheme,
    },
    defaultColor: false,
    transformers: useCompactClasses ? [COMPACT_GITHUB_TRANSFORMER] : [],
  })
}
