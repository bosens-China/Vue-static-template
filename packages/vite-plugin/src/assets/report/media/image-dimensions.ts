import fs from 'node:fs'
import path from 'node:path'
import type { ImageDimensions } from '@vue-static-template/core'

const MAX_CACHE_ENTRIES = 1024
const INITIAL_READ_BYTES = 256 * 1024
const MAX_FULL_READ_BYTES = 16 * 1024 * 1024

const JPEG_SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
])
const AVIF_BRANDS = new Set(['avif', 'avis', 'heic', 'heix', 'mif1', 'msf1'])

function validDims(width: number, height: number): ImageDimensions | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null
  }
  const w = Math.round(width)
  const h = Math.round(height)
  return w > 0 && h > 0 ? { width: w, height: h } : null
}

function ascii(buf: Uint8Array, start: number, len: number): string {
  let out = ''
  const end = Math.min(buf.length, start + len)
  for (let i = start; i < end; i++) out += String.fromCharCode(buf[i]!)
  return out
}

function readU16BE(buf: Uint8Array, off: number): number {
  return (buf[off]! << 8) | buf[off + 1]!
}

function readU16LE(buf: Uint8Array, off: number): number {
  return buf[off]! | (buf[off + 1]! << 8)
}

function readU24LE(buf: Uint8Array, off: number): number {
  return buf[off]! | (buf[off + 1]! << 8) | (buf[off + 2]! << 16)
}

function readU32BE(buf: Uint8Array, off: number): number {
  return (
    (((buf[off]! << 24) >>> 0) | (buf[off + 1]! << 16) | (buf[off + 2]! << 8) | buf[off + 3]!) >>> 0
  )
}

function readU32LE(buf: Uint8Array, off: number): number {
  return (
    (buf[off]! | (buf[off + 1]! << 8) | (buf[off + 2]! << 16) | ((buf[off + 3]! << 24) >>> 0)) >>> 0
  )
}

function readU64BE(buf: Uint8Array, off: number): number {
  const hi = readU32BE(buf, off)
  const lo = readU32BE(buf, off + 4)
  return hi * 0x100000000 + lo
}

function parsePng(buf: Uint8Array): ImageDimensions | null {
  if (buf.length < 24) return null
  if (
    buf[0] !== 0x89 ||
    buf[1] !== 0x50 ||
    buf[2] !== 0x4e ||
    buf[3] !== 0x47 ||
    buf[4] !== 0x0d ||
    buf[5] !== 0x0a ||
    buf[6] !== 0x1a ||
    buf[7] !== 0x0a
  ) {
    return null
  }
  if (ascii(buf, 12, 4) !== 'IHDR') return null
  return validDims(readU32BE(buf, 16), readU32BE(buf, 20))
}

function parseGif(buf: Uint8Array): ImageDimensions | null {
  if (buf.length < 10) return null
  const sig = ascii(buf, 0, 6)
  if (sig !== 'GIF87a' && sig !== 'GIF89a') return null
  return validDims(readU16LE(buf, 6), readU16LE(buf, 8))
}

function readExifOrientation(buf: Uint8Array, start: number, end: number): number | null {
  if (start + 14 > end) return null
  if (ascii(buf, start, 4) !== 'Exif' || buf[start + 4] !== 0 || buf[start + 5] !== 0) return null
  const tiff = start + 6
  const endian = ascii(buf, tiff, 2)
  const le = endian === 'II'
  if (!le && endian !== 'MM') return null
  const u16 = (off: number) => (le ? readU16LE(buf, off) : readU16BE(buf, off))
  const u32 = (off: number) => (le ? readU32LE(buf, off) : readU32BE(buf, off))
  if (u16(tiff + 2) !== 0x002a) return null
  const ifdOff = tiff + u32(tiff + 4)
  if (ifdOff + 2 > end) return null
  const count = u16(ifdOff)
  for (let i = 0; i < count; i++) {
    const entry = ifdOff + 2 + i * 12
    if (entry + 12 > end) break
    if (u16(entry) === 0x0112) {
      return u16(entry + 8)
    }
  }
  return null
}

