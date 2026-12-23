import { describe, expect, it } from 'vitest'
import { compilePage, createComponentIdentityRegistry } from '../../src/index.js'
import { createMemoryResolver } from '../helpers.js'

describe('ComponentIdentityRegistry & cross-page component identity deduplication (V041-02)', () => {
  it('preserves clean readable names when there is no basename collision across pages', async () => {
    const resolver = createMemoryResolver({
      '/proj/src/components/BadgeCard.vue': `<template><div class="badge">Badge</div></template><style scoped>.badge { color: green; }</style>`,
      '/proj/src/pages/a.vue': `<script setup lang="ts">import BadgeCard from '../components/BadgeCard.vue'</script><template><BadgeCard /></template>`,
      '/proj/src/pages/b.vue': `<script setup lang="ts">import BadgeCard from '../components/BadgeCard.vue'</script><template><BadgeCard /></template>`,
    })
    const registry = createComponentIdentityRegistry({ rootDir: '/proj' })

    const pageA = await compilePage({
      entryFile: '/proj/src/pages/a.vue',
      resolver,
      identityRegistry: registry,
    })
    const pageB = await compilePage({
      entryFile: '/proj/src/pages/b.vue',
      resolver,
      identityRegistry: registry,
    })

    expect(registry.canonicalizeCollisions().size).toBe(0)
    expect(pageA.styles.map((s) => s.fileName)).toEqual(['assets/css/components/badge-card.css'])
    expect(pageB.styles.map((s) => s.fileName)).toEqual(['assets/css/components/badge-card.css'])
    expect(pageA.html).toContain('data-v-badge-card')
    expect(pageB.html).toContain('data-v-badge-card')
  })

  it('produces deterministic, order-independent identities for cross-directory same-basename components', async () => {
    const files = {
      '/proj/src/components/card/demos/basic.vue': `<template><div class="demo">Card</div></template><style scoped>.demo { color: red; }</style>`,
      '/proj/src/components/select/demos/basic.vue': `<template><div class="demo">Select</div></template><style scoped>.demo { color: blue; }</style>`,
      '/proj/src/pages/card.vue': `<script setup lang="ts">import Basic from '../components/card/demos/basic.vue'</script><template><Basic /></template>`,
      '/proj/src/pages/select.vue': `<script setup lang="ts">import Basic from '../components/select/demos/basic.vue'</script><template><Basic /></template>`,
    }

    const compileInOrder = async (entries: [string, string]) => {
      const resolver = createMemoryResolver(files)
      const registry = createComponentIdentityRegistry({ rootDir: '/proj' })
      const results = new Map<string, Awaited<ReturnType<typeof compilePage>>>()
      for (const entry of entries) {
        results.set(
          entry,
          await compilePage({ entryFile: entry, resolver, identityRegistry: registry }),
        )
      }
      const changed = registry.canonicalizeCollisions()
      for (const entry of entries) {
        const res = results.get(entry)!
        if (res.usedFiles.some((f) => changed.has(f))) {
          results.set(
            entry,
            await compilePage({ entryFile: entry, resolver, identityRegistry: registry }),
          )
        }
      }
      return results
    }

    const forward = await compileInOrder(['/proj/src/pages/card.vue', '/proj/src/pages/select.vue'])
    const reverse = await compileInOrder(['/proj/src/pages/select.vue', '/proj/src/pages/card.vue'])

    const cardFwd = forward.get('/proj/src/pages/card.vue')!
    const selectFwd = forward.get('/proj/src/pages/select.vue')!
    const cardRev = reverse.get('/proj/src/pages/card.vue')!
    const selectRev = reverse.get('/proj/src/pages/select.vue')!

    const cardCssName = cardFwd.styles[0]!.fileName
    const selectCssName = selectFwd.styles[0]!.fileName
    expect(cardCssName).toBe('assets/css/components/card-demos-basic.css')
    expect(selectCssName).toBe('assets/css/components/select-demos-basic.css')
    expect(cardCssName).not.toBe(selectCssName)

    expect(cardRev.styles[0]!.fileName).toBe(cardCssName)
    expect(selectRev.styles[0]!.fileName).toBe(selectCssName)
    expect(cardRev.html).toBe(cardFwd.html)
    expect(selectRev.html).toBe(selectFwd.html)
  })

  it('produces identical readable directory-prefixed identities across Windows and POSIX paths relative to rootDir', () => {
    const winReg = createComponentIdentityRegistry({ rootDir: 'C:\\Users\\dev\\my-app' })
    const posixReg = createComponentIdentityRegistry({ rootDir: '/home/ci/my-app' })

    winReg.resolve('C:\\Users\\dev\\my-app\\src\\card\\basic.vue')
    winReg.resolve('C:\\Users\\dev\\my-app\\src\\select\\basic.vue')
    winReg.canonicalizeCollisions()
    const winCard = winReg.resolve('C:\\Users\\dev\\my-app\\src\\card\\basic.vue')
    const winSelect = winReg.resolve('C:\\Users\\dev\\my-app\\src\\select\\basic.vue')

    posixReg.resolve('/home/ci/my-app/src/card/basic.vue')
    posixReg.resolve('/home/ci/my-app/src/select/basic.vue')
    posixReg.canonicalizeCollisions()
    const posixCard = posixReg.resolve('/home/ci/my-app/src/card/basic.vue')
    const posixSelect = posixReg.resolve('/home/ci/my-app/src/select/basic.vue')

    expect(winCard.kebabName).toBe('card-basic')
    expect(winSelect.kebabName).toBe('select-basic')
    expect(winCard.kebabName).toBe(posixCard.kebabName)
    expect(winSelect.kebabName).toBe(posixSelect.kebabName)
    expect(winCard.scopeAttr).not.toBe(winSelect.scopeAttr)
  })

  it('prevents root-vs-child scope collision without causing false collisions between unrelated index.vue pages', async () => {
    const resolver = createMemoryResolver({
      '/proj/src/components/Card.vue': `<template><div class="c">Child</div></template><style scoped>.c { color: teal; }</style>`,
      '/proj/src/pages/index.vue': `<template><main class="home">Home</main></template><style scoped>.home { color: black; }</style>`,
      '/proj/src/pages/docs/index.vue': `<template><main class="docs">Docs</main></template><style scoped>.docs { color: navy; }</style>`,
      '/proj/src/pages/card.vue': `<script setup lang="ts">import Card from '../components/Card.vue'</script><template><section class="page"><Card /></section></template><style scoped>.page { padding: 8px; }</style>`,
    })
    const registry = createComponentIdentityRegistry({ rootDir: '/proj' })

    const home = await compilePage({
      entryFile: '/proj/src/pages/index.vue',
      resolver,
      identityRegistry: registry,
    })
    const docs = await compilePage({
      entryFile: '/proj/src/pages/docs/index.vue',
      resolver,
      identityRegistry: registry,
    })

    // Unrelated root index.vue pages stay clean and trigger zero collisions
    expect(registry.canonicalizeCollisions().size).toBe(0)
    expect(home.html).toContain('data-v-index')
    expect(docs.html).toContain('data-v-index')

    const cardPage = await compilePage({
      entryFile: '/proj/src/pages/card.vue',
      resolver,
      identityRegistry: registry,
    })

    // On card.vue, root page and child Card.vue MUST have distinct data-v-* attributes
    const pageScopeMatch = cardPage.html.match(/<section class="page" (data-v-[a-z0-9-]+)>/)
    const childScopeMatch = cardPage.html.match(/<div class="c" (data-v-[a-z0-9-]+)>/)
    expect(pageScopeMatch?.[1]).toBeTruthy()
    expect(childScopeMatch?.[1]).toBeTruthy()
    expect(pageScopeMatch?.[1]).not.toBe(childScopeMatch?.[1])
  })

  it('keeps child Card.vue clean and root card.vue hash machine-independent regardless of route compilation order', async () => {
    const compileOrder = async (rootDir: string, entries: [string, string]) => {
      const sep = rootDir.includes('\\') ? '\\' : '/'
      const join = (...parts: string[]) => [rootDir, ...parts].join(sep)
      const cardComp = join('src', 'components', 'Card.vue')
      const cardPage = join('src', 'pages', 'card.vue')
      const otherPage = join('src', 'pages', 'other.vue')
      const resolver = createMemoryResolver({
        [cardComp.replace(/\\/g, '/')]:
          `<template><div class="c">Child</div></template><style scoped>.c { color: teal; }</style>`,
        [cardPage.replace(/\\/g, '/')]:
          `<script setup lang="ts">import Card from '../components/Card.vue'</script><template><section class="p"><Card /></section></template><style scoped>.p { padding: 4px; }</style>`,
        [otherPage.replace(/\\/g, '/')]:
          `<script setup lang="ts">import Card from '../components/Card.vue'</script><template><main><Card /></main></template>`,
      })
      const registry = createComponentIdentityRegistry({ rootDir })
      const results = new Map<string, Awaited<ReturnType<typeof compilePage>>>()
      for (const name of entries) {
        const entryFile = (name === 'card' ? cardPage : otherPage).replace(/\\/g, '/')
        results.set(name, await compilePage({ entryFile, resolver, identityRegistry: registry }))
      }
      const changed = registry.canonicalizeCollisions()
      for (const name of entries) {
        const res = results.get(name)!
        if (
          res.usedFiles.some((f) =>
            changed.has(f.replace(/\\/g, '/').replace(/^[A-Z]:\//, (m) => m.toLowerCase())),
          )
        ) {
          const entryFile = (name === 'card' ? cardPage : otherPage).replace(/\\/g, '/')
          results.set(name, await compilePage({ entryFile, resolver, identityRegistry: registry }))
        }
      }
      return results
    }

    const cardFirst = await compileOrder('/proj', ['card', 'other'])
    const otherFirst = await compileOrder('/proj', ['other', 'card'])
    const winOtherFirst = await compileOrder('C:\\Users\\dev\\proj', ['other', 'card'])

    // In BOTH orders, child Card.vue stays clean `card.css` + `data-v-card`
    expect(cardFirst.get('card')!.styles.map((s) => s.fileName)).toContain(
      'assets/css/components/card.css',
    )
    expect(cardFirst.get('other')!.styles.map((s) => s.fileName)).toEqual([
      'assets/css/components/card.css',
    ])
    expect(otherFirst.get('card')!.styles.map((s) => s.fileName)).toContain(
      'assets/css/components/card.css',
    )
    expect(otherFirst.get('other')!.styles.map((s) => s.fileName)).toEqual([
      'assets/css/components/card.css',
    ])

    // Root card.vue yields to a deterministic, readable sequential scope in BOTH orders
    expect(cardFirst.get('card')!.html).toBe(otherFirst.get('card')!.html)
    expect(cardFirst.get('other')!.html).toBe(otherFirst.get('other')!.html)

    const posixRootScope = cardFirst
      .get('card')!
      .html.match(/<section class="p" (data-v-[a-z0-9-]+)>/)?.[1]
    const winRootScope = winOtherFirst
      .get('card')!
      .html.match(/<section class="p" (data-v-[a-z0-9-]+)>/)?.[1]
    expect(posixRootScope).toBe('data-v-card-2')
    expect(winRootScope).toBe(posixRootScope)
  })

  it('uses readable directory prefixes, strips route-group parens, avoids duplicate prefixes, and falls back to -2', () => {
    const reg = createComponentIdentityRegistry({ rootDir: '/proj' })
    reg.resolve('/proj/src/components/order/Card.vue')
    reg.resolve('/proj/src/components/user/Card.vue')
    reg.resolve('/proj/src/components/(marketing)/Banner.vue')
    reg.resolve('/proj/src/components/(billing)/Banner.vue')
    reg.resolve('/proj/src/components/order/OrderPanel.vue')
    reg.resolve('/proj/src/components/admin/order/OrderPanel.vue')
    reg.canonicalizeCollisions()

    expect(reg.resolve('/proj/src/components/order/Card.vue').kebabName).toBe('order-card')
    expect(reg.resolve('/proj/src/components/user/Card.vue').kebabName).toBe('user-card')
    expect(reg.resolve('/proj/src/components/(marketing)/Banner.vue').kebabName).toBe(
      'marketing-banner',
    )
    expect(reg.resolve('/proj/src/components/(billing)/Banner.vue').kebabName).toBe(
      'billing-banner',
    )
    expect(reg.resolve('/proj/src/components/order/OrderPanel.vue').kebabName).toBe('order-panel-2')
    expect(reg.resolve('/proj/src/components/admin/order/OrderPanel.vue').kebabName).toBe(
      'admin-order-panel',
    )
  })

  it('produces identical kebabs regardless of compile order when a colliding prefix matches a single-file base', () => {
    const orderCard = '/proj/src/components/order/Card.vue'
    const userCard = '/proj/src/components/user/Card.vue'
    const singleOrderCard = '/proj/src/components/OrderCard.vue'

    const orders: Array<[string, string, string]> = [
      [orderCard, userCard, singleOrderCard],
      [userCard, orderCard, singleOrderCard],
      [singleOrderCard, orderCard, userCard],
      [singleOrderCard, userCard, orderCard],
    ]

    for (const order of orders) {
      const reg = createComponentIdentityRegistry({ rootDir: '/proj' })
      const initial = new Map(order.map((f) => [f, reg.resolve(f).kebabName]))
      const changed = reg.canonicalizeCollisions()

      const finalOrderCard = reg.resolve(orderCard).kebabName
      const finalUserCard = reg.resolve(userCard).kebabName
      const finalSingle = reg.resolve(singleOrderCard).kebabName

      expect(finalSingle).toBe('order-card')
      expect(finalOrderCard).toBe('order-card-2')
      expect(finalUserCard).toBe('user-card')

      for (const f of order) {
        const finalName = reg.resolve(f).kebabName
        if (initial.get(f) !== finalName) {
          expect(changed.has(f)).toBe(true)
        }
      }
    }
  })

  it('prevents data-v-card collision under concurrent Promise.all when another page caches Card.vue mid-flight', async () => {
    const baseResolver = createMemoryResolver({
      '/proj/src/data/slow.ts': 'export const TITLE = "Card Page"',
      '/proj/src/components/Card.vue': `<template><div class="c">Child</div></template><style scoped>.c { color: teal; }</style>`,
      '/proj/src/pages/card.vue': `<script setup lang="ts">
import { TITLE } from '../data/slow'
import Card from '../components/Card.vue'
</script>
<template><section class="p"><h1>{{ TITLE }}</h1><Card /></section></template>
<style scoped>.p { padding: 4px; }</style>`,
      '/proj/src/pages/other.vue': `<script setup lang="ts">
import Card from '../components/Card.vue'
</script>
<template><main><Card /></main></template>`,
    })

    let releaseSlowData!: () => void
    const slowDataGate = new Promise<void>((resolve) => {
      releaseSlowData = resolve
    })

    const resolver = {
      ...baseResolver,
      async loadStaticData(filePath: string) {
        if (filePath === '/proj/src/data/slow.ts') {
          await slowDataGate
          return { TITLE: 'Card Page' }
        }
        return baseResolver.loadStaticData(filePath)
      },
    }

    const registry = createComponentIdentityRegistry({ rootDir: '/proj' })
    const cardPromise = compilePage({
      entryFile: '/proj/src/pages/card.vue',
      resolver,
      identityRegistry: registry,
    })
    const otherPromise = compilePage({
      entryFile: '/proj/src/pages/other.vue',
      resolver,
      identityRegistry: registry,
    }).then((res) => {
      // `other.vue` finishes first, caching `components/Card.vue` -> `data-v-card` while `pages/card.vue`
      // already claimed root `data-v-card` and is still awaiting `slow.ts`!
      releaseSlowData()
      return res
    })

    const [firstCard, firstOther] = await Promise.all([cardPromise, otherPromise])

    // Even before canonicalizeCollisions(), root and child on pages/card.vue must NEVER collide on data-v-card!
    const pass1RootScope = firstCard.html.match(/<section class="p" (data-v-[a-z0-9-]+)>/)?.[1]
    const pass1ChildScope = firstCard.html.match(/<div class="c" (data-v-[a-z0-9-]+)>/)?.[1]
    expect(pass1RootScope).toBeTruthy()
    expect(pass1ChildScope).toBeTruthy()
    expect(pass1RootScope).not.toBe(pass1ChildScope)

    // After canonicalizeCollisions() + recompiling changed pages, output converges to canonical names
    const changed = registry.canonicalizeCollisions()
    expect(changed.has('/proj/src/pages/card.vue')).toBe(true)

    const finalCard = await compilePage({
      entryFile: '/proj/src/pages/card.vue',
      resolver,
      identityRegistry: registry,
    })
    expect(firstOther.styles.map((s) => s.fileName)).toEqual(['assets/css/components/card.css'])
    expect(finalCard.styles.map((s) => s.fileName)).toContain('assets/css/components/card.css')
    expect(finalCard.html).toContain('<section class="p" data-v-card-2>')
    expect(finalCard.html).toContain('<div class="c" data-v-card>')
  })

  it('names a page root and its same-named component identically for every interleaving', () => {
    const page = '/proj/src/pages/card.vue'
    const component = '/proj/src/components/Card.vue'
    const orders = ['PC', 'CP', 'PCP', 'CPP', 'PPC', 'CPCP']
    for (const order of orders) {
      const registry = createComponentIdentityRegistry({ rootDir: '/proj' })
      let root = ''
      for (const step of order) {
        if (step === 'P') root = registry.resolveRoot(page).kebabName
        else registry.resolve(component)
      }
      if (registry.canonicalizeCollisions().has(page)) root = registry.resolveRoot(page).kebabName
      expect([order, root, registry.resolve(component).kebabName]).toEqual([
        order,
        'card-2',
        'card',
      ])
      expect(registry.canonicalizeCollisions().size).toBe(0)
    }
  })
})
