import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ContentMapperProjectManager } from '../../src/content-mapper/project.js'
import { CONTENT_MAPPER_INTERNAL_ERROR_CODE } from '../../src/content-mapper/protocol.js'
import { generateRoutesDtsContent } from '../../src/routing/routes-dts.js'

const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), prefix))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  vi.restoreAllMocks()
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('Content Mapper long-lived cache invalidation & supplemental snapshot', () => {
  it('resolves newly created type module after an initial miss and notices deleted targets', () => {
    const dir = makeTempDir('vst-cm-neg-cache-')
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'tsconfig.json'), '{}', 'utf-8')
    fs.writeFileSync(
      path.join(dir, 'src/existing.ts'),
      'export interface Sibling { ok: boolean }\n',
    )

    const cardPath = path.join(dir, 'src/Card.vue')
    const cardSource = `<script setup lang="ts">
import type { User } from './types'
defineProps<User>()
</script>
<template><div>{{ name }} ({{ role }})</div></template>
`
    fs.writeFileSync(cardPath, cardSource, 'utf-8')

    const manager = new ContentMapperProjectManager()
    manager.openProject({
      configFileName: path.join(dir, 'tsconfig.json'),
      projectHandle: 'p-neg',
      compilerOptions: {},
    })
    const project = manager.getProject('p-neg')!

    // Populate oxc-resolver's directory cache with an existing sibling first.
    expect(project.resolver.resolveTypeImport?.('./existing', cardPath)).toBe(
      path.join(dir, 'src/existing.ts'),
    )

    // Step 1: Transform Card.vue BEFORE src/types.ts exists.
    const before = manager.transform(
      { fileName: cardPath, content: cardSource, projectHandle: 'p-neg' },
      'utf-16',
    )
    expect(project.resolver.resolveTypeImport?.('./types', cardPath)).toBeNull()
    expect(before.text).not.toMatch(/\bname\b.*__vstProps/)

    // Step 2: Create src/types.ts and re-transform Card.vue in the SAME session.
    const typesPath = path.join(dir, 'src/types.ts')
    fs.writeFileSync(
      typesPath,
      'export interface User {\n  name: string\n  role: string\n}\n',
      'utf-8',
    )
    const after = manager.transform(
      { fileName: cardPath, content: cardSource, projectHandle: 'p-neg' },
      'utf-16',
    )
    expect(project.resolver.resolveTypeImport?.('./types', cardPath)).toBe(typesPath)
    expect(after.text).toContain('name')
    expect(after.text).toContain('role')
    expect(after.text).not.toBe(before.text)

    // Step 3: Deleting src/types.ts invalidates the cached positive path immediately.
    fs.unlinkSync(typesPath)
    expect(project.resolver.resolveTypeImport?.('./types', cardPath)).toBeNull()
  })

  it('never permanently caches missing framework package and re-validates deleted package.json', () => {
    const dir = makeTempDir('vst-cm-fw-cache-')
    fs.mkdirSync(path.join(dir, 'src'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'tsconfig.json'), '{}', 'utf-8')
    const sfcPath = path.join(dir, 'src/Box.vue')
    const sfcSource = `<script setup lang="ts">\nconst msg = 'hi'\n</script>\n<template><p>{{ msg }}</p></template>\n`

    const manager = new ContentMapperProjectManager()
    manager.openProject({
      configFileName: path.join(dir, 'tsconfig.json'),
      projectHandle: 'p-fw',
      compilerOptions: {},
    })

    // First transform before node_modules/vite-plugin-vue-static exists -> falls back to @vue-static-template/core/reactivity.
    const r1 = manager.transform(
      { fileName: sfcPath, content: sfcSource, projectHandle: 'p-fw' },
      'utf-16',
    )
    expect(r1.text).toContain('@vue-static-template/core/reactivity')

    // Install vite-plugin-vue-static/package.json later in the same long-lived session.
    const pkgDir = path.join(dir, 'node_modules/vite-plugin-vue-static')
    fs.mkdirSync(pkgDir, { recursive: true })
    const pkgJson = path.join(pkgDir, 'package.json')
    fs.writeFileSync(pkgJson, JSON.stringify({ name: 'vite-plugin-vue-static' }), 'utf-8')

    const r2 = manager.transform(
      { fileName: sfcPath, content: sfcSource, projectHandle: 'p-fw' },
      'utf-16',
    )
    expect(r2.text).toContain('vite-plugin-vue-static/reactivity')

    // Removing the package invalidates the positive cache entry.
    fs.unlinkSync(pkgJson)
    const r3 = manager.transform(
      { fileName: sfcPath, content: sfcSource, projectHandle: 'p-fw' },
      'utf-16',
    )
    expect(r3.text).toContain('@vue-static-template/core/reactivity')
  })

  it('caches cold-start supplemental routes by pagesRoot snapshot and clears when routes.d.ts appears', () => {
    const dir = makeTempDir('vst-cm-supp-cache-')
    fs.mkdirSync(path.join(dir, 'src/pages/blog'), { recursive: true })
    fs.writeFileSync(path.join(dir, 'tsconfig.json'), '{}', 'utf-8')
    const homePath = path.join(dir, 'src/pages/index.vue')
    const homeSource = `<template><main>Home</main></template>\n`
    fs.writeFileSync(homePath, homeSource, 'utf-8')
    fs.writeFileSync(path.join(dir, 'src/pages/blog/index.vue'), '<template><p>Blog</p></template>')

    const manager = new ContentMapperProjectManager()
    manager.openProject({
      configFileName: path.join(dir, 'tsconfig.json'),
      projectHandle: 'p-supp',
      compilerOptions: {},
    })
    const project = manager.getProject('p-supp')!

    const t1 = manager.transform(
      { fileName: homePath, content: homeSource, projectHandle: 'p-supp' },
      'utf-16',
    )
    const firstCache = project.supplementalRoutesCache
    expect(firstCache?.dts).toContain('"/"')
    expect(firstCache?.dts).toContain('"/blog/"')
    expect(t1.supplemental?.[0]?.text).toBe(firstCache?.dts)

    // Repeated transform with unchanged pagesRoot reuses the exact cached object & string.
    const t2 = manager.transform(
      { fileName: homePath, content: homeSource, projectHandle: 'p-supp' },
      'utf-16',
    )
    expect(project.supplementalRoutesCache).toBe(firstCache)
    expect(t2.supplemental?.[0]?.text).toBe(firstCache?.dts)

    // Adding a nested page invalidates the snapshot immediately.
    fs.writeFileSync(
      path.join(dir, 'src/pages/blog/hello.vue'),
      '<template><p>Hello</p></template>',
    )
    const t3 = manager.transform(
      { fileName: homePath, content: homeSource, projectHandle: 'p-supp' },
      'utf-16',
    )
    expect(project.supplementalRoutesCache).not.toBe(firstCache)
    expect(t3.supplemental?.[0]?.text).toContain('"/blog/hello"')

    // Creating .vue-static/routes.d.ts clears the cache and stops emitting supplemental.
    fs.mkdirSync(path.join(dir, '.vue-static'), { recursive: true })
    fs.writeFileSync(
      path.join(dir, '.vue-static/routes.d.ts'),
      generateRoutesDtsContent(['/', '/blog/', '/blog/hello']),
      'utf-8',
    )
    const t4 = manager.transform(
      { fileName: homePath, content: homeSource, projectHandle: 'p-supp' },
      'utf-16',
    )
    expect(t4.supplemental).toBeUndefined()
    expect(project.supplementalRoutesCache).toBeUndefined()
  })

  it('batches cold-start pagesRoot scans across 15 files, invalidates immediately on unseen page, and yields to routes.d.ts within TTL', () => {
    const dir = makeTempDir('vst-cm-batch-ttl-')
    const pagesDir = path.join(dir, 'src/pages')
    const componentsDir = path.join(dir, 'src/components')
    fs.mkdirSync(pagesDir, { recursive: true })
    fs.mkdirSync(componentsDir, { recursive: true })
    fs.writeFileSync(path.join(dir, 'tsconfig.json'), '{}', 'utf-8')

    const files: Array<{ filePath: string; content: string }> = []
    for (let i = 1; i <= 10; i++) {
      const filePath = path.join(pagesDir, `page-${i}.vue`)
      const content = `<template><main>Page ${i}</main></template>\n`
      fs.writeFileSync(filePath, content, 'utf-8')
      files.push({ filePath, content })
    }
    for (let i = 1; i <= 5; i++) {
      const filePath = path.join(componentsDir, `Comp${i}.vue`)
      const content = `<template><span>Comp ${i}</span></template>\n`
      fs.writeFileSync(filePath, content, 'utf-8')
      files.push({ filePath, content })
    }

    const manager = new ContentMapperProjectManager()
    manager.openProject({
      configFileName: path.join(dir, 'tsconfig.json'),
      projectHandle: 'p-batch',
      compilerOptions: {},
    })
    const project = manager.getProject('p-batch')!

    let fakeNow = 10_000
    vi.spyOn(Date, 'now').mockImplementation(() => fakeNow)
    const readdirSpy = vi.spyOn(fs, 'readdirSync')

    // Cold-start transforming 15 .vue files in rapid succession scans pagesRoot only once (initial build).
    const firstRes = manager.transform(
      { fileName: files[0]!.filePath, content: files[0]!.content, projectHandle: 'p-batch' },
      'utf-16',
    )
    expect(firstRes.supplemental?.[0]?.text).toContain('"/page-1"')
    expect(firstRes.supplemental?.[0]?.text).toContain('"/page-10"')
    const callsAfterFirst = readdirSpy.mock.calls.length
    expect(callsAfterFirst).toBeLessThanOrEqual(2)

    for (let i = 1; i < files.length; i++) {
      fakeNow += 5
      const res = manager.transform(
        { fileName: files[i]!.filePath, content: files[i]!.content, projectHandle: 'p-batch' },
        'utf-16',
      )
      expect(res.supplemental?.[0]?.text).toBe(firstRes.supplemental?.[0]?.text)
    }
    expect(readdirSpy).toHaveBeenCalledTimes(callsAfterFirst)

    // Transforming a newly created page under src/pages/ immediately invalidates without waiting for TTL.
    fakeNow += 5
    const newPagePath = path.join(pagesDir, 'fresh.vue')
    const newPageContent = '<template><article>Fresh</article></template>\n'
    fs.writeFileSync(newPagePath, newPageContent, 'utf-8')
    const freshRes = manager.transform(
      { fileName: newPagePath, content: newPageContent, projectHandle: 'p-batch' },
      'utf-16',
    )
    expect(freshRes.supplemental?.[0]?.text).toContain('"/fresh"')
    const callsAfterFresh = readdirSpy.mock.calls.length
    expect(callsAfterFresh).toBeGreaterThan(callsAfterFirst)

    // After TTL expires with unchanged pagesRoot, one re-check refreshes checkedAt so the next burst reuses cache.
    fakeNow += 300
    const burstRes1 = manager.transform(
      { fileName: files[0]!.filePath, content: files[0]!.content, projectHandle: 'p-batch' },
      'utf-16',
    )
    expect(burstRes1.supplemental?.[0]?.text).toContain('"/fresh"')
    const callsAfterRefresh = readdirSpy.mock.calls.length
    expect(callsAfterRefresh).toBe(callsAfterFresh + 1)

    fakeNow += 5
    const burstRes2 = manager.transform(
      { fileName: files[1]!.filePath, content: files[1]!.content, projectHandle: 'p-batch' },
      'utf-16',
    )
    expect(burstRes2.supplemental?.[0]?.text).toBe(burstRes1.supplemental?.[0]?.text)
    expect(readdirSpy).toHaveBeenCalledTimes(callsAfterRefresh)

    // Creating .vue-static/routes.d.ts on disk immediately returns undefined supplemental even within TTL.
    fakeNow += 5
    fs.mkdirSync(path.join(dir, '.vue-static'), { recursive: true })
    fs.writeFileSync(
      path.join(dir, '.vue-static/routes.d.ts'),
      generateRoutesDtsContent(['/page-1', '/fresh']),
      'utf-8',
    )
    const diskRes = manager.transform(
      { fileName: files[2]!.filePath, content: files[2]!.content, projectHandle: 'p-batch' },
      'utf-16',
    )
    expect(diskRes.supplemental).toBeUndefined()
    expect(project.supplementalRoutesCache).toBeUndefined()
    expect(readdirSpy).toHaveBeenCalledTimes(callsAfterRefresh)
  })

  it('surfaces unexpected internal compiler exceptions via TransformResult.diagnostics while keeping tolerant typing diagnostic-free', () => {
    const crashingManager = new ContentMapperProjectManager({
      generateVirtualTs: () => {
        throw new Error('Unexpected AST invariant failure')
      },
    })
    crashingManager.openProject({
      configFileName: '',
      projectHandle: 'p-crash',
      compilerOptions: {},
    })

    const crashRes = crashingManager.transform(
      {
        fileName: '/workspace/src/Crash.vue',
        content: '<template><p>Hi</p></template>\n',
        projectHandle: 'p-crash',
      },
      'utf-16',
    )
    expect(crashRes.extension).toBe('.ts')
    expect(crashRes.text).toContain('export default')
    expect(crashRes.mappings).toEqual([])
    expect(crashRes.diagnostics).toHaveLength(1)
    const diag = crashRes.diagnostics![0]!
    expect(diag).toEqual({
      messageText: 'Vue Static Content Mapper internal error: Unexpected AST invariant failure',
      start: 0,
      length: 0,
      code: CONTENT_MAPPER_INTERNAL_ERROR_CODE,
    })
    expect(Object.keys(diag).sort()).toEqual(['code', 'length', 'messageText', 'start'])

    // Normal incomplete user typing still yields zero mapper diagnostics.
    const normalManager = new ContentMapperProjectManager()
    normalManager.openProject({
      configFileName: '',
      projectHandle: 'p-ok',
      compilerOptions: {},
    })
    const typingRes = normalManager.transform(
      {
        fileName: '/workspace/src/Typing.vue',
        content: `<script setup lang="ts">\nconst user = { name: 'Ada' }\n</script>\n<template><p>{{ user. }}</p></template>\n`,
        projectHandle: 'p-ok',
      },
      'utf-16',
    )
    expect(typingRes.extension).toBe('.ts')
    expect(typingRes.text).toContain('user.')
    expect(typingRes.diagnostics).toBeUndefined()
  })
})
