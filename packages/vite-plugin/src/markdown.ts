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
const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/

export interface HighlightOptions {
  lang?: string
  lightTheme?: string
  darkTheme?: string
}

export interface MarkdownTocItem {
  id: string
  text: string
  depth: number
}

export interface RenderMarkdownResult {
  html: string
  frontmatter: Record<string, string>
  toc: MarkdownTocItem[]
}

interface ShikiHighlighterLike {
  getLoadedThemes(): string[]
  loadTheme(theme: unknown): Promise<void>
  codeToHtml(
    code: string,
    options: {
      lang: string
      themes: { light: string; dark: string }
      defaultColor: false
    },
  ): string
}

let highlighterPromise: Promise<ShikiHighlighterLike> | null = null

async function loadShiki(): Promise<{
  createHighlighter: (options: {
    themes: string[]
    langs: readonly string[]
  }) => Promise<ShikiHighlighterLike>
}> {
  try {
    return (await import('shiki')) as unknown as {
      createHighlighter: (options: {
        themes: string[]
        langs: readonly string[]
      }) => Promise<ShikiHighlighterLike>
    }
  } catch (err) {
    throw new Error(
      `Optional peer dependency "shiki" is required for highlightCode() / renderMarkdown(). Install it with \`pnpm add -D shiki\` (original error: ${err instanceof Error ? err.message : String(err)}).`,
    )
  }
}

async function loadMarked(): Promise<typeof import('marked')> {
  try {
    return await import('marked')
  } catch (err) {
    throw new Error(
      `Optional peer dependency "marked" is required for renderMarkdown(). Install it with \`pnpm add -D marked\` (original error: ${err instanceof Error ? err.message : String(err)}).`,
    )
  }
}

function getHighlighter(): Promise<ShikiHighlighterLike> {
  if (!highlighterPromise) {
    highlighterPromise = loadShiki()
      .then(({ createHighlighter }) =>
        createHighlighter({
          themes: [DEFAULT_LIGHT_THEME, DEFAULT_DARK_THEME],
          langs: [...PRELOADED_LANGS],
        }),
      )
      .catch((err) => {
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
    await highlighter.loadTheme(lightTheme)
  }
  if (!loadedThemes.has(darkTheme) && darkTheme !== lightTheme) {
    await highlighter.loadTheme(darkTheme)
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

function parseFrontmatter(source: string): {
  frontmatter: Record<string, string>
  body: string
} {
  const match = FRONTMATTER_RE.exec(source)
  if (!match) {
    return { frontmatter: {}, body: source }
  }

  const frontmatter: Record<string, string> = {}
  const block = match[1] ?? ''
  for (const line of block.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed.length === 0 || trimmed.startsWith('#')) {
      continue
    }
    const colonIdx = trimmed.indexOf(':')
    if (colonIdx <= 0) {
      continue
    }
    const key = trimmed.slice(0, colonIdx).trim()
    let value = trimmed.slice(colonIdx + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (key.length > 0) {
      frontmatter[key] = value
    }
  }

  return {
    frontmatter,
    body: source.slice(match[0].length),
  }
}

function createSlugger(): (text: string) => string {
  const counts = new Map<string, number>()
  let fallbackIndex = 0

  return (rawText: string): string => {
    const base = rawText
      .trim()
      .toLowerCase()
      .replace(/<[^>]+>/g, '')
      .replace(/[^\p{L}\p{N}\s_-]+/gu, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')

    const slugBase = base.length > 0 ? base : `section-${++fallbackIndex}`
    const seen = counts.get(slugBase) ?? 0
    counts.set(slugBase, seen + 1)
    return seen === 0 ? slugBase : `${slugBase}-${seen + 1}`
  }
}

export async function renderMarkdown(source: string): Promise<RenderMarkdownResult> {
  const { Marked } = await loadMarked()
  const { frontmatter, body } = parseFrontmatter(source)
  const toc: MarkdownTocItem[] = []
  const slugify = createSlugger()
  const highlightedBlocks = new Map<object, string>()

  const markedInstance = new Marked({
    gfm: true,
    breaks: false,
    async: true,
    walkTokens: async (token) => {
      if (token.type === 'code' && 'text' in token && typeof token.text === 'string') {
        const lang = 'lang' in token && typeof token.lang === 'string' ? token.lang : undefined
        const highlighted = await highlightCode(token.text, lang)
        highlightedBlocks.set(token, highlighted)
      }
    },
    renderer: {
      heading({ tokens, depth }) {
        const rendered = this.parser.parseInline(tokens)
        const plainText = rendered.replace(/<[^>]+>/g, '').trim()
        const id = slugify(plainText)
        if (depth === 2 || depth === 3) {
          toc.push({ id, text: plainText, depth })
        }
        return `<h${depth} id="${id}">${rendered}</h${depth}>\n`
      },
      code(token) {
        const cached = highlightedBlocks.get(token)
        if (cached) {
          return `${cached}\n`
        }
        return `<pre><code>${token.text}</code></pre>\n`
      },
    },
  })

  const html = await markedInstance.parse(body)
  return {
    html,
    frontmatter,
    toc,
  }
}
