import { expect } from 'vitest'
import {
  compilePage,
  compileSfc,
  type CompilePageResult,
  type CompileWarning,
  type CompiledComponent,
} from '../../../src/index.js'
import * as domRuntime from '../../../src/runtime/dom/index.js'
import * as reactivityRuntime from '../../../src/runtime/reactivity.js'
import { createMemoryResolver } from '../../helpers.js'
import { MiniDocument, type MiniNode } from '../dom-harness.js'

export interface MountedApp {
  doc: MiniDocument
  html: string
  js: string
  warnings: CompileWarning[]
  npmImports: string[]
  consoleWarnings: string[]
}

export function forceSignalSfc(source: string): string {
  return source.replace(/<\/script>/, `\nwatchEffect(() => {})\n</script>`)
}

function createDomRuntimeShim(consoleWarnings: string[]): Record<string, unknown> {
  return {
    ...(domRuntime as unknown as Record<string, unknown>),
    reconcileKeyed: (...args: Parameters<typeof domRuntime.reconcileKeyed>) => {
      const origWarn = console.warn
      console.warn = (...wArgs: unknown[]) => consoleWarnings.push(wArgs.map(String).join(' '))
      try {
        return domRuntime.reconcileKeyed(...args)
      } finally {
        console.warn = origWarn
      }
    },
  }
}

export function executeSingleModuleJs(
  js: string,
  doc: MiniDocument,
  extraGlobals: Record<string, unknown> = {},
): string[] {
  const consoleWarnings: string[] = []
  const fakeConsole = {
    ...console,
    warn: (...args: unknown[]) => consoleWarnings.push(args.map(String).join(' ')),
  }
  const domShim = createDomRuntimeShim(consoleWarnings)
  const imported: Record<string, unknown> = {
    ...(reactivityRuntime as unknown as Record<string, unknown>),
  }
  const stripped = js.replace(
    /^\s*import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]\s*;?\s*$/gm,
    (_m, specs: string, spec: string) => {
      const mod = spec.includes('@vue-static-template/core/reactivity')
        ? (reactivityRuntime as unknown as Record<string, unknown>)
        : spec.includes('@vue-static-template/core/dom')
          ? domShim
          : null
      if (mod) {
        for (const part of specs.split(',')) {
          const [rawName, rawAlias] = part.trim().split(/\s+as\s+/)
          const name = rawName!.trim()
          const alias = (rawAlias ?? name).trim()
          imported[alias] = mod[name]
        }
      }
      return ''
    },
  )
  for (const k of Object.keys(extraGlobals)) delete imported[k]
  const rKeys = Object.keys(imported)
  const rVals = rKeys.map((k) => imported[k])
  const gKeys = Object.keys(extraGlobals)
  const gVals = gKeys.map((k) => extraGlobals[k])
  const fn = new Function('document', 'console', ...rKeys, ...gKeys, stripped) as (
    ...args: unknown[]
  ) => void
  fn(doc, fakeConsole, ...rVals, ...gVals)
  return consoleWarnings
}

export async function mountCompiledSfc(
  source: string,
  filePath = '/src/App.vue',
  extraGlobals: Record<string, unknown> = {},
): Promise<MountedApp & { compiled: CompiledComponent }> {
  const compiled = await compileSfc(source, filePath, { format: false })
  const doc = new MiniDocument(compiled.html)
  doc.createElementCalls = 0
  const consoleWarnings = compiled.js ? executeSingleModuleJs(compiled.js, doc, extraGlobals) : []
  const usesReactivity = compiled.js.includes('@vue-static-template/core/reactivity')
  const usesDom = compiled.js.includes('@vue-static-template/core/dom')
  const npmImports: string[] = []
  if (usesDom) npmImports.push('@vue-static-template/core/dom')
  if (usesReactivity) npmImports.push('@vue-static-template/core/reactivity')
  return {
    doc,
    compiled,
    html: compiled.html,
    js: compiled.js,
    warnings: [],
    npmImports,
    consoleWarnings,
  }
}

