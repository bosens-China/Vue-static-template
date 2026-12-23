import { NODE_TYPES, type TemplateElementNode, type TemplatePropNode } from '../../sfc/parse.js'
import type { ImageDimensions } from '../../types.js'
import type { RenderComponentOptions } from '../static-render.js'

const EXTERNAL_OR_SPECIAL_SRC_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i

function isRelativeLocalSrc(src: string): boolean {
  const trimmed = src.trim()
  if (!trimmed || trimmed.startsWith('/') || EXTERNAL_OR_SPECIAL_SRC_RE.test(trimmed)) {
    return false
  }
  return true
}

function isRootRelativeSrc(src: string): boolean {
  const trimmed = src.trim()
  return trimmed.startsWith('/') && !trimmed.startsWith('//')
}

function stripQueryAndHash(url: string): string {
  const qIdx = url.indexOf('?')
  const hIdx = url.indexOf('#')
  if (qIdx === -1 && hIdx === -1) return url
  const cut = qIdx === -1 ? hIdx : hIdx === -1 ? qIdx : Math.min(qIdx, hIdx)
  return url.slice(0, cut)
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function propsDeclareDimensionsOrSpread(props: readonly TemplatePropNode[]): boolean {
  for (const prop of props) {
    if (prop.type === NODE_TYPES.ATTRIBUTE) {
      const lower = prop.name.toLowerCase()
      if (lower === 'width' || lower === 'height') return true
    } else if (prop.name === 'bind') {
      if (!prop.arg) return true
      const lower = prop.arg.content.toLowerCase()
      if (lower === 'width' || lower === 'height') return true
    }
  }
  return false
}

function normalizePositiveDimensions(
  dims: ImageDimensions | null | undefined,
): ImageDimensions | null {
  if (!dims) return null
  if (
    typeof dims.width !== 'number' ||
    typeof dims.height !== 'number' ||
    !Number.isFinite(dims.width) ||
    !Number.isFinite(dims.height) ||
    dims.width <= 0 ||
    dims.height <= 0
  ) {
    return null
  }
  const width = Math.round(dims.width)
  const height = Math.round(dims.height)
  return width > 0 && height > 0 ? { width, height } : null
}

/**
 * Auto-inject integer `width` and `height` onto static local `<img>` elements when the resolver
 * provides `resolveImageDimensions` (opt-in via `imageDimensions: true`). Skips elements that
 * already declare `width`, `height`, dynamic `:width`/`:height`, or `v-bind` object spread.
 */
export function applyAutoImageDimensions(
  el: TemplateElementNode,
  tagLower: string,
  attrs: Map<string, string | boolean>,
  opts: RenderComponentOptions,
  inheritParentScope: boolean,
): void {
  if (tagLower !== 'img') return
  const resolveDims = opts.pageCtx.resolver?.resolveImageDimensions
  if (!resolveDims) return

  // Skip if width or height is already present (static, fallthrough, dynamic, or v-bind spread).
  for (const key of attrs.keys()) {
    const lower = key.toLowerCase()
    if (lower === 'width' || lower === 'height') return
  }
  if (propsDeclareDimensionsOrSpread(el.props)) return
  if (inheritParentScope && opts.fallthroughLayers) {
    for (const layer of opts.fallthroughLayers) {
      if (propsDeclareDimensionsOrSpread(layer.props)) return
    }
  }

  // Skip dynamic `:src` bindings so we never bake an initial/row-0 image's dimensions onto dynamic nodes.
  const dataRef = attrs.get('data-ref')
  if (typeof dataRef === 'string') {
    const isSrcDynamic = opts.bindings.attrBindings.some(
      (b) =>
        b.attrValue === dataRef && (b.targetAttr === '*' || b.targetAttr.toLowerCase() === 'src'),
    )
    if (isSrcDynamic) return
  }

  const rawSrc = attrs.get('src')
  if (typeof rawSrc !== 'string' || !rawSrc.trim()) return

  let absPath = opts.pageCtx.getResolvedAssetFile(rawSrc)
  if (!absPath) {
    const trimmed = rawSrc.trim()
    if (isRelativeLocalSrc(trimmed)) {
      const clean = safeDecode(stripQueryAndHash(trimmed))
      if (clean) {
        absPath = opts.pageCtx.resolver?.resolveImport(clean, opts.sfc.filePath) ?? undefined
      }
    } else if (isRootRelativeSrc(trimmed)) {
      absPath = opts.pageCtx.resolver?.resolvePublicAsset?.(trimmed) ?? undefined
    }
  }
  if (!absPath) return
  opts.pageCtx.usedFiles.add(absPath)

  const dims = normalizePositiveDimensions(resolveDims(absPath))
  if (!dims) return

  attrs.set('width', String(dims.width))
  attrs.set('height', String(dims.height))
}
