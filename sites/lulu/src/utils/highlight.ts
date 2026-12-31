import { createHighlighter, type Highlighter } from 'shiki'

const DEFAULT_LIGHT_THEME = 'github-light'
const DEFAULT_DARK_THEME = 'github-dark'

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

const DEFAULT_TOKEN_STYLE = '--shiki-light:#24292e;--shiki-dark:#e1e4e8'

const SHIKI_STYLE_TO_CLASS: ReadonlyMap<string, string> = new Map([
  ['--shiki-light:#032f62;--shiki-dark:#9ecbff', 'sh-1'],
  ['--shiki-light:#005cc5;--shiki-dark:#79b8ff', 'sh-2'],
  ['--shiki-light:#6f42c1;--shiki-dark:#b392f0', 'sh-3'],
  ['--shiki-light:#22863a;--shiki-dark:#85e89d', 'sh-4'],
  ['--shiki-light:#d73a49;--shiki-dark:#f97583', 'sh-5'],
  ['--shiki-light:#e36209;--shiki-dark:#ffab70', 'sh-6'],
  ['--shiki-light:#6a737d;--shiki-dark:#6a737d', 'sh-7'],
  ['--shiki-light:#032f62;--shiki-dark:#dbedff', 'sh-8'],
  [
    '--shiki-light:#b31d28;--shiki-light-font-style:italic;--shiki-dark:#fdaeb7;--shiki-dark-font-style:italic',
    'sh-9',
  ],
  ['--shiki-light:#b31d28;--shiki-dark:#fdaeb7', 'sh-10'],
  [
    '--shiki-light:#24292e;--shiki-light-font-weight:bold;--shiki-dark:#e1e4e8;--shiki-dark-font-weight:bold',
    'sh-11',
  ],
  [
    '--shiki-light:#24292e;--shiki-light-font-style:italic;--shiki-dark:#e1e4e8;--shiki-dark-font-style:italic',
    'sh-12',
  ],
])

const DEFAULT_PRE_OPEN_RE =
  /^<pre class="shiki shiki-themes github-light github-dark" style="--shiki-light:#24292e;--shiki-dark:#e1e4e8;--shiki-light-bg:#fff;--shiki-dark-bg:#24292e"/i

const TOKEN_SPAN_RE = /<span style="([^"]+)">([^<]*)<\/span>/g

function compactShikiHtml(html: string, isDefaultThemes: boolean): string {
  let out = isDefaultThemes ? html.replace(DEFAULT_PRE_OPEN_RE, '<pre class="shiki"') : html
  out = out.replace(TOKEN_SPAN_RE, (match, rawStyle: string, content: string) => {
    const normalized = rawStyle.toLowerCase().replace(/\s+/g, '').replace(/;+$/, '')
    if (isDefaultThemes && normalized === DEFAULT_TOKEN_STYLE) {
      return content
    }
    const cls = SHIKI_STYLE_TO_CLASS.get(normalized)
    if (cls) {
      return `<span class="${cls}">${content}</span>`
    }
    return match
  })
  return out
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

  const rawHtml = highlighter.codeToHtml(code, {
    lang,
    themes: {
      light: lightTheme,
      dark: darkTheme,
    },
    defaultColor: false,
  })
  const isDefaultThemes = lightTheme === DEFAULT_LIGHT_THEME && darkTheme === DEFAULT_DARK_THEME
  return compactShikiHtml(rawHtml, isDefaultThemes)
}