export function executeCompiledPageResult(
  pageResult: CompilePageResult,
  files: Record<string, string> = {},
  extraGlobals: Record<string, unknown> = {},
): MountedApp & { pageResult: CompilePageResult } {
  const doc = new MiniDocument(pageResult.html)
  doc.createElementCalls = 0
  const consoleWarnings: string[] = []
  const fakeConsole = {
    ...console,
    warn: (...args: unknown[]) => consoleWarnings.push(args.map(String).join(' ')),
  }

  const domShim = createDomRuntimeShim(consoleWarnings)
  const exportsByPath = new Map<string, Record<string, unknown>>()
  const compScripts = pageResult.scripts.filter((s) =>
    s.fileName.startsWith('assets/js/components/'),
  )
  const localMods = pageResult.localModules ?? []
  const pageScript = pageResult.scripts.find((s) => s.fileName.startsWith('assets/js/pages/'))

  const evalMod = (fileName: string, code: string): void => {
    const imported: Record<string, unknown> = {}
    const stripped = code
      .replace(
        /^\s*import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]\s*;?\s*$/gm,
        (_m, specs: string, spec: string) => {
          const mod = spec.includes('@vue-static-template/core/reactivity')
            ? (reactivityRuntime as unknown as Record<string, unknown>)
            : spec.includes('@vue-static-template/core/dom')
              ? domShim
              : (exportsByPath.get(spec.replace(/^(?:\.\.\/)+|^\.\//, '')) ?? {})
          for (const part of specs.split(',')) {
            const [rawName, rawAlias] = part.trim().split(/\s+as\s+/)
            const name = rawName!.trim()
            imported[(rawAlias ?? name).trim()] = mod[name]
          }
          return ''
        },
      )
      .replace(/export\s+function\s+([A-Za-z_$][\w$]*)/g, 'const $1 = __exports.$1 = function $1')
      .replace(/export\s+const\s+([A-Za-z_$][\w$]*)/g, 'const $1 = __exports.$1')

    const __exports: Record<string, unknown> = {}
    const fn = new Function(
      'document',
      'console',
      '__exports',
      ...Object.keys(imported),
      ...Object.keys(extraGlobals),
      stripped,
    ) as (...args: unknown[]) => void
    fn(doc, fakeConsole, __exports, ...Object.values(imported), ...Object.values(extraGlobals))
    exportsByPath.set(fileName.replace(/^assets\/js\//, ''), __exports)
    exportsByPath.set(fileName.replace(/^assets\/js\/components\//, 'components/'), __exports)
    exportsByPath.set(fileName.replace(/^assets\/js\/components\//, ''), __exports)
  }

  for (const mod of localMods) evalMod(mod.fileName, files[mod.sourcePath] ?? '')
  const pending = [...compScripts]
  for (let pass = 0; pass <= compScripts.length && pending.length > 0; pass++) {
    for (let i = pending.length - 1; i >= 0; i--) {
      const s = pending[i]!
      const deps = [...s.code.matchAll(/from\s+['"]\.\/([^'"]+\.js)['"]/g)].map((m) => m[1]!)
      if (deps.every((d) => exportsByPath.has(d))) {
        evalMod(s.fileName, s.code)
        pending.splice(i, 1)
      }
    }
  }
  if (pageScript) evalMod(pageScript.fileName, pageScript.code)

  return {
    doc,
    pageResult,
    html: pageResult.html,
    js: pageScript?.code ?? '',
    warnings: pageResult.warnings ?? [],
    npmImports: pageResult.npmImports,
    consoleWarnings,
  }
}

export async function mountCompiledPage(
  files: Record<string, string>,
  entryFile = '/src/pages/index.vue',
  extraGlobals: Record<string, unknown> = {},
): Promise<MountedApp & { pageResult: CompilePageResult }> {
  const resolver = createMemoryResolver(files)
  const pageResult = await compilePage({ entryFile, resolver, format: false })
  return executeCompiledPageResult(pageResult, files, extraGlobals)
}

export function snapshotDom(root: MiniNode): {
  html: string
  text: string
  inputs: Array<{ val: string; checked: boolean }>
} {
  const inputs = root
    .querySelectorAll('input')
    .concat(root.querySelectorAll('textarea'), root.querySelectorAll('select'))
    .map((el) => ({ val: el.value, checked: el.checked }))
  const cleanHtml = root.innerHTML
    .replace(/\sdata-(?:ref|bind|if|list|c|vn)="[^"]*"/g, '')
    .replace(/>\s+</g, '><')
    .trim()
  return { html: cleanHtml, text: root.textContent.trim(), inputs }
}

export async function assertDualModeParity(
  source: string,
  verifyStep: (doc: MiniDocument, mode: 'auto' | 'forced-signal') => void | Promise<void>,
  filePath = '/src/ParityCase.vue',
): Promise<{ autoApp: MountedApp; signalApp: MountedApp }> {
  const autoApp = await mountCompiledSfc(source, filePath)
  const signalApp = await mountCompiledSfc(forceSignalSfc(source), filePath)
  expect(snapshotDom(autoApp.doc.body)).toEqual(snapshotDom(signalApp.doc.body))
  await verifyStep(autoApp.doc, 'auto')
  await verifyStep(signalApp.doc, 'forced-signal')
  expect(snapshotDom(autoApp.doc.body)).toEqual(snapshotDom(signalApp.doc.body))
  return { autoApp, signalApp }
}
