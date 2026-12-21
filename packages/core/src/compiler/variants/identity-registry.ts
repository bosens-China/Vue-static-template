import type {
  ComponentIdentity,
  ComponentIdentityRegistry,
  ComponentIdentityRegistryOptions,
} from '../../types.js'
import { componentBaseNameFromPath, toKebabCase, toPascalCase } from '../../utils/html.js'

const GENERIC_CONTAINER_DIRS = new Set(['src', 'components', 'pages', 'layouts', 'node_modules'])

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

function extractMeaningfulAncestors(normalizedFile: string, normalizedRoot?: string): string[] {
  const rel = relativeIdentityPath(normalizedFile, normalizedRoot)
  const parts = rel.split('/').filter(Boolean)
  parts.pop()
  const ancestors: string[] = []
  for (let i = parts.length - 1; i >= 0; i--) {
    const stripped = parts[i]!.replace(/^\((.+)\)$/, '$1')
    if (!stripped || GENERIC_CONTAINER_DIRS.has(stripped.toLowerCase())) continue
    const kebab = toKebabCase(stripped)
    if (kebab) ancestors.push(kebab)
  }
  return ancestors
}

function buildAncestorCandidate(
  base: string,
  ancestors: readonly string[],
  depth: number,
): string | null {
  if (depth <= 0 || depth > ancestors.length) return null
  const segs: string[] = []
  for (let i = depth - 1; i >= 0; i--) {
    segs.push(ancestors[i]!)
  }
  while (
    segs.length > 0 &&
    (base === segs[segs.length - 1] || base.startsWith(`${segs[segs.length - 1]}-`))
  ) {
    segs.pop()
  }
  return segs.length > 0 ? `${segs.join('-')}-${base}` : null
}

