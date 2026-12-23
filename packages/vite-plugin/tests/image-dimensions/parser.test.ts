import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  createImageDimensionsResolver,
  parseImageDimensions,
} from '../../src/assets/report/media/image-dimensions.js'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vst-img-dims-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
})

function makePng(width: number, height: number): Buffer {
  const buf = Buffer.alloc(24)
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0)
  buf.writeUInt32BE(13, 8)
  buf.write('IHDR', 12, 'ascii')
  buf.writeUInt32BE(width, 16)
  buf.writeUInt32BE(height, 20)
  return buf
}

function makeGif(width: number, height: number, version: '87a' | '89a' = '89a'): Buffer {
  const buf = Buffer.alloc(10)
  buf.write(`GIF${version}`, 0, 'ascii')
  buf.writeUInt16LE(width, 6)
  buf.writeUInt16LE(height, 8)
  return buf
}

function makeExifApp1(orientation: number, littleEndian = true): Buffer {
  const tiff = Buffer.alloc(26)
  tiff.write(littleEndian ? 'II' : 'MM', 0, 'ascii')
  const w16 = (v: number, o: number) =>
    littleEndian ? tiff.writeUInt16LE(v, o) : tiff.writeUInt16BE(v, o)
  const w32 = (v: number, o: number) =>
    littleEndian ? tiff.writeUInt32LE(v, o) : tiff.writeUInt32BE(v, o)
  w16(0x002a, 2)
  w32(8, 4) // IFD0 offset
  w16(1, 8) // 1 entry
  w16(0x0112, 10) // Orientation tag
  w16(3, 12) // SHORT
  w32(1, 14) // count
  w16(orientation, 18)
  const payload = Buffer.concat([Buffer.from('Exif\0\0', 'ascii'), tiff])
  const header = Buffer.alloc(4)
  header[0] = 0xff
  header[1] = 0xe1
  header.writeUInt16BE(payload.length + 2, 2)
  return Buffer.concat([header, payload])
}

function makeJpeg(
  width: number,
  height: number,
  sofMarker = 0xc0,
  orientation?: number,
  littleEndian = true,
): Buffer {
  const soi = Buffer.from([0xff, 0xd8])
  const app1 = orientation !== undefined ? makeExifApp1(orientation, littleEndian) : Buffer.alloc(0)
  const sof = Buffer.alloc(11)
  sof[0] = 0xff
  sof[1] = sofMarker
  sof.writeUInt16BE(9, 2) // segLen = 2 + 1 + 2 + 2 + 2
  sof[4] = 8 // precision
  sof.writeUInt16BE(height, 5)
  sof.writeUInt16BE(width, 7)
  return Buffer.concat([soi, app1, sof])
}

function makeWebpVp8X(width: number, height: number): Buffer {
  const buf = Buffer.alloc(30)
  buf.write('RIFF', 0, 'ascii')
  buf.writeUInt32LE(22, 4)
  buf.write('WEBP', 8, 'ascii')
  buf.write('VP8X', 12, 'ascii')
  buf.writeUInt32LE(10, 16)
  const w = width - 1
  const h = height - 1
  buf[24] = w & 0xff
  buf[25] = (w >> 8) & 0xff
  buf[26] = (w >> 16) & 0xff
  buf[27] = h & 0xff
  buf[28] = (h >> 8) & 0xff
  buf[29] = (h >> 16) & 0xff
  return buf
}

function makeWebpVp8L(width: number, height: number): Buffer {
  const buf = Buffer.alloc(25)
  buf.write('RIFF', 0, 'ascii')
  buf.writeUInt32LE(17, 4)
  buf.write('WEBP', 8, 'ascii')
  buf.write('VP8L', 12, 'ascii')
  buf.writeUInt32LE(5, 16)
  buf[20] = 0x2f
  const bits = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14)
  buf.writeUInt32LE(bits >>> 0, 21)
  return buf
}

