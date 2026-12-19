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

  return highlighter.codeToHtml(code, {
    lang,
    themes: {
      light: lightTheme,
      dark: darkTheme,
    },
    defaultColor: false,
  })
}
