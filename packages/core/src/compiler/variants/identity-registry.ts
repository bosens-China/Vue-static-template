import type {
  ComponentIdentity,
  ComponentIdentityRegistry,
  ComponentIdentityRegistryOptions,
} from '../../types.js'
import { componentBaseNameFromPath, toPascalCase } from '../../utils/html.js'
import { hashCodeShort } from './component-variants.js'

export function normalizeIdentityPath(filePath: string): string {
  const posix = filePath.replace(/\\/g, '/')
  return /^[A-Z]:\//.test(posix) ? `${posix[0]!.toLowerCase()}${posix.slice(1)}` : posix
}

function relativeIdentityPath(normalizedFile: string, normalizedRoot?: string): string {
  if (normalizedRoot) {
    const prefix = normalizedRoot.endsWith('/') ? normalizedRoot : `${normalizedRoot}/`
    if (normalizedFile.startsWith(prefix)) {
      return normalizedFile.slice(prefix.length)
    }
  }
  return normalizedFile
}

function buildIdentity(filePath: string, kebabName: string): ComponentIdentity {
  return {
    filePath,
    kebabName,
    pascalName: toPascalCase(kebabName),
    scopeAttr: `data-v-${kebabName}`,
  }
}

export function createComponentIdentityRegistry(
  options: ComponentIdentityRegistryOptions = {},
): ComponentIdentityRegistry {
  const normalizedRoot = options.rootDir ? normalizeIdentityPath(options.rootDir) : undefined
  const identities = new Map<string, ComponentIdentity>()
  const usedKebab = new Map<string, string>()
  const filesByBase = new Map<string, Set<string>>()
  const keyToMeta = new Map<string, { normalizedFile: string; rawFile: string; base: string }>()
  const displacedByPageRoot = new Map<string, Set<string>>()
  const rootDisplacedByBase = new Map<string, Set<string>>()

  const isTakenByOtherComponent = (candidate: string, key: string): boolean => {
    const existingKey = usedKebab.get(candidate)
    return existingKey !== undefined && existingKey !== key
  }

  const getPageLocalOwner = (
    candidate: string,
    normalizedFile: string,
    pageLocalUsed?: ReadonlyMap<string, string>,
  ): string | null => {
    if (!pageLocalUsed) return null
    const owner = pageLocalUsed.get(candidate)
    if (owner === undefined) return null
    const normalizedOwner = normalizeIdentityPath(owner)
    return normalizedOwner !== normalizedFile ? normalizedOwner : null
  }

  const allocateHashedKebab = (
    base: string,
    normalizedFile: string,
    key: string,
    pageLocalUsed?: ReadonlyMap<string, string>,
  ): string => {
    const hash = hashCodeShort(relativeIdentityPath(normalizedFile, normalizedRoot))
    let candidate = `${base}-${hash}`
    let suffix = 2
    while (
      isTakenByOtherComponent(candidate, key) ||
      getPageLocalOwner(candidate, normalizedFile, pageLocalUsed) !== null
    ) {
      candidate = `${base}-${hash}-${suffix++}`
    }
    return candidate
  }

  return {
    resolve(filePath, preferredKebab, pageLocalUsed) {
      const normalizedFile = normalizeIdentityPath(filePath)
      const key = preferredKebab ? `${normalizedFile}\0${preferredKebab}` : normalizedFile
      const cached = identities.get(key)
      if (cached) {
        return cached
      }

      const base = preferredKebab || componentBaseNameFromPath(normalizedFile)
      let baseKeys = filesByBase.get(base)
      if (!baseKeys) {
        baseKeys = new Set()
        filesByBase.set(base, baseKeys)
      }
      baseKeys.add(key)
      keyToMeta.set(key, { normalizedFile, rawFile: filePath, base })

      const componentCollision = baseKeys.size > 1 || isTakenByOtherComponent(base, key)
      const displacingRoot = getPageLocalOwner(base, normalizedFile, pageLocalUsed)
      if (!componentCollision && displacingRoot !== null) {
        let roots = displacedByPageRoot.get(key)
        if (!roots) {
          roots = new Set()
          displacedByPageRoot.set(key, roots)
        }
        roots.add(displacingRoot)
      }

      const kebabName =
        componentCollision || displacingRoot !== null
          ? allocateHashedKebab(base, normalizedFile, key, pageLocalUsed)
          : base

      usedKebab.set(kebabName, key)
      const identity = buildIdentity(filePath, kebabName)
      identities.set(key, identity)
      return identity
    },

    resolveRoot(filePath, pageLocalUsed) {
      const normalizedFile = normalizeIdentityPath(filePath)
      const base = componentBaseNameFromPath(normalizedFile)
      const isUsedByOtherComponent = (name: string): boolean => {
        const existingKey = usedKebab.get(name)
        if (existingKey === undefined) return false
        const meta = keyToMeta.get(existingKey)
        return meta ? meta.normalizedFile !== normalizedFile : true
      }
      const conflicts = (name: string): boolean =>
        isUsedByOtherComponent(name) ||
        getPageLocalOwner(name, normalizedFile, pageLocalUsed) !== null

      let kebabName = base
      if (conflicts(kebabName)) {
        if (isUsedByOtherComponent(base)) {
          let roots = rootDisplacedByBase.get(base)
          if (!roots) {
            roots = new Set()
            rootDisplacedByBase.set(base, roots)
          }
          roots.add(normalizedFile)
        }
        const hash = hashCodeShort(relativeIdentityPath(normalizedFile, normalizedRoot))
        kebabName = `${base}-${hash}`
        let suffix = 2
        while (conflicts(kebabName)) {
          kebabName = `${base}-${hash}-${suffix++}`
        }
      }
      return buildIdentity(filePath, kebabName)
    },

    canonicalizeCollisions() {
      const changed = new Set<string>()

      // Restore non-colliding child components that were temporarily hashed solely because
      // a same-basename root page compiled earlier; affected root pages recompile and yield.
      for (const [key, displacingRoots] of displacedByPageRoot.entries()) {
        const meta = keyToMeta.get(key)
        const existing = identities.get(key)
        if (!meta || !existing) continue
        const baseKeys = filesByBase.get(meta.base)
        if (!baseKeys || baseKeys.size !== 1) continue
        if (existing.kebabName !== meta.base && !isTakenByOtherComponent(meta.base, key)) {
          usedKebab.delete(existing.kebabName)
          usedKebab.set(meta.base, key)
          identities.set(key, buildIdentity(meta.rawFile, meta.base))
          changed.add(meta.normalizedFile)
          for (const rootFile of displacingRoots) changed.add(rootFile)
        }
      }
      displacedByPageRoot.clear()

      const collidingBases: string[] = []
      for (const [base, keys] of filesByBase.entries()) {
        if (keys.size > 1) collidingBases.push(base)
      }
      collidingBases.sort()

      for (const base of collidingBases) {
        const keys = [...(filesByBase.get(base) ?? [])].sort((a, b) => {
          const fa = keyToMeta.get(a)?.normalizedFile ?? a
          const fb = keyToMeta.get(b)?.normalizedFile ?? b
          return fa.localeCompare(fb)
        })
        const prevKebabByKey = new Map<string, string>()
        for (const key of keys) {
          const existing = identities.get(key)
          if (existing) {
            prevKebabByKey.set(key, existing.kebabName)
            usedKebab.delete(existing.kebabName)
          }
        }
        for (const key of keys) {
          const meta = keyToMeta.get(key)
          if (!meta) continue
          const candidate = allocateHashedKebab(base, meta.normalizedFile, key)
          usedKebab.set(candidate, key)
          identities.set(key, buildIdentity(meta.rawFile, candidate))
          if (prevKebabByKey.get(key) !== candidate) {
            changed.add(meta.normalizedFile)
          }
        }
        if (!usedKebab.has(base)) {
          const displacedRoots = rootDisplacedByBase.get(base)
          if (displacedRoots) {
            for (const rootFile of displacedRoots) changed.add(rootFile)
            rootDisplacedByBase.delete(base)
          }
        }
      }
      return changed
    },

    clear() {
      identities.clear()
      usedKebab.clear()
      filesByBase.clear()
      keyToMeta.clear()
      displacedByPageRoot.clear()
      rootDisplacedByBase.clear()
    },
  }
}