function buildIdentity(
  filePath: string,
  kebabName: string,
  baseKebabName?: string,
): ComponentIdentity {
  return {
    filePath,
    kebabName,
    pascalName: toPascalCase(kebabName),
    scopeAttr: `data-v-${kebabName}`,
    ...(baseKebabName && baseKebabName !== kebabName ? { baseKebabName } : {}),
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

  const allocateReadableKebab = (
    base: string,
    normalizedFile: string,
    conflicts: (candidate: string) => boolean,
    peerAncestorsList: readonly (readonly string[])[] = [],
  ): string => {
    const ancestors = extractMeaningfulAncestors(normalizedFile, normalizedRoot)
    let deepestCandidate: string | null = null
    for (let depth = 1; depth <= ancestors.length; depth++) {
      const candidate = buildAncestorCandidate(base, ancestors, depth)
      if (!candidate) continue
      deepestCandidate = candidate
      const sharedWithPeer = peerAncestorsList.some(
        (peerAnc) => buildAncestorCandidate(base, peerAnc, depth) === candidate,
      )
      if (!sharedWithPeer && !conflicts(candidate)) {
        return candidate
      }
    }

    const fallbackBase = deepestCandidate ?? base
    if (fallbackBase !== base && !conflicts(fallbackBase)) {
      return fallbackBase
    }
    let suffix = 2
    let candidate = `${fallbackBase}-${suffix}`
    while (conflicts(candidate)) {
      suffix++
      candidate = `${fallbackBase}-${suffix}`
    }
    return candidate
  }

  return {
    rootDir: normalizedRoot,
    resolve(filePath, preferredKebab, pageLocalUsed) {
      const normalizedFile = normalizeIdentityPath(filePath)
      const key = preferredKebab ? `${normalizedFile}\0${preferredKebab}` : normalizedFile
      const cached = identities.get(key)
      if (cached) {
        const pageOwner = getPageLocalOwner(cached.kebabName, normalizedFile, pageLocalUsed)
        if (pageOwner === null) {
          return cached
        }
        let roots = displacedByPageRoot.get(key)
        if (!roots) {
          roots = new Set()
          displacedByPageRoot.set(key, roots)
        }
        roots.add(pageOwner)
        let baseRoots = rootDisplacedByBase.get(cached.kebabName)
        if (!baseRoots) {
          baseRoots = new Set()
          rootDisplacedByBase.set(cached.kebabName, baseRoots)
        }
        baseRoots.add(pageOwner)
        const localKebab = allocateReadableKebab(
          cached.kebabName,
          normalizedFile,
          (candidate) =>
            isTakenByOtherComponent(candidate, key) ||
            getPageLocalOwner(candidate, normalizedFile, pageLocalUsed) !== null,
        )
        return buildIdentity(filePath, localKebab, cached.kebabName)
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
          ? allocateReadableKebab(
              base,
              normalizedFile,
              (candidate) =>
                isTakenByOtherComponent(candidate, key) ||
                getPageLocalOwner(candidate, normalizedFile, pageLocalUsed) !== null,
            )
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
        kebabName = allocateReadableKebab(base, normalizedFile, conflicts)
      }
      return buildIdentity(filePath, kebabName)
    },

    canonicalizeCollisions() {
      const changed = new Set<string>()

      const collidingBases: string[] = []
      const singleBases: string[] = []
      for (const [base, keys] of filesByBase.entries()) {
        if (keys.size > 1) collidingBases.push(base)
        else if (keys.size === 1) singleBases.push(base)
      }
      collidingBases.sort()
      singleBases.sort()

      // Release all colliding allocations upfront so single-file components temporarily
      // displaced by a colliding component's prefix can reclaim their natural `meta.base`.
      const prevKebabByKey = new Map<string, string>()
      for (const base of collidingBases) {
        for (const key of filesByBase.get(base) ?? []) {
          const existing = identities.get(key)
          if (existing) {
            prevKebabByKey.set(key, existing.kebabName)
            usedKebab.delete(existing.kebabName)
          }
        }
      }

      // Restore all single-file components back to `meta.base` when free (whether displaced
      // by a same-basename root page or by an earlier colliding component).
      for (const base of singleBases) {
        const key = [...(filesByBase.get(base) ?? [])][0]!
        const meta = keyToMeta.get(key)
        const existing = identities.get(key)
        if (!meta || !existing) continue
        if (existing.kebabName !== meta.base && !isTakenByOtherComponent(meta.base, key)) {
          usedKebab.delete(existing.kebabName)
          usedKebab.set(meta.base, key)
          identities.set(key, buildIdentity(meta.rawFile, meta.base))
          changed.add(meta.normalizedFile)
        }
        if (identities.get(key)?.kebabName === meta.base) {
          const displacingRoots = displacedByPageRoot.get(key)
          if (displacingRoots) {
            for (const rootFile of displacingRoots) changed.add(rootFile)
          }
          rootDisplacedByBase.delete(meta.base)
        }
      }
      displacedByPageRoot.clear()

      for (const base of collidingBases) {
        const keys = [...(filesByBase.get(base) ?? [])].sort((a, b) => {
          const fa = relativeIdentityPath(keyToMeta.get(a)?.normalizedFile ?? a, normalizedRoot)
          const fb = relativeIdentityPath(keyToMeta.get(b)?.normalizedFile ?? b, normalizedRoot)
          return fa.localeCompare(fb)
        })
        const ancestorsByKey = new Map<string, string[]>()
        for (const key of keys) {
          const meta = keyToMeta.get(key)
          if (meta) {
            ancestorsByKey.set(key, extractMeaningfulAncestors(meta.normalizedFile, normalizedRoot))
          }
        }
        for (const key of keys) {
          const meta = keyToMeta.get(key)
          if (!meta) continue
          const peerAncestors: string[][] = []
          for (const otherKey of keys) {
            if (otherKey === key) continue
            const otherAnc = ancestorsByKey.get(otherKey)
            if (otherAnc) peerAncestors.push(otherAnc)
          }
          const candidate = allocateReadableKebab(
            base,
            meta.normalizedFile,
            (name) => isTakenByOtherComponent(name, key),
            peerAncestors,
          )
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
