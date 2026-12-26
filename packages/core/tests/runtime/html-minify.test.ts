import { describe, expect, it } from 'vitest'
import { minifyHtml as minifyHtmlBrowser } from '../../src/browser.js'
import { minifyHtml } from '../../src/index.js'

describe('minifyHtml / minifyHtmlLight', () => {
  it('collapses block inter-tag whitespace and strips standard comments while keeping doctype & bang/conditional comments', () => {
    const input = [
      '<!doctype html>',
      '<!-- strip this comment -->',
      '<!--! keep license -->',
      '<!--[if IE]><link rel="stylesheet" href="/ie.css" /><![endif]-->',
      '<html lang="en">',
      '  <head>',
      '    <meta charset="UTF-8" />',
      '    <title>  Hello   World  </title>',
      '  </head>',
      '  <body>',
      '    <main>',
      '      <div>  First  </div>',
      '      <div>  Second  </div>',
      '    </main>',
      '  </body>',
      '</html>',
    ].join('\n')

    const out = minifyHtml(input)
    expect(out).toBe(
      '<!doctype html><!--! keep license --><!--[if IE]><link rel="stylesheet" href="/ie.css" /><![endif]--><html lang="en"><head><meta charset="UTF-8"/><title>Hello World</title></head><body><main><div>First</div><div>Second</div></main></body></html>',
    )
    expect(minifyHtmlBrowser(input)).toBe(out)
  })

  it('strictly preserves <pre>, nested Shiki <pre><code>, inline <code>, and <textarea> whitespace', () => {
    const input = [
      '<section>',
      '  <p>  Use  <code>a   b</code>  and  <code>  c  </code>  now  </p>',
      '  <pre class="shiki"><code><span class="line"><span>const</span> <span>x</span> = 1</span>\n<span class="line">  <span>return</span> x</span></code></pre>',
      '  <textarea rows="3">\n  line 1\n    line 2\n</textarea>',
      '</section>',
    ].join('\n')

    const out = minifyHtml(input)
    expect(out).toContain('<p>Use <code>a   b</code> and <code>  c  </code> now</p>')
    expect(out).toContain(
      '<pre class="shiki"><code><span class="line"><span>const</span> <span>x</span> = 1</span>\n<span class="line">  <span>return</span> x</span></code></pre>',
    )
    expect(out).toContain('<textarea rows="3">\n  line 1\n    line 2\n</textarea>')
  })

  it('strictly preserves <script>, <style>, and SVG <text>/<tspan> contents verbatim', () => {
    const input = [
      '<div>',
      '  <style>\n    .a::after { content: "a   b <\\/style>"; }\n  </style>',
      '  <script>\n    for (let i = 0; i < len; i++) { const s = "<\\/script>"; }\n  </script>',
      '  <svg viewBox="0 0 100 20"><text x="0" y="15">  A   <tspan>  B  </tspan>  </text></svg>',
      '</div>',
    ].join('\n')

    const out = minifyHtml(input)
    expect(out).toContain('<style>\n    .a::after { content: "a   b <\\/style>"; }\n  </style>')
    expect(out).toContain(
      '<script>\n    for (let i = 0; i < len; i++) { const s = "<\\/script>"; }\n  </script>',
    )
    expect(out).toContain('<text x="0" y="15">  A   <tspan>  B  </tspan>  </text>')
  })

  it('preserves separating single spaces between phrasing/inline-block/custom elements and keeps attribute values intact', () => {
    const input = [
      '<div',
      '  class="actions"',
      '  title="keep   multi   space"',
      '  data-lines="line 1\nline 2"',
      '>',
      '  <button type="button">Save</button>   <button type="button">Cancel</button>',
      '  <input type="checkbox" />  <label>Agree</label>',
      '  <span>Hello</span>\n  <strong>World</strong>',
      '  <my-badge>A</my-badge> <my-badge>B</my-badge>',
      '  <img src=foo.png />',
      '</div>',
    ].join('\n')

    const out = minifyHtml(input)
    expect(out).toContain(
      '<div class="actions" title="keep   multi   space" data-lines="line 1\nline 2">',
    )
    expect(out).toContain(
      '<button type="button">Save</button> <button type="button">Cancel</button>',
    )
    expect(out).toContain('<input type="checkbox"/> <label>Agree</label>')
    expect(out).toContain('<span>Hello</span> <strong>World</strong>')
    expect(out).toContain('<my-badge>A</my-badge> <my-badge>B</my-badge>')
    // Unquoted attribute value before `/>` keeps separating space so HTML5 does not parse `/` into src
    expect(out).toContain('<img src=foo.png />')
  })

  it('preserves adjacent inline spaces around style="display: contents" wrapper divs while keeping normal nested divs block-level', () => {
    const input =
      '<div>Click <div data-c="btn-1" style="display: contents"><button>Copy</button></div> or <div data-if="x" style="display: contents"><span>more</span><div class="nested">  Inner  </div></div> end</div>'

    const out = minifyHtml(input)
    expect(out).toBe(
      '<div>Click <div data-c="btn-1" style="display: contents"><button>Copy</button></div> or <div data-if="x" style="display: contents"><span>more</span><div class="nested">Inner</div></div> end</div>',
    )
  })
})
