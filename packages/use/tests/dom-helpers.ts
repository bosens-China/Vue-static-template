import { readdirSync, statSync } from 'node:fs'
import path from 'node:path'

export class FakeElement extends EventTarget {
  readonly children: FakeElement[] = []
  parent: FakeElement | null = null
  readonly selectors: Set<string>

  constructor(selectors: string[] = []) {
    super()
    this.selectors = new Set(selectors)
  }

  appendChild(child: FakeElement): void {
    child.parent = this
    this.children.push(child)
  }

  contains(node: Node | null): boolean {
    return (
      node !== null &&
      ((node as unknown) === this || this.children.some((child) => child.contains(node)))
    )
  }

  closest(selector: string): Element | null {
    return this.selectors.has(selector) ? (this as unknown as Element) : null
  }
}

export class FakeDocument extends EventTarget {
  private readonly selectorMap = new Map<string, Element[]>()

  registerSelector(selector: string, elements: FakeElement[]): void {
    this.selectorMap.set(selector, elements as unknown as Element[])
  }

  querySelectorAll(selector: string): Element[] {
    return this.selectorMap.get(selector) ?? []
  }

  dispatchClickOn(el: FakeElement): void {
    const path: EventTarget[] = []
    for (let cur: FakeElement | null = el; cur; cur = cur.parent) path.push(cur)
    path.push(this)
    const event = new Event('click')
    Object.defineProperty(event, 'target', { value: el })
    Object.defineProperty(event, 'composedPath', { value: () => path })
    this.dispatchEvent(event)
  }
}

export class FakeMediaQueryList extends EventTarget {
  constructor(
    readonly media: string,
    public matches: boolean,
  ) {
    super()
  }

  setMatches(next: boolean): void {
    this.matches = next
    this.dispatchEvent(Object.assign(new Event('change'), { matches: next, media: this.media }))
  }
}

export function collectTsFiles(dir: string): string[] {
  const results: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) results.push(...collectTsFiles(full))
    else if (full.endsWith('.ts')) results.push(full)
  }
  return results
}

export function createObserverMocks() {
  const roObserved: Array<{ target: Element; options?: ResizeObserverOptions }> = []
  let roDisconnects = 0
  class MockRO {
    constructor(readonly callback: ResizeObserverCallback) {}
    observe(target: Element, options?: ResizeObserverOptions): void {
      roObserved.push({ target, options })
    }
    unobserve(): void {}
    disconnect(): void {
      roDisconnects++
    }
  }
  const ioInstances: Array<{
    init?: IntersectionObserverInit
    observed: Element[]
    disconnected: boolean
  }> = []
  class MockIO {
    readonly observed: Element[] = []
    disconnected = false
    constructor(
      readonly callback: IntersectionObserverCallback,
      readonly init?: IntersectionObserverInit,
    ) {
      ioInstances.push(this)
    }
    observe(el: Element): void {
      this.observed.push(el)
    }
    unobserve(): void {}
    disconnect(): void {
      this.disconnected = true
    }
    takeRecords(): IntersectionObserverEntry[] {
      return []
    }
  }
  return { MockRO, MockIO, roObserved, ioInstances, getRoDisconnects: () => roDisconnects }
}
