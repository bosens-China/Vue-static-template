import { describe, expect, it } from 'vitest'
import { renderMarkdownBody, sanitizeRawHtml } from '../src/render.js'

describe('HTML sanitizer fixed-point and RCDATA/RAWTEXT hardening', () => {
  it('blocks single-pass re-concatenation XSS bypasses via fixed-point filtering', async () => {
    const linkSplice = await renderMarkdownBody('<div><<link>img src=x onerror=alert(1)></div>', {
      html: 'sanitize',
    })
    expect(linkSplice.html).not.toMatch(/onerror/i)
    expect(linkSplice.html).not.toContain('<link')

    const scriptSplice = await renderMarkdownBody(
      '<div><<script></script>script>alert(1)</script></div>',
      { html: 'sanitize' },
    )
    expect(scriptSplice.html).not.toMatch(/<script/i)
    expect(scriptSplice.html).not.toContain('alert(1)')

    const objectSplice = sanitizeRawHtml('<div><<object></object>img src=x onerror=alert(1)></div>')
    expect(objectSplice).not.toMatch(/onerror/i)
    expect(objectSplice).not.toContain('<object')

    // Exceeding MAX_FILTER_PASSES safely escapes remaining markup instead of bypassing
    let deepNested = 'img src=x onerror=alert(1)>'
    for (let i = 0; i < 14; i++) {
      deepNested = `<<link>${deepNested}`
    }
    const deepOut = sanitizeRawHtml(`<div>${deepNested}</div>`)
    expect(deepOut).not.toMatch(/<img\b[^>]*onerror/i)
  })

  it('obeys HTML5 RCDATA/RAWTEXT rules with recognizeSelfClosing: false and strips legacy raw-text tags', () => {
    const textareaPayload = '<textarea/><p title="</textarea><img src=x onerror=alert(1)>"></p>'
    const textareaOut = sanitizeRawHtml(textareaPayload)
    expect(textareaOut).not.toMatch(/onerror/i)

    const titlePayload = '<title/><p title="</title><img src=x onerror=alert(1)>"></p>'
    const titleOut = sanitizeRawHtml(titlePayload)
    expect(titleOut).not.toMatch(/onerror/i)

    const xmpOut = sanitizeRawHtml('<xmp><img src=x onerror=alert(1)></xmp><p>ok</p>')
    expect(xmpOut).toBe('<p>ok</p>')
    expect(xmpOut).not.toMatch(/onerror/i)

    const xmpSelfClose = sanitizeRawHtml('<xmp/><p title="</xmp><img src=x onerror=alert(1)>"></p>')
    expect(xmpSelfClose).not.toMatch(/onerror/i)
    expect(xmpSelfClose).not.toContain('<xmp')

    const noembedOut = sanitizeRawHtml('<noembed><img src=x onerror=alert(1)></noembed><p>ok</p>')
    expect(noembedOut).toBe('<p>ok</p>')

    const noframesOut = sanitizeRawHtml(
      '<noframes><img src=x onerror=alert(1)></noframes><p>ok</p>',
    )
    expect(noframesOut).toBe('<p>ok</p>')

    const plaintextOut = sanitizeRawHtml('<plaintext><img src=x onerror=alert(1)>')
    expect(plaintextOut).toBe('')
  })

  it('still preserves safe void <link ... /> stripping and safe SVG/HTML markup', () => {
    expect(sanitizeRawHtml('<link rel="stylesheet" href="x" /><p>ok</p>')).toBe('<p>ok</p>')
    expect(
      sanitizeRawHtml(
        '<svg><animate attributeName="x" /><rect width="10" height="10" /></svg><p>ok</p>',
      ),
    ).toBe('<svg><rect width="10" height="10" /></svg><p>ok</p>')
    expect(
      sanitizeRawHtml('<div class="card"><img src="/logo.png" alt="logo" /><p>safe</p></div>'),
    ).toBe('<div class="card"><img src="/logo.png" alt="logo" /><p>safe</p></div>')
  })
})
