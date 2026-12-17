import { fileURLToPath } from 'node:url'
import { build as viteBuild } from 'vite'
import type { CompiledAsset } from '@vue-static-template/core'
import type { Plugin } from 'vite'
import type { VendorBindings } from '../types.js'

const IMPORT_STATEMENT_RE =
  /^\s*import\s+((?:(?!\bfrom\b)[^;])*?)\s+from\s+['"]((?:\.\.?\/)+(?:assets\/js\/)?vendor\/([^'"]+?)\.js)['"]/gm

function parseImportClause(clause: string, target: VendorBindings): void {
  const trimmed = clause.trim()
  if (trimmed.length === 0) {
    return
  }

  if (trimmed.startsWith('*')) {
    target.hasNamespace = true
    return
  }

  const braceStart = trimmed.indexOf('{')
  const braceEnd = trimmed.lastIndexOf('}')

  if (braceStart === -1) {
    target.hasDefault = true
    return
  }

  const beforeBrace = trimmed.slice(0, braceStart).replace(/,\s*$/, '').trim()
  if (beforeBrace.length > 0) {
    target.hasDefault = true
  }

  if (braceEnd > braceStart) {
    const inside = trimmed.slice(braceStart + 1, braceEnd)
    for (const part of inside.split(',')) {
      const cleaned = part.trim()
      if (cleaned.length === 0) {
        continue
      }
      const [importedName] = cleaned.split(/\s+as\s+/)
      if (importedName && importedName.trim().length > 0) {
        target.named.add(importedName.trim())
      }
    }
  }
}

export function collectVendorBindings(
  scripts: CompiledAsset[],
  npmImports: string[],
): VendorBindings[] {
  const map = new Map<string, VendorBindings>()

  const getOrCreate = (pkgName: string, fileName = `${pkgName}.js`): VendorBindings => {
    const existing = map.get(fileName)
    if (existing) {
      return existing
    }
    const created: VendorBindings = {
      pkgName,
      fileName,
      named: new Set<string>(),
      hasDefault: false,
      hasNamespace: false,
    }
    map.set(fileName, created)
    return created
  }

  for (const pkg of npmImports) {
    getOrCreate(pkg, `${pkg}.js`)
  }

  for (const script of scripts) {
    IMPORT_STATEMENT_RE.lastIndex = 0
    let match: RegExpExecArray | null = IMPORT_STATEMENT_RE.exec(script.code)
    while (match !== null) {
      const clause = match[1] ?? ''
      const vendorSlug = match[3] ?? ''
      if (vendorSlug.length > 0) {
        const matchedNpm =
          npmImports.find((pkg) => pkg === vendorSlug || pkg.replace(/\//g, '-') === vendorSlug) ??
          vendorSlug
        const entry = getOrCreate(matchedNpm, `${vendorSlug}.js`)
        parseImportClause(clause, entry)
      }
      match = IMPORT_STATEMENT_RE.exec(script.code)
    }
  }

  return Array.from(map.values())
}

export function createVendorEntrySource(binding: VendorBindings): string {
  const lines: string[] = []
  const specifier = JSON.stringify(binding.pkgName)

  if (binding.hasDefault) {
    lines.push(`export { default } from ${specifier}`)
  }

  if (binding.hasNamespace || (binding.named.size === 0 && !binding.hasDefault)) {
    lines.push(`export * from ${specifier}`)
  } else if (binding.named.size > 0) {
    const names = Array.from(binding.named).sort().join(', ')
    lines.push(`export { ${names} } from ${specifier}`)
  }

  return `${lines.join('\n')}\n`
}

export async function bundleVendorPackage(
  binding: VendorBindings,
  root: string,
  target = 'es2023',
): Promise<string> {
  const virtualId = '\0vue-static-vendor-entry.js'
  const entrySource = createVendorEntrySource(binding)

  const virtualEntryPlugin: Plugin = {
    name: 'vue-static-vendor-entry',
    async resolveId(id, importer, options) {
      if (id === virtualId) {
        return virtualId
      }
      if (id === '@vue-static-template/core/browser') {
        const resolved = await this.resolve(id, importer, { ...options, skipSelf: true })
        if (resolved) return resolved
        return fileURLToPath(import.meta.resolve('@vue-static-template/core/browser'))
      }
      return null
    },
    load(id) {
      if (id === virtualId) {
        return entrySource
      }
      return null
    },
  }

  const output = await viteBuild({
    configFile: false,
    root,
    logLevel: 'silent',
    plugins: [virtualEntryPlugin],
    build: {
      write: false,
      minify: false,
      sourcemap: false,
      target,
      rollupOptions: {
        input: virtualId,
        preserveEntrySignatures: 'strict',
        output: {
          format: 'es',
          entryFileNames: 'vendor.js',
          inlineDynamicImports: true,
        },
      },
    },
  })

  const outputs = Array.isArray(output) ? output : [output]
  for (const item of outputs) {
    if ('output' in item) {
      for (const chunk of item.output) {
        if (chunk.type === 'chunk') {
          return chunk.code
        }
      }
    }
  }

  throw new Error(`Failed to bundle vendor package "${binding.pkgName}".`)
}
