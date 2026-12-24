import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import {
  generateTypecheckHelpersContent,
  generateVirtualTsForSfc,
  type CompileDiagnostic,
} from '@vue-static-template/core'
import { resolveConfig, type ResolvedConfig } from 'vite'
import { normalizeFsPath } from '../path-utils.js'
import { createStaticDataResolver } from '../resolver.js'
import { syncProjectRoutesDts } from '../routing/routes-dts.js'
import type { VueStaticPluginOptions } from '../types.js'
import { collectProjectFiles } from './scan.js'
import {
  canonicalizeFsPath,
  cleanStaleShadowFiles,
  generateAmbientDtsContent,
  parseTscOutput,
  readUserTsconfigInputs,
  resolveFrameworkTypesPackage,
  resolveTscScript,
  toPosixRelativeImport,
  writeIfChanged,
  type ShadowFileRecord,
} from './typecheck-tsc.js'

export interface TypecheckSiteOptions {
  root?: string
  configFile?: string | false
  pluginOptions?: VueStaticPluginOptions
}

export interface TypecheckSiteResult {
  ok: boolean
  filesChecked: number
  vueFilesChecked: number
  errorCount: number
  durationMs: number
  diagnostics: CompileDiagnostic[]
}

const EXT_NOCHECK_HEADER = `// @ts-no` + `check\n`

function isRelativeSpec(specifier: string): boolean {
  return (
    specifier === '.' ||
    specifier === '..' ||
    specifier.startsWith('./') ||
    specifier.startsWith('../')
  )
}

function extractPluginState(config: ResolvedConfig): {
  found: boolean
  options: VueStaticPluginOptions
} {
  for (const plugin of config.plugins) {
    if (plugin.name === 'vite-plugin-vue-static') {
      const api = plugin.api as { getOptions?: () => VueStaticPluginOptions } | undefined
      return { found: true, options: api?.getOptions?.() ?? {} }
    }
  }
  return { found: false, options: {} }
}

