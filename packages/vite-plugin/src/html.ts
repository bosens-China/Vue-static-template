import type { PageMeta } from '@vue-static-template/core'

const VUE_STATIC_SCRIPT_RE =
  /<script\b(?=[^>]*\btype\s*=\s*["']vue-static["'])[^>]*>[\s\S]*?<\/script>\s*/gi
const OUTLET_COMMENT_RE = /<!--\s*(?:vue-static-outlet|app-html)\s*-->/i
const EMPTY_APP_DIV_RE = /<div\b[^>]*\bid\s*=\s*["']app["'][^>]*>\s*<\/div>/i
const HTML_TAG_RE = /<html\b([^>]*)>/i
const LANG_ATTR_RE = /\blang\s*=\s*["'][^"']*["']/i
const TITLE_TAG_RE = /<title\b[^>]*>[\s\S]*?<\/title>/i
const HEAD_SECTION_RE = /<head\b[^>]*>[\s\S]*?<\/head>/i
const LINK_TAG_RE = /<link\b[^>]*>/gi
const HREF_ATTR_RE = /(\bhref\s*=\s*)(["'])([^"']*)\2/i

export const TRANSITIONS_CSS = `@view-transition {
  navigation: auto;
}

::view-transition-old(root),
::view-transition-new(root) {
  animation-duration: 120ms;
}
`

export const SPECULATION_RULES_SCRIPT = `<script type="speculationrules">
  {
    "prefetch": [
      {
        "where": { "selector_matches": "a[data-prefetch=\\"eager\\"]" },
        "eagerness": "eager"
      }
    ],
    "prerender": [
      {
        "where": {
          "and": [
            { "href_matches": "/*" },
            { "not": { "href_matches": "/*.txt" } },
            { "not": { "href_matches": "/*.md" } },
            { "not": { "href_matches": "/*.json" } },
            { "not": { "href_matches": "/*.xml" } },
            { "not": { "href_matches": "/*.pdf" } },
            { "not": { "href_matches": "/*.zip" } },
            { "not": { "selector_matches": "[data-no-prerender], [download], [target]" } }
          ]
        },
        "eagerness": "moderate"
      },
      {
        "where": { "selector_matches": "a[data-prerender=\\"eager\\"]" },
        "eagerness": "eager"
      }
    ]
  }
</script>`

function escapeHtmlText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function escapeHtmlAttr(value: string): string {
  return escapeHtmlText(value).replace(/"/g, '&quot;')
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function upsertMetaTag(
  html: string,
  attrName: 'name' | 'property',
  key: string,
  value: string,
): string {
  const tag = `<meta ${attrName}="${escapeHtmlAttr(key)}" content="${escapeHtmlAttr(value)}" />`
  const existingRe = new RegExp(
    `<meta\\b[^>]*\\b${attrName}\\s*=\\s*["']${escapeRegExp(key)}["'][^>]*>`,
    'i',
  )
  if (existingRe.test(html)) {
    return html.replace(existingRe, () => tag)
  }
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, () => `  ${tag}\n</head>`)
  }
  return `${tag}\n${html}`
}

export function applyPageMeta(shellHtml: string, meta?: PageMeta): string {
  if (!meta) {
    return shellHtml
  }

  let html = shellHtml

  if (meta.lang) {
    const escapedLang = escapeHtmlAttr(meta.lang)
    html = html.replace(HTML_TAG_RE, (full, attrs: string) => {
      if (LANG_ATTR_RE.test(attrs)) {
        return `<html${attrs.replace(LANG_ATTR_RE, () => `lang="${escapedLang}"`)}>`
      }
      return `<html${attrs} lang="${escapedLang}">`
    })
  }

  if (meta.title) {
    const titleTag = `<title>${escapeHtmlText(meta.title)}</title>`
    if (TITLE_TAG_RE.test(html)) {
      html = html.replace(TITLE_TAG_RE, () => titleTag)
    } else if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, () => `  ${titleTag}\n</head>`)
    } else {
      html = `${titleTag}\n${html}`
    }
  }

  if (meta.description) {
    html = upsertMetaTag(html, 'name', 'description', meta.description)
  }

  if (meta.meta) {
    for (const [key, value] of Object.entries(meta.meta)) {
      const attrName = key.startsWith('og:') || key.startsWith('article:') ? 'property' : 'name'
      html = upsertMetaTag(html, attrName, key, value)
    }
  }

  return html
}

export interface InjectHtmlParams {
  bodyHtml: string
  styleHrefs: string[]
  modulePreloadHrefs?: string[]
  scriptSrcs: string[]
  speculationRules?: boolean
  meta?: PageMeta
  resolveHeadHref?: (assetPath: string) => string
}

function isRewritableShellHref(href: string): boolean {
  if (!href || href.startsWith('#') || href.startsWith('//')) {
    return false
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(href)) {
    return false
  }
  return href.startsWith('./') || href.startsWith('/')
}

function rebaseShellHeadLinks(
  html: string,
  resolveHeadHref: (assetPath: string) => string,
): string {
  const headMatch = HEAD_SECTION_RE.exec(html)
  if (!headMatch) {
    return html
  }
  const originalHead = headMatch[0]
  const rewrittenHead = originalHead.replace(LINK_TAG_RE, (tag) =>
    tag.replace(HREF_ATTR_RE, (full, prefix: string, quote: string, href: string) => {
      if (!isRewritableShellHref(href)) {
        return full
      }
      const cleanPath = href.replace(/^(?:\.\/|\/)+/, '')
      if (!cleanPath) {
        return full
      }
      return `${prefix}${quote}${escapeHtmlAttr(resolveHeadHref(cleanPath))}${quote}`
    }),
  )
  if (rewrittenHead === originalHead) {
    return html
  }
  return `${html.slice(0, headMatch.index)}${rewrittenHead}${html.slice(headMatch.index + originalHead.length)}`
}

export function stripVueStaticScript(html: string): string {
  return html.replace(VUE_STATIC_SCRIPT_RE, '')
}

export function injectIntoHtmlShell(shellHtml: string, params: InjectHtmlParams): string {
  let html = applyPageMeta(stripVueStaticScript(shellHtml), params.meta)
  if (params.resolveHeadHref) {
    html = rebaseShellHeadLinks(html, params.resolveHeadHref)
  }

  const styleTags = params.styleHrefs
    .filter((href, idx, arr) => href.length > 0 && arr.indexOf(href) === idx)
    .map((href) => `  <link rel="stylesheet" href="${href}" />`)
    .join('\n')

  const modulePreloadTags = (params.modulePreloadHrefs ?? [])
    .filter((href, idx, arr) => href.length > 0 && arr.indexOf(href) === idx)
    .map((href) => `  <link rel="modulepreload" href="${href}" />`)
    .join('\n')

  const headAdditions: string[] = []
  if (styleTags.length > 0) {
    headAdditions.push(styleTags)
  }
  if (modulePreloadTags.length > 0) {
    headAdditions.push(modulePreloadTags)
  }
  if (
    params.speculationRules &&
    !/<script\b[^>]*\btype\s*=\s*["']speculationrules["']/i.test(html)
  ) {
    headAdditions.push(
      SPECULATION_RULES_SCRIPT.split('\n')
        .map((line) => `  ${line}`)
        .join('\n'),
    )
  }

  if (headAdditions.length > 0) {
    const headBlock = headAdditions.join('\n')
    if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, () => `${headBlock}\n</head>`)
    } else {
      html = `${headBlock}\n${html}`
    }
  }

  const trimmedBody = params.bodyHtml.trim()
  if (OUTLET_COMMENT_RE.test(html)) {
    html = html.replace(OUTLET_COMMENT_RE, () => trimmedBody)
  } else if (EMPTY_APP_DIV_RE.test(html)) {
    html = html.replace(EMPTY_APP_DIV_RE, (match) =>
      match.replace(/<\/div>$/i, () => `\n${trimmedBody}\n</div>`),
    )
  } else if (/<\/body>/i.test(html)) {
    html = html.replace(/<\/body>/i, () => `${trimmedBody}\n</body>`)
  } else {
    html = `${html}\n${trimmedBody}`
  }

  const scriptTags = params.scriptSrcs
    .filter((src, idx, arr) => src.length > 0 && arr.indexOf(src) === idx)
    .map((src) => `  <script type="module" src="${src}"></script>`)
    .join('\n')

  if (scriptTags.length > 0) {
    if (/<\/body>/i.test(html)) {
      html = html.replace(/<\/body>/i, () => `${scriptTags}\n</body>`)
    } else {
      html = `${html}\n${scriptTags}`
    }
  }

  return html
}

export function createFallbackHtmlShell(title = 'Vue Static App'): string {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtmlText(title)}</title>
  </head>
  <body>
  </body>
</html>
`
}
