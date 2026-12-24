import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ContentMapperProjectManager } from '../../src/content-mapper/project.js'
import { generateRoutesDtsContent } from '../../src/routing/routes-dts.js'

const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), prefix))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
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
      'utf16',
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
      'utf16',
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
      'utf16',
    )
    expect(r1.text).toContain('@vue-static-template/core/reactivity')

    // Install vite-plugin-vue-static/package.json later in the same long-lived session.
    const pkgDir = path.join(dir, 'node_modules/vite-plugin-vue-static')
    fs.mkdirSync(pkgDir, { recursive: true })
    const pkgJson = path.join(pkgDir, 'package.json')
    fs.writeFileSync(pkgJson, JSON.stringify({ name: 'vite-plugin-vue-static' }), 'utf-8')

    const r2 = manager.transform(
      { fileName: sfcPath, content: sfcSource, projectHandle: 'p-fw' },
      'utf16',
    )
    expect(r2.text).toContain('vite-plugin-vue-static/reactivity')

    // Removing the package invalidates the positive cache entry.
    fs.unlinkSync(pkgJson)
    const r3 = manager.transform(
      { fileName: sfcPath, content: sfcSource, projectHandle: 'p-fw' },
      'utf16',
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
      'utf16',
    )
    const firstCache = project.supplementalRoutesCache
    expect(firstCache?.dts).toContain('"/"')
    expect(firstCache?.dts).toContain('"/blog/"')
    expect(t1.supplemental?.[0]?.text).toBe(firstCache?.dts)

    // Repeated transform with unchanged pagesRoot reuses the exact cached object & string.
    const t2 = manager.transform(
      { fileName: homePath, content: homeSource, projectHandle: 'p-supp' },
      'utf16',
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
      'utf16',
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
      'utf16',
    )
    expect(t4.supplemental).toBeUndefined()
    expect(project.supplementalRoutesCache).toBeUndefined()
  })
})