export async function typecheckSite(
  options: TypecheckSiteOptions = {},
): Promise<TypecheckSiteResult> {
  const startedAt = Date.now()
  const root = path.resolve(options.root ?? process.cwd())
  const resolvedConfig = await resolveConfig(
    { root, configFile: options.configFile, logLevel: 'silent' },
    'build',
  )
  const pluginState = extractPluginState(resolvedConfig)
  if (!pluginState.found && options.pluginOptions === undefined && options.configFile !== false) {
    const file = resolvedConfig.configFile ?? path.join(resolvedConfig.root, 'vite.config.ts')
    const message = resolvedConfig.configFile
      ? `Vite config "${resolvedConfig.configFile}" does not register \`vite-plugin-vue-static\`.`
      : `No Vite config with \`vite-plugin-vue-static\` found in "${resolvedConfig.root}".`
    return {
      ok: false,
      filesChecked: 0,
      vueFilesChecked: 0,
      errorCount: 1,
      durationMs: Date.now() - startedAt,
      diagnostics: [
        {
          code: 'MISSING_VUE_STATIC_PLUGIN',
          severity: 'error',
          file,
          message,
          hint: 'Register vueStatic() in Vite plugins, e.g. plugins: [vueStatic()].',
        },
      ],
    }
  }
  const pluginOptions: VueStaticPluginOptions = {
    ...pluginState.options,
    ...options.pluginOptions,
  }
  const pagesDirOption = pluginOptions.pagesDir ?? 'src/pages'
  syncProjectRoutesDts({
    root: resolvedConfig.root,
    pagesDirOption,
    extensions: pluginOptions.extensions,
    write: pluginOptions.writeRoutesDts,
  })

  const outDirAbs = path.resolve(resolvedConfig.root, resolvedConfig.build.outDir ?? 'dist')
  const { vueFiles, scriptFiles } = collectProjectFiles(resolvedConfig.root, outDirAbs)
  const vueFileByPath = new Map<string, string>()
  for (const f of vueFiles) {
    vueFileByPath.set(normalizeFsPath(path.resolve(f)), f)
    vueFileByPath.set(normalizeFsPath(canonicalizeFsPath(f)), f)
  }
  const resolver = createStaticDataResolver({
    root: resolvedConfig.root,
    aliases: resolvedConfig.resolve.alias,
  })

  const typecheckDir = path.join(resolvedConfig.root, '.vue-static', 'typecheck')
  const helpersPath = path.join(typecheckDir, '_helpers.ts')
  const ambientPath = path.join(typecheckDir, '_ambient.d.ts')
  const frameworkTypesPackage = resolveFrameworkTypesPackage(resolvedConfig.root)
  writeIfChanged(helpersPath, generateTypecheckHelpersContent(frameworkTypesPackage))
  writeIfChanged(ambientPath, generateAmbientDtsContent(frameworkTypesPackage, resolvedConfig.root))

  const expectedShadowPaths = new Set<string>([
    normalizeFsPath(helpersPath),
    normalizeFsPath(ambientPath),
  ])
  const shadowByPath = new Map<string, ShadowFileRecord>()
  const extShadowBySource = new Map<string, string>()
  const preDiagnostics: CompileDiagnostic[] = []

  const ensureExternalVueDecl = (absVueFile: string, fromShadowDir: string): string | null => {
    const normExt = normalizeFsPath(path.resolve(absVueFile))
    const existing = extShadowBySource.get(normExt)
    if (existing) return toPosixRelativeImport(fromShadowDir, existing)

    let extSource: string
    try {
      extSource = fs.readFileSync(absVueFile, 'utf-8')
    } catch {
      return null
    }
    const hash = crypto.createHash('sha256').update(normExt).digest('hex').slice(0, 8)
    const base = path.basename(absVueFile, '.vue').replace(/[^a-zA-Z0-9_-]/g, '_')
    const extShadowPath = path.join(typecheckDir, '_ext', `${base}-${hash}.vue.ts`)
    const extShadowDir = path.dirname(extShadowPath)
    const extVueDir = path.dirname(absVueFile)

    extShadowBySource.set(normExt, extShadowPath)
    try {
      const extVirtual = generateVirtualTsForSfc(extSource, absVueFile, {
        frameworkTypesPackage,
        helpersImport: toPosixRelativeImport(extShadowDir, helpersPath),
        declarationOnly: true,
        resolver,
        resolveVueImport: (spec) => {
          const resolved = resolver.resolveImport(spec, absVueFile)
          return resolved ? ensureExternalVueDecl(resolved, extShadowDir) : null
        },
        rebaseImport: (spec) => {
          if (isRelativeSpec(spec)) {
            return toPosixRelativeImport(extShadowDir, path.resolve(extVueDir, spec))
          }
          if (
            spec === 'vue' ||
            spec.startsWith('@vue-static-template/') ||
            spec.startsWith('vite-plugin-vue-static')
          ) {
            return null
          }
          const resolved =
            resolver.resolveTypeImport?.(spec, absVueFile) ??
            resolver.resolveImport(spec, absVueFile)
          if (!resolved || resolved.endsWith('.vue')) return null
          return toPosixRelativeImport(extShadowDir, resolved)
        },
      })
      writeIfChanged(extShadowPath, `${EXT_NOCHECK_HEADER}${extVirtual.code}`)
      expectedShadowPaths.add(normalizeFsPath(extShadowPath))
      return toPosixRelativeImport(fromShadowDir, extShadowPath)
    } catch {
      extShadowBySource.delete(normExt)
      return null
    }
  }

  for (const vueFile of vueFiles) {
    let source: string
    try {
      source = fs.readFileSync(vueFile, 'utf-8')
    } catch {
      continue
    }
    const relVue = path.relative(resolvedConfig.root, vueFile)
    if (relVue.startsWith('..') || path.isAbsolute(relVue)) continue
    const shadowPath = path.join(typecheckDir, `${relVue}.ts`)
    const shadowDir = path.dirname(shadowPath)
    const vueDir = path.dirname(vueFile)

    try {
      const virtualRes = generateVirtualTsForSfc(source, vueFile, {
        frameworkTypesPackage,
        helpersImport: toPosixRelativeImport(shadowDir, helpersPath),
        resolver,
        resolveVueImport: (specifier) => {
          const resolved = resolver.resolveImport(specifier, vueFile)
          if (!resolved) return null
          const matchedVue =
            vueFileByPath.get(normalizeFsPath(path.resolve(resolved))) ??
            vueFileByPath.get(normalizeFsPath(canonicalizeFsPath(resolved)))
          if (matchedVue) {
            const relTarget = path.relative(resolvedConfig.root, matchedVue)
            if (relTarget.startsWith('..') || path.isAbsolute(relTarget)) return null
            return toPosixRelativeImport(shadowDir, path.join(typecheckDir, `${relTarget}.ts`))
          }
          return ensureExternalVueDecl(resolved, shadowDir)
        },
        rebaseImport: (specifier) => {
          if (!isRelativeSpec(specifier)) return null
          const absTarget = path.resolve(vueDir, specifier)
          return toPosixRelativeImport(shadowDir, absTarget)
        },
      })
      writeIfChanged(shadowPath, virtualRes.code)
      const normShadow = normalizeFsPath(shadowPath)
      expectedShadowPaths.add(normShadow)
      shadowByPath.set(normShadow, {
        vueFile,
        source,
        shadowPath,
        virtualCode: virtualRes.code,
        spans: virtualRes.spans,
      })
    } catch (err) {
      preDiagnostics.push({
        code: 'SFC_PARSE_ERROR',
        severity: 'error',
        file: vueFile,
        message: err instanceof Error ? err.message : String(err),
      })
    }
  }

  const userTsconfigPath = path.join(resolvedConfig.root, 'tsconfig.json')
  const generatedTsconfigPath = path.join(typecheckDir, 'tsconfig.json')
  expectedShadowPaths.add(normalizeFsPath(generatedTsconfigPath))
  cleanStaleShadowFiles(typecheckDir, expectedShadowPaths)

  const userInputs = readUserTsconfigInputs(userTsconfigPath)
  const hasUserTsconfig = userInputs.extendsPath !== null
  const configBaseDir = userInputs.extendsPath
    ? path.dirname(userInputs.extendsPath)
    : resolvedConfig.root
  const rebase = (pattern: string) =>
    path.isAbsolute(pattern)
      ? pattern
      : normalizeFsPath(path.relative(typecheckDir, path.resolve(configBaseDir, pattern)))
  // `exclude` filters `include` but never `files`, so generated sources cannot be silently skipped.
  const generatedFiles = Array.from(expectedShadowPaths)
    .filter((file) => file.endsWith('.ts'))
    .map((file) => toPosixRelativeImport(typecheckDir, file))
  const routesDts = path.join(typecheckDir, '../routes.d.ts')
  if (fs.existsSync(routesDts)) generatedFiles.push('../routes.d.ts')
  const needsRootDirOverride =
    userInputs.rootDir !== null &&
    (path.relative(userInputs.rootDir, typecheckDir).startsWith('..') ||
      path.isAbsolute(path.relative(userInputs.rootDir, typecheckDir)))
  const tsconfigBody: Record<string, unknown> = {
    ...(userInputs.extendsPath
      ? { extends: toPosixRelativeImport(typecheckDir, userInputs.extendsPath) }
      : {}),
    compilerOptions: {
      ...(hasUserTsconfig
        ? {}
        : {
            target: 'ES2023',
            module: 'ESNext',
            moduleResolution: 'Bundler',
            lib: ['ES2023', 'DOM', 'DOM.Iterable'],
            strict: true,
            skipLibCheck: true,
            isolatedModules: true,
            esModuleInterop: true,
          }),
      noEmit: true,
      composite: false,
      incremental: false,
      allowImportingTsExtensions: true,
      ...(needsRootDirOverride ? { rootDir: '../..' } : {}),
    },
    files: [...new Set([...userInputs.files.map(rebase), ...generatedFiles])],
    include: [...new Set([...userInputs.include.map(rebase), '../**/*.d.ts'])],
    ...(userInputs.usesBroadFallback
      ? {
          exclude: [
            ...new Set([
              ...userInputs.exclude.map(rebase),
              toPosixRelativeImport(typecheckDir, outDirAbs),
              '../../node_modules',
              '../../.vue-static',
            ]),
          ],
        }
      : {}),
  }
  writeIfChanged(generatedTsconfigPath, `${JSON.stringify(tsconfigBody, null, 2)}\n`)

  const tscBin = resolveTscScript(resolvedConfig.root)
  if (!tscBin) {
    throw new Error(
      'Unable to locate TypeScript compiler (`typescript/bin/tsc`). Install `typescript` as a devDependency.',
    )
  }

  const tscCwd = canonicalizeFsPath(resolvedConfig.root)
  const tscConfigPath = canonicalizeFsPath(generatedTsconfigPath)
  const run = spawnSync(process.execPath, [tscBin, '-p', tscConfigPath, '--pretty', 'false'], {
    cwd: tscCwd,
    encoding: 'utf-8',
    maxBuffer: 64 * 1024 * 1024,
  })
  const combinedOutput = `${run.stdout ?? ''}\n${run.stderr ?? ''}`
  const tscDiagnostics = parseTscOutput(
    combinedOutput,
    resolvedConfig.root,
    typecheckDir,
    shadowByPath,
  )
  if (run.error) {
    preDiagnostics.push({
      code: 'TYPECHECK_ERROR',
      severity: 'error',
      file: generatedTsconfigPath,
      message: run.error.message,
    })
  } else if (run.status !== 0 && tscDiagnostics.length === 0 && combinedOutput.trim()) {
    preDiagnostics.push({
      code: 'TYPECHECK_ERROR',
      severity: 'error',
      file: generatedTsconfigPath,
      message: combinedOutput.trim(),
    })
  }

  const diagnostics = [...preDiagnostics, ...tscDiagnostics]
  const errorCount = diagnostics.filter((d) => d.severity === 'error').length
  return {
    ok: errorCount === 0 && run.status === 0,
    filesChecked: vueFiles.length + scriptFiles.length,
    vueFilesChecked: vueFiles.length,
    errorCount,
    durationMs: Date.now() - startedAt,
    diagnostics,
  }
}
