import { toKebabCase, toPascalCase } from '../../utils/html.js'

export const VALID_PAGE_CONTEXT_KEY_LIST = [
  'pathname',
  'route',
  'params',
  'rootPrefix',
  'base',
  'site',
  'url',
  'meta',
  'frontmatter',
  'headings',
  'locale',
  'locales',
  'defaultLocale',
  'alternates',
] as const

export const VALID_PAGE_CONTEXT_KEYS: ReadonlySet<string> = new Set(VALID_PAGE_CONTEXT_KEY_LIST)

export const PAGE_CONTEXT_ALIAS_SUGGESTIONS: Readonly<Record<string, string>> = {
  routePath: '`pathname` or `route`',
  path: '`pathname` or `route`',
}

export const ALLOWED_TEMPLATE_DIRECTIVES: ReadonlySet<string> = new Set([
  'bind',
  'on',
  'if',
  'else-if',
  'else',
  'for',
  'show',
  'html',
  'model',
  'slot',
])

const EXCLUDED_VUE_TAGS: ReadonlySet<string> = new Set([
  'slot',
  'template',
  'component',
  'keepalive',
  'keep-alive',
  'transition',
  'transitiongroup',
  'transition-group',
  'teleport',
  'suspense',
])

const HTML_TAGS: ReadonlySet<string> = new Set(
  (
    'a abbr address area article aside audio b base bdi bdo blockquote body br button canvas ' +
    'caption center cite code col colgroup data datalist dd del details dfn dialog div dl dt em ' +
    'embed fencedframe fieldset figcaption figure font footer form h1 h2 h3 h4 h5 h6 head header ' +
    'hgroup hr html i iframe img input ins kbd label legend li link main map mark marquee menu ' +
    'menuitem meta meter nav noscript object ol optgroup option output p param picture portal pre ' +
    'progress q rp rt ruby s samp script search section select selectedcontent small source span ' +
    'strong style sub summary sup table tbody td textarea tfoot th thead time title tr track u ul ' +
    'var video wbr'
  ).split(' '),
)

const SVG_TAGS_LOWER: ReadonlySet<string> = new Set(
  (
    'svg animate animatemotion animatetransform circle clippath defs desc discard ellipse ' +
    'feblend fecolormatrix fecomponenttransfer fecomposite feconvolvematrix fediffuselighting ' +
    'fedisplacementmap fedistantlight fedropshadow feflood fefunca fefuncb fefuncg fefuncr ' +
    'fegaussianblur feimage femerge femergenode femorphology feoffset fepointlight ' +
    'fespecularlighting fespotlight fetile feturbulence filter foreignobject g image line ' +
    'lineargradient marker mask metadata mpath path pattern polygon polyline radialgradient ' +
    'rect set stop switch symbol text textpath tspan use view'
  ).split(' '),
)

const MATHML_TAGS: ReadonlySet<string> = new Set(
  (
    'math maction annotation annotation-xml menclose merror mfenced mfrac mi mmultiscripts mn mo ' +
    'mover mpadded mphantom mprescripts mroot mrow ms mspace msqrt mstyle msub msubsup msup ' +
    'mtable mtd mtext mtr munder munderover none semantics'
  ).split(' '),
)

