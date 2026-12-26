import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import {
  checkSfc,
  findCompileOnlyMacroImports,
  scanModuleMetadata,
} from '@vue-static-template/core'
import { afterEach, describe, expect, it } from 'vitest'
import templateVersions from '../src/template-versions.json'
import { scaffoldProject, toValidPackageName, type TemplateName } from '../src/index.js'
import { formatCdTarget } from '../src/scaffold.js'

const require = createRequire(import.meta.url)
const oxlintBin = path.join(path.dirname(require.resolve('oxlint/package.json')), 'bin/oxlint')
const tscBin = path.join(path.dirname(require.resolve('typescript/package.json')), 'bin/tsc')

const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function collectFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) collectFiles(full, out)
    else if (entry.isFile()) out.push(full)
  }
  return out.sort()
}

function assertGeneratedProjectValid(root: string, template: TemplateName): void {
  const requiredFiles = [
    'AGENTS.md',
    '.oxlintrc.json',
    'tsconfig.json',
    'src/env.d.ts',
    '.gitignore',
    'package.json',
    'vite.config.ts',
    'index.html',
    'public/favicon.svg',
    'src/pages/layout.vue',
    'src/pages/index.vue',
  ]
  for (const rel of requiredFiles) {
    expect(fs.existsSync(path.join(root, rel)), `${template} missing ${rel}`).toBe(true)
  }
  expect(fs.existsSync(path.join(root, 'eslint.config.mjs'))).toBe(false)
  expect(fs.readFileSync(path.join(root, 'index.html'), 'utf-8')).toContain('href="/favicon.svg"')

  const oxlintConfig = JSON.parse(fs.readFileSync(path.join(root, '.oxlintrc.json'), 'utf-8')) as {
    plugins: string[]
    categories: Record<string, string>
    ignorePatterns: string[]
    overrides?: Array<{
      files?: string[]
      jsPlugins?: Array<{ name: string; specifier: string }>
      rules?: Record<string, string>
    }>
  }
  expect(oxlintConfig.plugins).toEqual(['typescript', 'vue'])
  expect(oxlintConfig.categories.correctness).toBe('error')
  expect(oxlintConfig.ignorePatterns).toContain('.vue-static/**')
  expect(oxlintConfig.overrides?.[0]?.jsPlugins?.[0]?.specifier).toBe(
    'vite-plugin-vue-static/oxlint',
  )
  expect(oxlintConfig.overrides?.[0]?.rules?.['vue-static/no-external-compile-macro']).toBe('error')

  const tsconfig = JSON.parse(fs.readFileSync(path.join(root, 'tsconfig.json'), 'utf-8')) as {
    compilerOptions?: {
      allowImportingTsExtensions?: boolean
      resolveJsonModule?: boolean
      noEmit?: boolean
    }
    contentMappers?: Array<{ package: string }>
    include: string[]
  }
  expect(tsconfig.compilerOptions?.noEmit).toBe(true)
  expect(tsconfig.compilerOptions?.allowImportingTsExtensions).toBe(true)
  expect(tsconfig.compilerOptions?.resolveJsonModule).toBe(true)
  expect(tsconfig.contentMappers).toEqual([{ package: 'vite-plugin-vue-static' }])
  expect(tsconfig.include).toContain('.vue-static/**/*.d.ts')

  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf-8')) as {
    scripts: Record<string, string>
    devDependencies: Record<string, string>
  }
  expect(pkg.scripts.check).toBe('vue-static check --full')
  expect(pkg.scripts.lint).toBe('oxlint .')
  expect(pkg.scripts.typecheck).toBe('tsc --noEmit --runExternalCode')
  expect(pkg.scripts.prepare).toBeUndefined()
  expect(pkg.scripts.postinstall).toBeUndefined()
  const verifySteps = pkg.scripts.verify!.split(' && ')
  expect(verifySteps).toHaveLength(4)
  expect(verifySteps.map((step) => step.split(' ').at(-1))).toEqual([
    'check',
    'typecheck',
    'lint',
    'build',
  ])
  for (const step of verifySteps) expect(pkg.scripts[step.split(' ').at(-1)!]).toBeDefined()
  expect(pkg.devDependencies['@vue/reactivity']).toBe('^3.5.13')
  expect(pkg.devDependencies.oxlint).toBe('^1.99.0')
  expect(pkg.devDependencies.eslint).toBeUndefined()
  expect(pkg.devDependencies['typescript-eslint']).toBeUndefined()
  expect(pkg.devDependencies['@vue-static-template/eslint-plugin']).toBeUndefined()
  expect(pkg.devDependencies['vite-plugin-vue-static']).toBe(`^${templateVersions.vitePlugin}`)
  if (template === 'blog') {
    expect(pkg.devDependencies['@vue-static-template/markdown']).toBe(
      `^${templateVersions.markdown}`,
    )
  }

  const files = collectFiles(root)
  const vueFiles = files.filter((f) => f.endsWith('.vue'))
  const scriptFiles = files.filter((f) => /\.[cm]?[jt]s$/.test(f) && !f.endsWith('.d.ts'))

  expect(vueFiles.length).toBeGreaterThan(0)
  for (const vueFile of vueFiles) {
    const source = fs.readFileSync(vueFile, 'utf-8')
    const rel = path.relative(root, vueFile)
    const checked = checkSfc(source, { filename: vueFile })
    expect(checked.errors, `checkSfc errors in ${template}/${rel}`).toEqual([])
  }

  for (const scriptFile of scriptFiles) {
    const source = fs.readFileSync(scriptFile, 'utf-8')
    const rel = path.relative(root, scriptFile)
    const meta = scanModuleMetadata(source)
    expect(meta.hasError, `Syntax error in ${template}/${rel}`).toBe(false)
    expect(
      findCompileOnlyMacroImports(meta.imports),
      `Forbidden macro import in ${template}/${rel}`,
    ).toEqual([])
  }

  const nmDir = path.join(root, 'node_modules')
  const symlinkType = process.platform === 'win32' ? 'junction' : 'dir'
  fs.mkdirSync(path.join(nmDir, '@vue-static-template'), { recursive: true })
  fs.symlinkSync(
    path.resolve(import.meta.dirname, '../../vite-plugin'),
    path.join(nmDir, 'vite-plugin-vue-static'),
    symlinkType,
  )
  fs.symlinkSync(
    path.resolve(import.meta.dirname, '../../core'),
    path.join(nmDir, '@vue-static-template/core'),
    symlinkType,
  )
  fs.symlinkSync(
    path.resolve(import.meta.dirname, '../../markdown'),
    path.join(nmDir, '@vue-static-template/markdown'),
    symlinkType,
  )
  fs.symlinkSync(
    path.resolve(import.meta.dirname, '../../../node_modules/typescript'),
    path.join(nmDir, 'typescript'),
    symlinkType,
  )
  fs.symlinkSync(
    path.resolve(import.meta.dirname, '../../vite-plugin/node_modules/vite'),
    path.join(nmDir, 'vite'),
    symlinkType,
  )
  const lintOut = execFileSync(process.execPath, [oxlintBin, '--deny-warnings', '.'], {
    cwd: root,
    encoding: 'utf-8',
  })
  if (lintOut.trim()) {
    expect(lintOut).toContain('Found 0 warnings and 0 errors.')
  }

  const cliBin = path.resolve(import.meta.dirname, '../../vite-plugin/dist/cli.js')
  const checkOut = execFileSync(process.execPath, [cliBin, 'check', '--full', '--root', root], {
    cwd: root,
    encoding: 'utf-8',
  })
  expect(checkOut).toBeDefined()

  const tcOut = execFileSync(process.execPath, [tscBin, '--noEmit', '--runExternalCode'], {
    cwd: root,
    encoding: 'utf-8',
  })
  expect(tcOut.trim()).toBe('')
}

