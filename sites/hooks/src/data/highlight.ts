import { createHighlighter, type Highlighter, type ShikiTransformer } from 'shiki'

const LIGHT_THEME = 'github-light'
const DARK_THEME = 'github-dark'

const PRELOADED_LANGS = ['vue', 'html', 'css', 'ts', 'js', 'json', 'bash', 'sh'] as const

const LANG_ALIASES: Record<string, string> = {
  typescript: 'ts',
  javascript: 'js',
  shell: 'sh',
  zsh: 'sh',
  txt: 'text',
  plaintext: 'text',
  plain: 'text',
  '': 'text',
}

const PRELOADED_LANG_SET = new Set<string>(PRELOADED_LANGS)

const DEFAULT_TOKEN_KEY = '--shiki-light:#24292e;--shiki-dark:#e1e4e8'

const TOKEN_CLASS_MAP: Record<string, string> = {
  '--shiki-light:#d73a49;--shiki-dark:#f97583': 'sk-k',
  '--shiki-light:#6f42c1;--shiki-dark:#b392f0': 'sk-f',
  '--shiki-light:#005cc5;--shiki-dark:#79b8ff': 'sk-c',
  '--shiki-light:#e36209;--shiki-dark:#ffab70': 'sk-v',
  '--shiki-light:#032f62;--shiki-dark:#9ecbff': 'sk-s',
  '--shiki-light:#22863a;--shiki-dark:#85e89d': 'sk-t',
  '--shiki-light:#6a737d;--shiki-dark:#6a737d': 'sk-m',
  '--shiki-light:#b31d28;--shiki-light-font-style:italic;--shiki-dark:#fdaeb7;--shiki-dark-font-style:italic':
    'sk-i',
}

function normalizeStyleKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s*([:;])\s*/g, '$1')
    .replace(/;+$/, '')
}

const compactClassTransformer: ShikiTransformer = {
  name: 'hooks-compact-shiki-classes',
  pre(node) {
    node.properties.class = 'shiki'
    delete node.properties.style
  },
  line(node) {
    const nextChildren: typeof node.children = []
    for (const child of node.children) {
      if (child.type === 'element' && child.tagName === 'span') {
        const rawStyle = typeof child.properties?.style === 'string' ? child.properties.style : ''
        if (rawStyle) {
          const key = normalizeStyleKey(rawStyle)
          if (key === DEFAULT_TOKEN_KEY && Object.keys(child.properties ?? {}).length === 1) {
            nextChildren.push(...child.children)
            continue
          }
          const cls = TOKEN_CLASS_MAP[key]
          if (cls) {
            delete child.properties.style
            const existing =
              typeof child.properties.class === 'string' ? `${child.properties.class} ` : ''
            child.properties.class = `${existing}${cls}`
          }
        }
      }
      nextChildren.push(child)
    }
    node.children = nextChildren
  },
}

let highlighterPromise: Promise<Highlighter> | null = null

function getHighlighter(): Promise<Highlighter> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighter({
      themes: [LIGHT_THEME, DARK_THEME],
      langs: [...PRELOADED_LANGS],
    }).catch((error: unknown) => {
      highlighterPromise = null
      throw error
    })
  }
  return highlighterPromise
}

function normalizeLang(rawLang?: string): string {
  const cleaned = (rawLang ?? '').trim().toLowerCase()
  const mapped = LANG_ALIASES[cleaned] ?? cleaned
  if (mapped === 'text' || PRELOADED_LANG_SET.has(mapped)) return mapped
  return 'text'
}

export async function highlightCode(code: string, rawLang = 'ts'): Promise<string> {
  const lang = normalizeLang(rawLang)
  const highlighter = await getHighlighter()
  return highlighter.codeToHtml(code, {
    lang,
    themes: {
      light: LIGHT_THEME,
      dark: DARK_THEME,
    },
    defaultColor: false,
    transformers: [compactClassTransformer],
  })
}