function parseJpeg(buf: Uint8Array): ImageDimensions | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null
  let off = 2
  let orientation = 1
  while (off < buf.length) {
    if (buf[off] !== 0xff) return null
    while (off < buf.length && buf[off] === 0xff) off++
    if (off >= buf.length) return null
    const marker = buf[off++]!
    if (marker === 0xd9 || marker === 0xda) return null // EOI / SOS
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue // standalone markers
    if (off + 2 > buf.length) return null
    const segLen = readU16BE(buf, off)
    if (segLen < 2) return null
    const payloadStart = off + 2
    const payloadEnd = off + segLen
    if (payloadEnd > buf.length) return null
    if (marker === 0xe1) {
      const o = readExifOrientation(buf, payloadStart, payloadEnd)
      if (o !== null && o >= 1 && o <= 8) orientation = o
    } else if (JPEG_SOF_MARKERS.has(marker)) {
      if (payloadStart + 5 > payloadEnd) return null
      const height = readU16BE(buf, payloadStart + 1)
      const width = readU16BE(buf, payloadStart + 3)
      const swapped = orientation >= 5 && orientation <= 8
      return validDims(swapped ? height : width, swapped ? width : height)
    }
    off = payloadEnd
  }
  return null
}

function parseWebp(buf: Uint8Array): ImageDimensions | null {
  if (buf.length < 20) return null
  if (ascii(buf, 0, 4) !== 'RIFF' || ascii(buf, 8, 4) !== 'WEBP') return null
  const chunk = ascii(buf, 12, 4)
  if (chunk === 'VP8X') {
    if (buf.length < 30) return null
    return validDims(readU24LE(buf, 24) + 1, readU24LE(buf, 27) + 1)
  }
  if (chunk === 'VP8L') {
    if (buf.length < 25 || buf[20] !== 0x2f) return null
    const bits = readU32LE(buf, 21)
    const width = (bits & 0x3fff) + 1
    const height = ((bits >>> 14) & 0x3fff) + 1
    return validDims(width, height)
  }
  if (chunk === 'VP8 ') {
    if (buf.length < 30) return null
    if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) return null
    return validDims(readU16LE(buf, 26) & 0x3fff, readU16LE(buf, 28) & 0x3fff)
  }
  return null
}

function scanIsobmffBoxes(
  buf: Uint8Array,
  start: number,
  end: number,
  depth: number,
  best: { dims: ImageDimensions | null; area: number },
): void {
  if (depth > 6) return
  let off = start
  while (off + 8 <= end) {
    let size = readU32BE(buf, off)
    const type = ascii(buf, off + 4, 4)
    let headerSize = 8
    if (size === 1) {
      if (off + 16 > end) return
      size = readU64BE(buf, off + 8)
      headerSize = 16
    } else if (size === 0) {
      size = end - off
    }
    if (size < headerSize || off + size > end) return
    const payload = off + headerSize
    const boxEnd = off + size
    if (type === 'ispe') {
      if (payload + 12 <= boxEnd) {
        const dims = validDims(readU32BE(buf, payload + 4), readU32BE(buf, payload + 8))
        if (dims) {
          const area = dims.width * dims.height
          if (area > best.area) {
            best.dims = dims
            best.area = area
          }
        }
      }
    } else if (type === 'meta') {
      if (payload + 4 <= boxEnd) scanIsobmffBoxes(buf, payload + 4, boxEnd, depth + 1, best)
    } else if (type === 'iprp' || type === 'ipco') {
      scanIsobmffBoxes(buf, payload, boxEnd, depth + 1, best)
    }
    off = boxEnd
  }
}

function parseAvif(buf: Uint8Array): ImageDimensions | null {
  if (buf.length < 16 || ascii(buf, 4, 4) !== 'ftyp') return null
  const ftypSize = readU32BE(buf, 0)
  if (ftypSize < 16 || ftypSize > buf.length) return null
  let matchedBrand = false
  for (let off = 8; off + 4 <= ftypSize; off += 4) {
    if (off === 12) continue // minor_version
    if (AVIF_BRANDS.has(ascii(buf, off, 4).toLowerCase())) {
      matchedBrand = true
      break
    }
  }
  if (!matchedBrand) return null
  const best: { dims: ImageDimensions | null; area: number } = { dims: null, area: 0 }
  scanIsobmffBoxes(buf, ftypSize, buf.length, 0, best)
  return best.dims
}

