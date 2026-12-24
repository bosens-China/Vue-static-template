import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { canonicalizeFsPath } from '../../src/cli/typecheck-tsc.js'
import { createContentMapperController } from '../../src/content-mapper/handler.js'
import {
  SPAN_MAP_KIND,
  type PositionEncoding,
  type SpanMapSegment,
  type TransformResult,
} from '../../src/content-mapper/protocol.js'

const tempDirs: string[] = []
const symlinkType = process.platform === 'win32' ? 'junction' : 'dir'

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), prefix))
  tempDirs.push(dir)
  return dir
}

function assertValidSpanMap(
  virtualText: string,
  originalText: string,
  mappings: readonly SpanMapSegment[],
  encoding: PositionEncoding,
): void {
  const virtualBuf = encoding === 'utf-8' ? Buffer.from(virtualText, 'utf8') : null
  const originalBuf = encoding === 'utf-8' ? Buffer.from(originalText, 'utf8') : null
  const virtualMax = virtualBuf ? virtualBuf.length : virtualText.length
  const originalMax = originalBuf ? originalBuf.length : originalText.length

  let prevVirtualEnd = 0
  for (const [vStart, vLen, oStart, oLen, kind] of mappings) {
    expect(vStart).toBeGreaterThanOrEqual(prevVirtualEnd)
    expect(vLen).toBeGreaterThan(0)
    expect(vStart + vLen).toBeLessThanOrEqual(virtualMax)
    expect(oStart).toBeGreaterThanOrEqual(0)
    expect(oLen).toBeGreaterThan(0)
    expect(oStart + oLen).toBeLessThanOrEqual(originalMax)
    if (kind === SPAN_MAP_KIND.Verbatim) {
      expect(vLen).toBe(oLen)
      const vSlice = virtualBuf
        ? virtualBuf.subarray(vStart, vStart + vLen).toString('utf8')
        : virtualText.slice(vStart, vStart + vLen)
      const oSlice = originalBuf
        ? originalBuf.subarray(oStart, oStart + oLen).toString('utf8')
        : originalText.slice(oStart, oStart + oLen)
      expect(vSlice).toBe(oSlice)
    }
    prevVirtualEnd = vStart + vLen
  }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('canonicalizeFsPath ancestor fallback for non-existent paths', () => {
  it('resolves symlinked ancestors for unsaved single-level and nested non-existent files', () => {
    const realRoot = makeTempDir('vst-canon-real-')
    const linkParent = makeTempDir('vst-canon-link-')
    const symlinkRoot = path.join(linkParent, 'workspace-link')
    fs.mkdirSync(path.join(realRoot, 'src/pages'), { recursive: true })
    fs.symlinkSync(realRoot, symlinkRoot, symlinkType)

    const existingFile = path.join(realRoot, 'src/pages/index.vue')
    fs.writeFileSync(existingFile, '<template><p>hi</p></template>\n')

    expect(canonicalizeFsPath(path.join(symlinkRoot, 'src/pages/index.vue'))).toBe(existingFile)
    expect(canonicalizeFsPath(path.join(symlinkRoot, 'src/pages/unsaved.vue'))).toBe(
      path.join(realRoot, 'src/pages/unsaved.vue'),
    )
    expect(canonicalizeFsPath(path.join(symlinkRoot, 'src/pages/new-dir/deep/unsaved.vue'))).toBe(
      path.join(realRoot, 'src/pages/new-dir/deep/unsaved.vue'),
    )
  })

  it('resolves an unsaved file inside an out-of-root symlinked directory to the real target', () => {
    const realRoot = makeTempDir('vst-canon-app-')
    const externalDir = makeTempDir('vst-canon-ext-')
    fs.mkdirSync(path.join(externalDir, 'src'), { recursive: true })
    fs.symlinkSync(externalDir, path.join(realRoot, 'linked-ext'), symlinkType)

    expect(canonicalizeFsPath(path.join(realRoot, 'linked-ext/src/Unsaved.vue'))).toBe(
      path.join(externalDir, 'src/Unsaved.vue'),
    )
  })
})

describe('Content Mapper symlinked root with unsaved/non-existent .vue buffers', () => {
  it('keeps declarationOnly=false, preserves script/template + mappings, and includes supplemental routes', async () => {
    const realRoot = makeTempDir('vst-cm-sym-real-')
    const linkParent = makeTempDir('vst-cm-sym-link-')
    const symlinkRoot = path.join(linkParent, 'app-symlink')
    fs.mkdirSync(path.join(realRoot, 'src/pages/blog'), { recursive: true })
    fs.writeFileSync(path.join(realRoot, 'src/pages/index.vue'), '<template><p>Home</p></template>')
    fs.writeFileSync(path.join(realRoot, 'src/pages/blog/welcome.md'), '# Welcome\n')
    fs.symlinkSync(realRoot, symlinkRoot, symlinkType)

    const unsavedSfc = `<script setup lang="ts">
const greeting = '你好 🚀'
const user = { age: 42 }
defineProps<{ label: string }>()
</script>
<template>
  <div>{{ greeting }} {{ user.age }}</div>
</template>
`
    const unsavedPaths = [
      path.join(symlinkRoot, 'src/pages/unsaved.vue'),
      path.join(symlinkRoot, 'src/pages/drafts/nested/unsaved.vue'),
    ]

    for (const encoding of ['utf-16', 'utf-8'] as const) {
      const controller = createContentMapperController()
      await controller.handleMessage({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { positionEncodings: [encoding] },
      })
      await controller.handleMessage({
        jsonrpc: '2.0',
        id: 2,
        method: 'openProject',
        params: {
          configFileName: path.join(symlinkRoot, 'tsconfig.json'),
          projectHandle: 'sym-proj',
          compilerOptions: {},
        },
      })

      let nextId = 3
      for (const unsavedFile of unsavedPaths) {
        expect(fs.existsSync(unsavedFile)).toBe(false)
        const resp = (await controller.handleMessage({
          jsonrpc: '2.0',
          id: nextId++,
          method: 'transform',
          params: {
            fileName: unsavedFile,
            content: unsavedSfc,
            projectHandle: 'sym-proj',
          },
        })) as { result: TransformResult }

        expect(resp.result.extension).toBe('.ts')
        expect(resp.result.text).toContain('const greeting')
        expect(resp.result.text).toContain('user.age')
        expect(resp.result.mappings).toBeDefined()
        expect(resp.result.mappings!.length).toBeGreaterThan(0)
        assertValidSpanMap(resp.result.text, unsavedSfc, resp.result.mappings!, encoding)

        expect(resp.result.supplemental).toHaveLength(1)
        const suppText = resp.result.supplemental![0]!.text
        expect(suppText).toContain('"/"')
        expect(suppText).toContain('"/blog/welcome"')
      }
    }
  })

  it('still uses declarationOnly for an unsaved file inside an out-of-root symlinked directory', async () => {
    const realRoot = makeTempDir('vst-cm-ext-app-')
    const externalDir = makeTempDir('vst-cm-ext-lib-')
    fs.mkdirSync(path.join(realRoot, 'src/pages'), { recursive: true })
    fs.writeFileSync(path.join(realRoot, 'src/pages/index.vue'), '<template><p>Home</p></template>')
    fs.mkdirSync(path.join(externalDir, 'src'), { recursive: true })
    fs.symlinkSync(externalDir, path.join(realRoot, 'linked-ext'), symlinkType)

    const controller = createContentMapperController()
    await controller.handleMessage({
      jsonrpc: '2.0',
      id: 1,
      method: 'openProject',
      params: {
        configFileName: path.join(realRoot, 'tsconfig.json'),
        projectHandle: 'ext-proj',
        compilerOptions: {},
      },
    })

    const externalUnsaved = path.join(realRoot, 'linked-ext/src/UnsavedLib.vue')
    expect(fs.existsSync(externalUnsaved)).toBe(false)
    const resp = (await controller.handleMessage({
      jsonrpc: '2.0',
      id: 2,
      method: 'transform',
      params: {
        fileName: externalUnsaved,
        content: `<script setup lang="ts">\nconst secret = 1\ndefineProps<{ title: string }>()\n</script>\n<template><p>{{ title }} {{ secret }}</p></template>\n`,
        projectHandle: 'ext-proj',
      },
    })) as { result: TransformResult }

    expect(resp.result.text).toContain('title: string')
    expect(resp.result.text).not.toContain('const secret')
    expect(resp.result.supplemental).toBeUndefined()
  })
})