function makeWebpVp8(width: number, height: number): Buffer {
  const buf = Buffer.alloc(30)
  buf.write('RIFF', 0, 'ascii')
  buf.writeUInt32LE(22, 4)
  buf.write('WEBP', 8, 'ascii')
  buf.write('VP8 ', 12, 'ascii')
  buf.writeUInt32LE(10, 16)
  buf[23] = 0x9d
  buf[24] = 0x01
  buf[25] = 0x2a
  buf.writeUInt16LE(width & 0x3fff, 26)
  buf.writeUInt16LE(height & 0x3fff, 28)
  return buf
}

function box(type: string, payload: Buffer): Buffer {
  const header = Buffer.alloc(8)
  header.writeUInt32BE(8 + payload.length, 0)
  header.write(type, 4, 'ascii')
  return Buffer.concat([header, payload])
}

function makeIspe(width: number, height: number): Buffer {
  const payload = Buffer.alloc(12)
  payload.writeUInt32BE(width, 4)
  payload.writeUInt32BE(height, 8)
  return box('ispe', payload)
}

function makeAvif(dimensions: Array<[number, number]>): Buffer {
  const ftypPayload = Buffer.alloc(12)
  ftypPayload.write('avif', 0, 'ascii')
  ftypPayload.writeUInt32BE(0, 4)
  ftypPayload.write('mif1', 8, 'ascii')
  const ftyp = box('ftyp', ftypPayload)
  const ipco = box('ipco', Buffer.concat(dimensions.map(([w, h]) => makeIspe(w, h))))
  const iprp = box('iprp', ipco)
  const meta = box('meta', Buffer.concat([Buffer.alloc(4), iprp]))
  return Buffer.concat([ftyp, meta])
}