function assertStreamlinedAgentsMd(agentsMd: string): void {
  const dailyCoreApis = [
    '<template>',
    'definePageMeta',
    'usePage()',
    "href('/route')",
    'defineProps<',
    'defineEmits<',
    'ref()',
    'computed()',
    'useTemplateRef()',
    'vueStatic()',
    'definePaths()',
    'markdown()',
    'getPages()',
  ]
  for (const api of dailyCoreApis) {
    expect(agentsMd, `AGENTS.md missing daily core API ${api}`).toContain(api)
  }
  expect(agentsMd).toContain('https://bosens-china.github.io/Vue-static-template/llms.txt')
  expect(agentsMd).toContain('tsc --noEmit --runExternalCode')
  expect(agentsMd).toContain('oxlint .')
  expect(agentsMd).toContain('vue-static check --full')
  expect(agentsMd).toContain('vite build')
  expect(agentsMd).toContain('vue-static check --full --format json')
  expect(agentsMd).toContain('vue-static inspect --format json')

  const removedWallSymbols = [
    'hydrateOnVisible',
    'hydrateOnIdle',
    'hydrateOnInteraction',
    'hydrateOnMediaQuery',
    'onWatcherCleanup',
    'isRef',
    'unref',
    'toValue',
  ]
  for (const sym of removedWallSymbols) {
    expect(agentsMd, `AGENTS.md should not dump advanced symbol ${sym}`).not.toContain(sym)
  }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('create-vue-static', () => {
  it('normalizes package names safely', () => {
    expect(toValidPackageName('My Cool Site')).toBe('my-cool-site')
    expect(toValidPackageName('..demo_app!!')).toBe('demo-app')
    expect(toValidPackageName('   ')).toBe('vue-static-app')
  })

  it('scaffolds minimal template as true 0 B JS passing check, typecheck, lint, and build', () => {
    const targetDir = path.join(makeTempDir('cvs-minimal-'), 'demo-site')
    const result = scaffoldProject({
      targetDir,
      template: 'minimal',
      packageManager: 'pnpm',
    })

    expect(result.template).toBe('minimal')
    expect(result.packageName).toBe('demo-site')
    expect(fs.existsSync(path.join(targetDir, 'src/components/Counter.vue'))).toBe(false)

    const indexVue = fs.readFileSync(path.join(targetDir, 'src/pages/index.vue'), 'utf-8')
    expect(indexVue).toContain('0 B')
    expect(indexVue).toContain('ref')
    expect(indexVue).toContain('computed')
    expect(indexVue).not.toContain('Counter')

    const agentsMd = fs.readFileSync(path.join(targetDir, 'AGENTS.md'), 'utf-8')
    assertStreamlinedAgentsMd(agentsMd)

    assertGeneratedProjectValid(targetDir, 'minimal')

    const viteBin = path.resolve(
      import.meta.dirname,
      '../../vite-plugin/node_modules/vite/bin/vite.js',
    )
    execFileSync(process.execPath, [viteBin, 'build'], {
      cwd: targetDir,
      encoding: 'utf-8',
    })

    const distDir = path.join(targetDir, 'dist')
    const distFiles = collectFiles(distDir).map((f) => path.relative(distDir, f))
    expect(distFiles).toContain('index.html')
    expect(distFiles.filter((f) => f.endsWith('.js'))).toEqual([])
    const builtHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8')
    expect(builtHtml).not.toContain('<script')
  }, 30_000)

  it('scaffolds blog template with markdown posts and search index passing checkSfc and oxlint', () => {
    const targetDir = path.join(makeTempDir('cvs-blog-'), 'my-blog')
    const result = scaffoldProject({
      targetDir,
      template: 'blog',
      packageManager: 'npm',
    })

    expect(result.template).toBe('blog')
    expect(result.packageName).toBe('my-blog')
    expect(fs.existsSync(path.join(targetDir, 'src/pages/blog/welcome.md'))).toBe(true)
    expect(fs.existsSync(path.join(targetDir, 'src/pages/blog/zero-vdom-architecture.md'))).toBe(
      true,
    )
    expect(fs.existsSync(path.join(targetDir, 'src/pages/search-index.json.ts'))).toBe(true)
    const searchIndexSrc = fs.readFileSync(
      path.join(targetDir, 'src/pages/search-index.json.ts'),
      'utf-8',
    )
    expect(searchIndexSrc).toContain("import posts from '../data/posts'")
    expect(searchIndexSrc).not.toContain('getPages')

    const agentsMd = fs.readFileSync(path.join(targetDir, 'AGENTS.md'), 'utf-8')
    expect(agentsMd).toContain('npm run verify')
    expect(agentsMd).toContain('npm run dev')
    expect(agentsMd).toContain('npm run build')
    assertStreamlinedAgentsMd(agentsMd)

    assertGeneratedProjectValid(targetDir, 'blog')
  })

  it('tailors the verify script to each package manager (check before typecheck)', () => {
    const expected = {
      pnpm: 'pnpm check && pnpm typecheck && pnpm lint && pnpm build',
      npm: 'npm run check && npm run typecheck && npm run lint && npm run build',
      yarn: 'yarn run check && yarn run typecheck && yarn run lint && yarn run build',
    } as const
    for (const pm of ['pnpm', 'npm', 'yarn'] as const) {
      const targetDir = path.join(makeTempDir(`cvs-pm-${pm}-`), 'app')
      scaffoldProject({ targetDir, template: 'minimal', packageManager: pm })
      const pkg = JSON.parse(fs.readFileSync(path.join(targetDir, 'package.json'), 'utf-8')) as {
        scripts: Record<string, string>
      }
      expect(pkg.scripts.verify).toBe(expected[pm])
      const agentsMd = fs.readFileSync(path.join(targetDir, 'AGENTS.md'), 'utf-8')
      expect(agentsMd).toContain(expected[pm].split(' && ')[0]!.replace('check', 'verify'))
    }
  })

  it('refuses to overwrite a non-empty directory without force', () => {
    const dir = makeTempDir('cvs-nonempty-')
    fs.writeFileSync(path.join(dir, 'existing.txt'), 'keep me', 'utf-8')

    expect(() => scaffoldProject({ targetDir: dir, template: 'minimal' })).toThrow(/not empty/)
    expect(() =>
      scaffoldProject({ targetDir: dir, template: 'minimal', force: true }),
    ).not.toThrow()
    expect(fs.existsSync(path.join(dir, 'existing.txt'))).toBe(true)
    expect(fs.existsSync(path.join(dir, 'src/pages/index.vue'))).toBe(true)
  })

  it('formats cd hints cleanly for targets inside and outside cwd', () => {
    const cwd = path.resolve(os.tmpdir(), 'cvs-workspace', 'nested')
    const inside = path.join(cwd, 'my-site')
    const insideWithSpace = path.join(cwd, 'my site')
    const outside = path.resolve(os.tmpdir(), 'vst-e2e', 'minimal')
    const outsideWithSpace = path.resolve(os.tmpdir(), 'vst-e2e', 'my app')

    expect(formatCdTarget(cwd, cwd)).toBeNull()
    expect(formatCdTarget('.', cwd)).toBeNull()
    expect(formatCdTarget(inside, cwd)).toBe('my-site')
    expect(formatCdTarget(insideWithSpace, cwd)).toBe('"my site"')
    expect(formatCdTarget(outside, cwd)).toBe(outside)
    expect(formatCdTarget(outsideWithSpace, cwd)).toBe(`"${outsideWithSpace}"`)
    expect(formatCdTarget(path.dirname(cwd), cwd)).toBe(path.dirname(cwd))
  })

  it('allows explicit .ts and JSON imports under Vite 8 native configLoader alignment', () => {
    const targetDir = path.join(makeTempDir('cvs-native-ts-'), 'native-site')
    scaffoldProject({ targetDir, template: 'minimal', packageManager: 'pnpm' })
    fs.mkdirSync(path.join(targetDir, 'src/utils'), { recursive: true })
    fs.writeFileSync(
      path.join(targetDir, 'src/utils/site-meta.json'),
      JSON.stringify({ title: 'Native Loader' }),
    )
    fs.writeFileSync(
      path.join(targetDir, 'src/utils/helper.ts'),
      `import meta from './site-meta.json' with { type: 'json' }\nexport const siteTitle: string = meta.title\n`,
    )
    fs.writeFileSync(
      path.join(targetDir, 'src/utils/consumer.ts'),
      `import { siteTitle } from './helper.ts'\nexport const heading: string = siteTitle\n`,
    )
    assertGeneratedProjectValid(targetDir, 'minimal')
  }, 30_000)
})
