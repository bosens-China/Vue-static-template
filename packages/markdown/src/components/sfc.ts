/** Serialize a JS value safely for embedding inside a `<script setup lang="ts">` block. */
export function serializePropLiteral(value: unknown): string {
  const json = JSON.stringify(value)
  if (json === undefined) return 'undefined'
  return json
    .replace(/<\/script/gi, '<\\/script')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

export class VirtualSfcBuilder {
  private readonly imports = new Map<string, string>()
  private readonly propDecls: string[] = []
  private importSeq = 0
  private propSeq = 0

  get componentCount(): number {
    return this.imports.size
  }

  useComponent(specifier: string): string {
    const existing = this.imports.get(specifier)
    if (existing) return existing
    const localName = `VstMdComp${this.importSeq++}`
    this.imports.set(specifier, localName)
    return localName
  }

  bindProps(props: Record<string, unknown>): string {
    const attrs: string[] = []
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined) continue
      const ident = `__vstMdProp_${this.propSeq++}`
      this.propDecls.push(`const ${ident} = ${serializePropLiteral(value)}`)
      attrs.push(`:${key}="${ident}"`)
    }
    return attrs.length > 0 ? ` ${attrs.join(' ')}` : ''
  }

  renderTag(specifier: string, props: Record<string, unknown>, slotHtml?: string): string {
    const tag = this.useComponent(specifier)
    const attrStr = this.bindProps(props)
    if (slotHtml === undefined) return `<${tag}${attrStr} />`
    return `<${tag}${attrStr}>${slotHtml}</${tag}>`
  }

  toSfc(templateBody: string): string {
    const lines: string[] = ['<script setup lang="ts">']
    for (const [specifier, localName] of this.imports) {
      lines.push(`import ${localName} from ${JSON.stringify(specifier)}`)
    }
    lines.push(...this.propDecls)
    lines.push('</script>', '', '<template>', templateBody.trim(), '</template>', '')
    return lines.join('\n')
  }
}