export const STANDARD_TEMPLATE_GLOBALS: ReadonlySet<string> = new Set(
  // Vue template globals (instance properties like $slots/$attrs are validated separately)
  (
    '$event $emit $slots $attrs $refs $el $parent $root ' +
    // JS primitives & built-in constructors
    'undefined NaN Infinity globalThis Object Array String Number Boolean BigInt Symbol Function ' +
    'Date RegExp Error TypeError RangeError SyntaxError ReferenceError URIError EvalError ' +
    'AggregateError Map Set WeakMap WeakSet Promise Proxy Reflect Math JSON Intl ArrayBuffer ' +
    'SharedArrayBuffer DataView Int8Array Uint8Array Uint8ClampedArray Int16Array Uint16Array ' +
    'Int32Array Uint32Array Float32Array Float64Array BigInt64Array BigUint64Array Atomics ' +
    'WeakRef FinalizationRegistry ' +
    // JS global functions
    'parseInt parseFloat isNaN isFinite encodeURI encodeURIComponent decodeURI decodeURIComponent ' +
    'escape unescape eval structuredClone atob btoa queueMicrotask setTimeout clearTimeout ' +
    'setInterval clearInterval requestAnimationFrame cancelAnimationFrame fetch alert confirm ' +
    'prompt ' +
    // Browser / Web API globals
    'window document navigator location history screen console performance crypto localStorage ' +
    'sessionStorage indexedDB URL URLSearchParams Headers Request Response FormData Blob File ' +
    'FileReader AbortController AbortSignal Event CustomEvent EventTarget Node Element ' +
    'HTMLElement SVGElement Document Window MutationObserver IntersectionObserver ResizeObserver ' +
    'DOMParser XMLSerializer TextEncoder TextDecoder ReadableStream WritableStream ' +
    'TransformStream WebSocket Worker MessageChannel BroadcastChannel CSS getComputedStyle ' +
    'matchMedia customElements Clipboard Image Audio Option Range Selection NodeFilter TreeWalker'
  ).split(' '),
)

/** Tags that exist only in SVG, so they need its namespace even when no `<svg>` ancestor is visible. */
export function isSvgOnlyTag(tag: string): boolean {
  return SVG_TAGS_LOWER.has(tag.toLowerCase())
}

/** Whether direct children of `parentTag` live in the SVG namespace. */
export function hasSvgChildren(parentTag: string | undefined): boolean {
  const lower = parentTag?.toLowerCase() ?? ''
  return lower !== 'foreignobject' && lower !== 'desc' && isSvgOnlyTag(lower)
}

export function isKnownNativeOrBuiltinTag(tag: string): boolean {
  const lower = tag.toLowerCase()
  if (EXCLUDED_VUE_TAGS.has(lower)) return true
  if (/^[A-Z]/.test(tag)) return false
  return HTML_TAGS.has(lower) || SVG_TAGS_LOWER.has(lower) || MATHML_TAGS.has(lower)
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0
  if (a.length === 0) return b.length
  if (b.length === 0) return a.length
  let prev = new Array<number>(b.length + 1)
  let curr = new Array<number>(b.length + 1)
  for (let j = 0; j <= b.length; j++) prev[j] = j
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i
    const ca = a.charCodeAt(i - 1)
    for (let j = 1; j <= b.length; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1
      curr[j] = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost)
    }
    const tmp = prev
    prev = curr
    curr = tmp
  }
  return prev[b.length]!
}

export function findClosestName(input: string, candidates: Iterable<string>): string | null {
  const inputLower = input.toLowerCase()
  const inputPascal = toPascalCase(input).toLowerCase()
  let best: string | null = null
  let bestDist = Infinity

  for (const cand of candidates) {
    const candLower = cand.toLowerCase()
    const candKebab = toKebabCase(cand)
    if (candLower === inputLower || candLower === inputPascal || candKebab === inputLower) {
      return cand
    }
    const maxLen = Math.max(input.length, cand.length)
    const threshold = Math.max(2, Math.floor(maxLen / 3))
    const dist = Math.min(
      levenshteinDistance(inputLower, candLower),
      levenshteinDistance(inputPascal, candLower),
      levenshteinDistance(inputLower, candKebab),
    )
    if (dist <= threshold && dist < bestDist) {
      bestDist = dist
      best = cand
    }
  }
  return best
}

export function formatUnknownPagePropertyMessage(varName: string, propName: string): string {
  const alias = PAGE_CONTEXT_ALIAS_SUGGESTIONS[propName]
  const suggestion = alias
    ? ` Did you mean ${alias}?`
    : (() => {
        const closest = findClosestName(propName, VALID_PAGE_CONTEXT_KEY_LIST)
        return closest ? ` Did you mean \`${closest}\`?` : ''
      })()
  return `Unknown \`usePage()\` property \`${varName}.${propName}\`.${suggestion} Valid \`PageContext\` keys: ${VALID_PAGE_CONTEXT_KEY_LIST.join(', ')}.`
}