function parseSvgLength(raw: string | undefined): number | null {
  if (!raw) return null
  const match = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*(px|pt|pc|in|cm|mm)?\s*$/i.exec(
    raw,
  )
  if (!match) return null
  const num = Number.parseFloat(match[1]!)
  if (!Number.isFinite(num) || num <= 0) return null
  const unit = (match[2] ?? 'px').toLowerCase()
  switch (unit) {
    case 'px':
      return num
    case 'pt':
      return (num * 96) / 72
    case 'pc':
      return num * 16
    case 'in':
      return num * 96
    case 'cm':
      return (num * 96) / 2.54
    case 'mm':
      return (num * 96) / 25.4
    default:
      return null
  }
}

function readSvgAttr(attrs: string, name: string): string | undefined {
  const re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')
  const match = re.exec(attrs)
  return match ? (match[1] ?? match[2] ?? match[3]) : undefined
}

function parseSvg(buf: Uint8Array): ImageDimensions | null {
  const text = Buffer.from(buf)
    .toString('utf-8')
    .replace(/<!--[\s\S]*?-->/g, '')
  const tagMatch = /<svg\b([^>]*)>/i.exec(text)
  if (!tagMatch) return null
  const attrs = tagMatch[1] ?? ''
  const w = parseSvgLength(readSvgAttr(attrs, 'width'))
  const h = parseSvgLength(readSvgAttr(attrs, 'height'))
  if (w !== null && h !== null) return validDims(w, h)

  const vbRaw = readSvgAttr(attrs, 'viewBox')
  if (!vbRaw) return null
  const parts = vbRaw
    .trim()
    .split(/[\s,]+/)
    .map((p) => Number.parseFloat(p))
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null
  const vbW = parts[2]!
  const vbH = parts[3]!
  if (vbW <= 0 || vbH <= 0) return null
  if (w !== null) return validDims(w, w * (vbH / vbW))
  if (h !== null) return validDims(h * (vbW / vbH), h)
  return validDims(vbW, vbH)
}

/**
 * Pure-JS image header parser supporting PNG, JPEG (with EXIF orientation), GIF,
 * WebP (VP8, VP8L, VP8X), AVIF (`ispe` box), and SVG (`width`/`height` or `viewBox`).
 * Returns `null` on unrecognized, malformed, or truncated input without throwing.
 */
export function parseImageDimensions(bytes: Uint8Array, extHint?: string): ImageDimensions | null {
  if (!bytes || bytes.length === 0) return null
  const ext = extHint?.toLowerCase() ?? ''
  if (ext === '.svg') return parseSvg(bytes)
  return (
    parsePng(bytes) ??
    parseGif(bytes) ??
    parseJpeg(bytes) ??
    parseWebp(bytes) ??
    parseAvif(bytes) ??
    (ext === '' ? parseSvg(bytes) : null)
  )
}

function readPrefix(filePath: string, byteCount: number): Uint8Array {
  const fd = fs.openSync(filePath, 'r')
  try {
    const buf = Buffer.allocUnsafe(byteCount)
    const bytesRead = fs.readSync(fd, buf, 0, byteCount, 0)
    return buf.subarray(0, bytesRead)
  } finally {
    fs.closeSync(fd)
  }
}

/**
 * Creates a bounded `(absPath, mtimeMs, size)`-cached image dimension resolver.
 * Never throws on missing, unreadable, or corrupt files.
 */
export function createImageDimensionsResolver(): (filePath: string) => ImageDimensions | null {
  const cache = new Map<string, { sig: string; dims: ImageDimensions | null }>()

  return (filePath: string): ImageDimensions | null => {
    try {
      const abs = path.resolve(filePath)
      const stat = fs.statSync(abs)
      if (!stat.isFile()) return null
      const sig = `${stat.mtimeMs}:${stat.size}`
      const hit = cache.get(abs)
      if (hit && hit.sig === sig) {
        cache.delete(abs)
        cache.set(abs, hit)
        return hit.dims
      }

      const ext = path.extname(abs).toLowerCase()
      const firstLen = Math.min(stat.size, INITIAL_READ_BYTES)
      let dims = parseImageDimensions(readPrefix(abs, firstLen), ext)
      if (!dims && stat.size > INITIAL_READ_BYTES && stat.size <= MAX_FULL_READ_BYTES) {
        dims = parseImageDimensions(fs.readFileSync(abs), ext)
      }

      if (cache.size >= MAX_CACHE_ENTRIES) {
        const oldest = cache.keys().next().value
        if (oldest !== undefined) cache.delete(oldest)
      }
      cache.set(abs, { sig, dims })
      return dims
    } catch {
      return null
    }
  }
}