describe('parseImageDimensions (pure JS)', () => {
  it('parses PNG, GIF87a/89a, and WebP VP8/VP8L/VP8X', () => {
    expect(parseImageDimensions(makePng(1280, 720), '.png')).toEqual({ width: 1280, height: 720 })
    expect(parseImageDimensions(makeGif(320, 240, '87a'), '.gif')).toEqual({
      width: 320,
      height: 240,
    })
    expect(parseImageDimensions(makeGif(64, 48, '89a'), '.gif')).toEqual({ width: 64, height: 48 })
    expect(parseImageDimensions(makeWebpVp8X(1920, 1080), '.webp')).toEqual({
      width: 1920,
      height: 1080,
    })
    expect(parseImageDimensions(makeWebpVp8L(800, 600), '.webp')).toEqual({
      width: 800,
      height: 600,
    })
    expect(parseImageDimensions(makeWebpVp8(640, 360), '.webp')).toEqual({
      width: 640,
      height: 360,
    })
  })

  it('parses JPEG SOF0/SOF2 and swaps dimensions for rotated EXIF orientation', () => {
    expect(parseImageDimensions(makeJpeg(1000, 500, 0xc0), '.jpg')).toEqual({
      width: 1000,
      height: 500,
    })
    expect(parseImageDimensions(makeJpeg(1000, 500, 0xc2), '.jpeg')).toEqual({
      width: 1000,
      height: 500,
    })
    expect(parseImageDimensions(makeJpeg(1000, 500, 0xc0, 6, true), '.jpg')).toEqual({
      width: 500,
      height: 1000,
    })
    expect(parseImageDimensions(makeJpeg(1000, 500, 0xc2, 8, false), '.jpg')).toEqual({
      width: 500,
      height: 1000,
    })
    expect(parseImageDimensions(makeJpeg(1000, 500, 0xc0, 3, true), '.jpg')).toEqual({
      width: 1000,
      height: 500,
    })

    // Non-EXIF APP1 segment (e.g. XMP) after EXIF orientation 6 must not reset orientation to 1.
    const xmpPayload = Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta/>', 'ascii')
    const xmpApp1 = Buffer.alloc(4 + xmpPayload.length)
    xmpApp1[0] = 0xff
    xmpApp1[1] = 0xe1
    xmpApp1.writeUInt16BE(xmpPayload.length + 2, 2)
    xmpPayload.copy(xmpApp1, 4)
    const exifWithXmp = Buffer.concat([
      Buffer.from([0xff, 0xd8]),
      makeExifApp1(6, true),
      xmpApp1,
      makeJpeg(1000, 500, 0xc0).subarray(2),
    ])
    expect(parseImageDimensions(exifWithXmp, '.jpg')).toEqual({ width: 500, height: 1000 })
  })

  it('parses AVIF ispe boxes and picks the largest image when thumbnails exist', () => {
    expect(parseImageDimensions(makeAvif([[1200, 800]]), '.avif')).toEqual({
      width: 1200,
      height: 800,
    })
    expect(
      parseImageDimensions(
        makeAvif([
          [160, 120],
          [2048, 1536],
        ]),
        '.avif',
      ),
    ).toEqual({ width: 2048, height: 1536 })
  })

  it('parses SVG width/height, CSS lengths, viewBox fallback, and ignores percentages', () => {
    expect(
      parseImageDimensions(Buffer.from('<svg width="240" height="120"></svg>'), '.svg'),
    ).toEqual({ width: 240, height: 120 })
    expect(
      parseImageDimensions(Buffer.from('<svg width="100px" height="50px"></svg>'), '.svg'),
    ).toEqual({ width: 100, height: 50 })
    expect(
      parseImageDimensions(Buffer.from('<svg viewBox="0 0 24.4 16.6"></svg>'), '.svg'),
    ).toEqual({ width: 24, height: 17 })
    expect(
      parseImageDimensions(
        Buffer.from('<svg width="100%" height="auto" viewBox="0 0 400 200"></svg>'),
        '.svg',
      ),
    ).toEqual({ width: 400, height: 200 })
    expect(
      parseImageDimensions(
        Buffer.from(
          '<!-- <svg width="999" height="999"> --><svg width="200" viewBox="0 0 100 50"></svg>',
        ),
        '.svg',
      ),
    ).toEqual({ width: 200, height: 100 })
    expect(parseImageDimensions(Buffer.from('<svg width="100%"></svg>'), '.svg')).toBeNull()
  })

  it('returns null safely on malformed, empty, or truncated buffers', () => {
    const badInputs = [
      Buffer.alloc(0),
      Buffer.from('not an image'),
      makePng(100, 100).subarray(0, 20),
      makePng(0, 100),
      makeGif(10, 10).subarray(0, 8),
      Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x01]),
      Buffer.from('RIFF\x00\x00\x00\x00WEBP'),
      Buffer.from('RIFF\x00\x00\x00\x00WEBPVP8X\x00\x00'),
      box('ftyp', Buffer.from('avif\0\0\0\0mif1')),
      Buffer.from([0x00, 0x00, 0x00, 0x02, 0x66, 0x74, 0x79, 0x70, 0, 0, 0, 0, 0, 0, 0, 0]),
    ]
    for (const bad of badInputs) {
      expect(parseImageDimensions(bad)).toBeNull()
    }
  })

  it('caches resolved dimensions by (path, mtimeMs, size) and handles missing/corrupt files', () => {
    const dir = makeTempDir()
    const file = path.join(dir, 'pic.png')
    fs.writeFileSync(file, makePng(300, 200))
    const resolve = createImageDimensionsResolver()

    expect(resolve(file)).toEqual({ width: 300, height: 200 })
    expect(resolve(file)).toEqual({ width: 300, height: 200 })

    // Overwrite with different size/content -> cache invalidates cleanly.
    fs.writeFileSync(file, Buffer.concat([makePng(640, 480), Buffer.alloc(16)]))
    expect(resolve(file)).toEqual({ width: 640, height: 480 })

    expect(resolve(path.join(dir, 'missing.png'))).toBeNull()
    expect(resolve(dir)).toBeNull()
    const corrupt = path.join(dir, 'bad.png')
    fs.writeFileSync(corrupt, 'garbage')
    expect(resolve(corrupt)).toBeNull()
  })
})
