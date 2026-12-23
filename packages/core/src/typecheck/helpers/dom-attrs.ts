import { toCamelCase } from '../../utils/html.js'

/**
 * Standard HTML global and element attributes, plus common SVG presentation
 * attributes, that single-root components forward to their root element.
 * Names are written as they appear in templates; keys are normalized with the
 * same `toCamelCase()` rule used for component props in `template-props.ts`.
 */
const HTML_FALLTHROUGH_ATTRS = [
  // Global attributes
  'accesskey autocapitalize autocorrect autofocus class contenteditable dir draggable',
  'enterkeyhint exportparts hidden id inert inputmode is itemid itemprop itemref itemscope',
  'itemtype lang nonce part popover role slot spellcheck style tabindex title translate',
  'writingsuggestions',
  // Element attributes
  'abbr accept accept-charset action allow allowfullscreen alt as async autocomplete',
  'autoplay blocking capture charset checked cite cols colspan content controls',
  'controlslist coords crossorigin data datetime decoding default defer dirname disabled',
  'download enctype fetchpriority for form formaction formenctype formmethod',
  'formnovalidate formtarget headers height high href hreflang http-equiv integrity',
  'ismap kind label list loading loop low max maxlength media method min minlength',
  'multiple muted name novalidate open optimum pattern ping placeholder playsinline',
  'popovertarget popovertargetaction poster preload readonly referrerpolicy rel',
  'required reversed rows rowspan sandbox scope selected shape size sizes span src',
  'srcdoc srclang srcset start step target type usemap value width wrap',
  // Common SVG attributes
  'xmlns xmlns:xlink xlink:href viewBox preserveAspectRatio version focusable fill',
  'fill-opacity fill-rule clip-path clip-rule stroke stroke-width stroke-linecap',
  'stroke-linejoin stroke-dasharray stroke-dashoffset stroke-miterlimit stroke-opacity',
  'opacity color d x y x1 x2 y1 y2 cx cy r rx ry dx dy points transform offset',
  'stop-color stop-opacity gradientUnits gradientTransform pathLength mask filter',
  'marker-start marker-mid marker-end text-anchor dominant-baseline font-family',
  'font-size font-weight vector-effect shape-rendering',
]
  .join(' ')
  .split(' ')

function toFallthroughKey(name: string): string {
  return name.startsWith('data-') || name.startsWith('aria-') ? name : toCamelCase(name)
}

/** Emits the `__VstFallthroughAttrs` helper interface source. */
export function generateFallthroughAttrsSource(): string {
  const keys = [...new Set(HTML_FALLTHROUGH_ATTRS.map(toFallthroughKey))]
  const attrLines = keys.map((key) => `  ${JSON.stringify(key)}?: unknown`).join('\n')
  return `export type __VstNativeEvent<K extends string> =
  K extends keyof HTMLElementEventMap ? HTMLElementEventMap[K] : Event

export type __VstNativeHandler<E> = { bivariance(event: E): unknown }['bivariance']

export type __VstFallthroughEvents = {
  [K in keyof HTMLElementEventMap & string as \`on\${Capitalize<K>}\`]?: __VstNativeHandler<HTMLElementEventMap[K]>
}

export interface __VstFallthroughAttrs extends __VstFallthroughEvents {
${attrLines}
  [attr: \`data-\${string}\`]: unknown
  [attr: \`aria-\${string}\`]: unknown
}
`
}
