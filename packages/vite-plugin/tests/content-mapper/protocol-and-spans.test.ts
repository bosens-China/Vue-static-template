import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { afterEach, describe, expect, it } from 'vitest'
import {
  createContentMapperController,
  type ContentMapperController,
} from '../../src/content-mapper/handler.js'
import {
  ContentLengthFrameParser,
  JSON_RPC_INVALID_PARAMS,
  JSON_RPC_METHOD_NOT_FOUND,
  SPAN_MAP_KIND,
  encodeJsonRpcMessage,
  startContentMapperServer,
  type InitializeResult,
  type JsonRpcResponse,
  type PositionEncoding,
  type SpanMapSegment,
  type TransformResult,
} from '../../src/content-mapper/protocol.js'
import { encodeContentMapperSpans } from '../../src/content-mapper/spans.js'

const tempDirs: string[] = []
const pluginRoot = path.resolve(import.meta.dirname, '../..')

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), prefix))
  tempDirs.push(dir)
  return dir
}

function callRpc(
  controller: ContentMapperController,
  id: number,
  method: string,
  params: Record<string, unknown>,
) {
  return controller.handleMessage({ jsonrpc: '2.0', id, method, params })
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
  for (const seg of mappings) {
    const [vStart, vLen, oStart, oLen, kind] = seg
    expect(vStart).toBeGreaterThanOrEqual(prevVirtualEnd)
    expect(vLen).toBeGreaterThan(0)
    expect(vStart + vLen).toBeLessThanOrEqual(virtualMax)
    expect(oStart).toBeGreaterThanOrEqual(0)
    expect(oLen).toBeGreaterThan(0)
    expect(oStart + oLen).toBeLessThanOrEqual(originalMax)
    expect([SPAN_MAP_KIND.Verbatim, SPAN_MAP_KIND.Atom, SPAN_MAP_KIND.Alias]).toContain(kind)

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

describe('ContentLengthFrameParser & stdio framing', () => {
  it('decodes fragmented multi-byte UTF-8 frames and multiple frames in one chunk', () => {
    const parser = new ContentLengthFrameParser()
    const msg1 = { jsonrpc: '2.0', id: 1, method: 'ping', params: { text: '你好 🚀 Vue' } }
    const msg2 = { jsonrpc: '2.0', id: 2, method: 'pong' }
    const combined = Buffer.concat([encodeJsonRpcMessage(msg1), encodeJsonRpcMessage(msg2)])

    const decoded: unknown[] = []
    for (let i = 0; i < combined.length; i += 7) {
      for (const frame of parser.push(combined.subarray(i, i + 7))) {
        decoded.push(JSON.parse(frame.toString('utf8')))
      }
    }
    expect(decoded).toEqual([msg1, msg2])
  })

  it('serves JSON-RPC requests over stdio streams without writing logs', async () => {
    const input = new PassThrough()
    const output = new PassThrough()
    const outChunks: Buffer[] = []
    output.on('data', (chunk: Buffer) => outChunks.push(chunk))

    const controller = createContentMapperController()
    const serverPromise = startContentMapperServer(input, output, controller.handleMessage)

    input.write(
      encodeJsonRpcMessage({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { positionEncodings: ['utf-8', 'utf-16'] },
      }),
    )
    // Notification without id should produce no response.
    input.write(encodeJsonRpcMessage({ jsonrpc: '2.0', method: '$/cancelRequest', params: {} }))
    input.write(
      encodeJsonRpcMessage({
        jsonrpc: '2.0',
        id: 2,
        method: 'unknownMethod',
        params: {},
      }),
    )
    input.end()
    await serverPromise

    const parser = new ContentLengthFrameParser()
    const responses = parser
      .push(Buffer.concat(outChunks))
      .map((buf) => JSON.parse(buf.toString('utf8')) as JsonRpcResponse)

    expect(responses).toHaveLength(2)
    expect(responses[0]).toEqual({
      jsonrpc: '2.0',
      id: 1,
      result: { positionEncoding: 'utf-16', diagnosticSource: 'vue-static' },
    })
    expect(responses[1]).toMatchObject({
      jsonrpc: '2.0',
      id: 2,
      error: { code: JSON_RPC_METHOD_NOT_FOUND },
    })
  })
})

describe('Content Mapper JSON-RPC controller', () => {
  it('negotiates position encoding and rejects unsupported encodings', async () => {
    const c1 = createContentMapperController()
    const r1 = (await c1.handleMessage({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { positionEncodings: ['utf-8', 'utf-16'] },
    })) as { result: InitializeResult }
    expect(r1.result).toEqual({ positionEncoding: 'utf-16', diagnosticSource: 'vue-static' })

    const c2 = createContentMapperController()
    const r2 = (await c2.handleMessage({
      jsonrpc: '2.0',
      id: 2,
      method: 'initialize',
      params: { positionEncodings: ['utf-8'] },
    })) as { result: InitializeResult }
    expect(r2.result).toEqual({ positionEncoding: 'utf-8', diagnosticSource: 'vue-static' })

    const r3 = (await c2.handleMessage({
      jsonrpc: '2.0',
      id: 3,
      method: 'initialize',
      params: { positionEncodings: [] },
    })) as { error: { code: number } }
    expect(r3.error.code).toBe(JSON_RPC_INVALID_PARAMS)
  })

  it('tracks multiple concurrent projects, detects frameworkTypesPackage, and provides in-memory supplemental routes without clobbering disk', async () => {
    const projA = makeTempDir('vst-cm-projA-')
    const projB = makeTempDir('vst-cm-projB-')
    fs.mkdirSync(path.join(projA, 'src/pages/blog'), { recursive: true })
    fs.writeFileSync(path.join(projA, 'src/pages/index.vue'), '<template><p>Home</p></template>\n')
    fs.writeFileSync(
      path.join(projA, 'src/pages/blog/[slug].vue'),
      '<template><p>Post</p></template>\n',
    )
    fs.writeFileSync(path.join(projA, 'src/pages/blog/welcome.md'), '# Welcome\n')
    fs.mkdirSync(path.join(projA, 'node_modules'), { recursive: true })
    fs.symlinkSync(
      pluginRoot,
      path.join(projA, 'node_modules/vite-plugin-vue-static'),
      process.platform === 'win32' ? 'junction' : 'dir',
    )

    const controller = createContentMapperController()
    const openA = await callRpc(controller, 1, 'openProject', {
      configFileName: path.join(projA, 'tsconfig.json'),
      projectHandle: 'proj-a',
      compilerOptions: {},
    })
    const openB = await callRpc(controller, 2, 'openProject', {
      configFileName: path.join(projB, 'tsconfig.json'),
      projectHandle: 'proj-b',
      compilerOptions: {},
    })

    expect(openA).toEqual({ jsonrpc: '2.0', id: 1, result: {} })
    expect(openB).toEqual({ jsonrpc: '2.0', id: 2, result: {} })
    expect(controller.projectManager.getProject('proj-a')?.frameworkTypesPackage).toBe(
      'vite-plugin-vue-static/reactivity',
    )
    expect(controller.projectManager.getProject('proj-b')?.frameworkTypesPackage).toBe(
      '@vue-static-template/core/reactivity',
    )

    // Cold-start must NOT write .vue-static/routes.d.ts to disk; instead inject via supplemental.
    expect(fs.existsSync(path.join(projA, '.vue-static/routes.d.ts'))).toBe(false)
    expect(fs.existsSync(path.join(projB, '.vue-static/routes.d.ts'))).toBe(false)

    const transformA = (await callRpc(controller, 3, 'transform', {
      fileName: path.join(projA, 'src/pages/index.vue'),
      content: '<template><p>Home</p></template>\n',
      projectHandle: 'proj-a',
    })) as { result: TransformResult }
    expect(transformA.result.supplemental).toHaveLength(1)
    const suppText = transformA.result.supplemental![0]!.text
    expect(suppText).toContain('"/"')
    expect(suppText).toContain('"/blog/[slug]"')
    expect(suppText).toContain('"/blog/welcome"')

    const closeA = await callRpc(controller, 4, 'closeProject', { projectHandle: 'proj-a' })
    expect(closeA).toEqual({ jsonrpc: '2.0', id: 4, result: null })
    expect(controller.projectManager.getProject('proj-a')).toBeUndefined()
    expect(controller.projectManager.getProject('proj-b')).toBeDefined()
  })

  it('produces monotonic disjoint UTF-16 and UTF-8 mappings with CJK/emoji and uses declarationOnly for node_modules', async () => {
    const sampleSfc = `<script setup lang="ts">
import Child from './Child.vue'
const greeting = '你好 🚀 世界'
const user = { age: 42 }
defineProps<{ label: string }>()
</script>
<template>
  <div>{{ greeting }} {{ user.age }}</div>
  <Child :count="user.age" />
</template>
`
    for (const encoding of ['utf-16', 'utf-8'] as const) {
      const controller = createContentMapperController()
      await callRpc(controller, 1, 'initialize', { positionEncodings: [encoding] })
      await callRpc(controller, 2, 'openProject', {
        configFileName: '',
        projectHandle: 'p1',
        compilerOptions: {},
      })
      const resp = (await callRpc(controller, 3, 'transform', {
        fileName: '/workspace/src/App.vue',
        content: sampleSfc,
        projectHandle: 'p1',
      })) as { result: TransformResult }

      expect(resp.result.extension).toBe('.ts')
      expect(resp.result.diagnostics).toBeUndefined()
      expect(resp.result.mappings).toBeDefined()
      expect(resp.result.mappings!.length).toBeGreaterThan(0)
      assertValidSpanMap(resp.result.text, sampleSfc, resp.result.mappings!, encoding)

      // Verify `user.age` appears as a Verbatim segment at its exact encoded offset.
      const expectedOrigOffset =
        encoding === 'utf-8'
          ? Buffer.byteLength(sampleSfc.slice(0, sampleSfc.indexOf('user.age')), 'utf8')
          : sampleSfc.indexOf('user.age')
      const expectedLen = Buffer.byteLength('user.age', 'utf8')
      const hasUserAgeVerbatim = resp.result.mappings!.some(
        ([, vLen, oStart, oLen, kind]) =>
          kind === SPAN_MAP_KIND.Verbatim &&
          oStart <= expectedOrigOffset &&
          oStart + oLen >= expectedOrigOffset + expectedLen &&
          vLen === oLen,
      )
      expect(hasUserAgeVerbatim).toBe(true)

      // Verify `node_modules` files emit declarationOnly output without template check block.
      const nmResp = (await callRpc(controller, 4, 'transform', {
        fileName: '/workspace/node_modules/my-ui/Button.vue',
        content: sampleSfc,
        projectHandle: 'p1',
      })) as { result: TransformResult }

      expect(nmResp.result.text).toContain('label: string')
      expect(nmResp.result.text).not.toContain('__vstRenderComp(Child)')
      expect(nmResp.result.text).not.toContain('const greeting')
      assertValidSpanMap(nmResp.result.text, sampleSfc, nmResp.result.mappings!, encoding)
    }
  })

  it('never emits checkSfc lint rules as mapper diagnostics and recovers from catastrophic parse failures', async () => {
    const controller = createContentMapperController()
    await callRpc(controller, 1, 'openProject', {
      configFileName: '',
      projectHandle: 'p1',
      compilerOptions: {},
    })

    // Invalid per checkSfc (inline arrow handler), but must NOT produce mapper diagnostics.
    const lintViolatingSfc = `<script setup lang="ts">
const count = 1
</script>
<template><button @click="() => count">{{ count }}</button></template>
`
    const lintResp = (await callRpc(controller, 2, 'transform', {
      fileName: '/workspace/src/Lint.vue',
      content: lintViolatingSfc,
      projectHandle: 'p1',
    })) as { result: TransformResult }
    expect(lintResp.result.diagnostics).toBeUndefined()
    expect(lintResp.result.extension).toBe('.ts')

    // Malformed SFC must return a safe fallback module without crashing the server.
    const brokenResp = (await callRpc(controller, 3, 'transform', {
      fileName: '/workspace/src/Broken.vue',
      content: '<script setup lang="ts">const x = {</script><template><div></template>',
      projectHandle: 'p1',
    })) as { result: TransformResult }
    expect(brokenResp.result.extension).toBe('.ts')
    expect(brokenResp.result.text).toContain('export default')
    expect(brokenResp.result.diagnostics).toBeUndefined()

    // Subsequent valid request still works cleanly.
    const okResp = (await callRpc(controller, 4, 'transform', {
      fileName: '/workspace/src/Ok.vue',
      content: '<template><p>ok</p></template>',
      projectHandle: 'p1',
    })) as { result: TransformResult }
    expect(okResp.result.extension).toBe('.ts')
    expect(okResp.result.text).toContain('export default')
  })

  it('transforms incomplete editing expression `{{ user. }}` tolerantly with valid non-overlapping mappings', async () => {
    const incompleteSfc = `<script setup lang="ts">\nconst user = { name: 'Ada', age: 36 }\n</script>\n<template><p>{{ user. }}</p></template>\n`
    const controller = createContentMapperController()
    await callRpc(controller, 1, 'initialize', { positionEncodings: ['utf-16'] })
    await callRpc(controller, 2, 'openProject', {
      configFileName: '',
      projectHandle: 'p1',
      compilerOptions: {},
    })
    const resp = (await callRpc(controller, 3, 'transform', {
      fileName: '/workspace/src/Editing.vue',
      content: incompleteSfc,
      projectHandle: 'p1',
    })) as { result: TransformResult }
    expect(resp.result.extension).toBe('.ts')
    expect(resp.result.diagnostics).toBeUndefined()
    expect(resp.result.text).toContain('user.')
    expect(resp.result.mappings!.length).toBeGreaterThan(0)
    assertValidSpanMap(resp.result.text, incompleteSfc, resp.result.mappings!, 'utf-16')
    const dotOrig = incompleteSfc.indexOf('user.')
    expect(
      resp.result.mappings!.some(
        ([, vLen, oStart, oLen, kind]) =>
          kind === SPAN_MAP_KIND.Verbatim &&
          oStart <= dotOrig &&
          oStart + oLen >= dotOrig + 5 &&
          vLen === oLen,
      ),
    ).toBe(true)
  })

  it('preserves span.exact=false as Atom without splitting original range linearly', () => {
    const virtualCode = '__vst(a, b)'
    const originalSource = '__vst(a, b)'
    const segments = encodeContentMapperSpans(virtualCode, originalSource, [
      { start: 0, end: 11, origStart: 0, origEnd: 11, kind: 'template', exact: false },
      { start: 6, end: 7, origStart: 6, origEnd: 7, kind: 'template', exact: true },
    ])
    expect(segments).toEqual([
      [0, 6, 0, 11, SPAN_MAP_KIND.Atom],
      [6, 1, 6, 1, SPAN_MAP_KIND.Verbatim],
      [7, 4, 0, 11, SPAN_MAP_KIND.Atom],
    ])
  })
})
