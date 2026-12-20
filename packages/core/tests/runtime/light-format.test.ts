import { describe, expect, it } from 'vitest'
import { formatCode as formatBrowserCode } from '../../src/browser.js'
import { formatCodeLight } from '../../src/runtime/light-format.js'

describe('formatCodeLight HTML formatting (htmlparser2)', () => {
  it('preserves attributes containing > without splitting or corrupting tags', async () => {
    const input =
      '<!DOCTYPE html><html lang="en"><head><meta name="description" content="Vue 3 -> Static HTML" /><title>Vue 3 -> Static HTML</title></head><body><a href="/docs" title=\'a > b\'>Docs</a></body></html>'

    const out = await formatCodeLight(input, 'html')
    expect(out).toBe(
      [
        '<!DOCTYPE html>',
        '<html lang="en">',
        '  <head>',
        '    <meta name="description" content="Vue 3 -> Static HTML" />',
        '    <title>Vue 3 -> Static HTML</title>',
        '  </head>',
        '  <body><a href="/docs" title=\'a > b\'>Docs</a></body>',
        '</html>',
        '',
      ].join('\n'),
    )
    expect(await formatBrowserCode(input, 'html')).toBe(out)
  })

  it('preserves <script> raw text containing <letter without collapsing lines or breaking close detection', async () => {
    const input =
      '<div><script>\n// loop i<len\nfor(let i=0;i<len;i++){console.log(i)}\n</script><p>After script</p></div>'

    const out = await formatCodeLight(input, 'html')
    expect(out).toBe(
      [
        '<div>',
        '  <script>',
        '// loop i<len',
        'for(let i=0;i<len;i++){console.log(i)}',
        '</script>',
        '  <p>After script</p>',
        '</div>',
        '',
      ].join('\n'),
    )
  })

  it('preserves <pre> and <textarea> contents verbatim including nested HTML tags', async () => {
    const input =
      '<section><pre><div class="x">\n  <span>1 < 2</span>\n</div></pre><textarea>line 1\n<div class="raw">a<b</div></textarea><p>Done</p></section>'

    const out = await formatCodeLight(input, 'html')
    expect(out).toBe(
      [
        '<section>',
        '  <pre><div class="x">',
        '  <span>1 < 2</span>',
        '</div></pre>',
        '  <textarea>line 1',
        '<div class="raw">a<b</div></textarea>',
        '  <p>Done</p>',
        '</section>',
        '',
      ].join('\n'),
    )
  })

  it('preserves escaped <\\/style>, <\\/script>, and standalone < characters without dropping them', async () => {
    const input =
      '<div><style>.a::after{content:"<\\/style>";}</style><script>const s="<\\/script>";</script><p>a < b and <\\/style> and <</p></div>'

    const out = await formatCodeLight(input, 'html')
    expect(out).toContain('<style>.a::after{content:"<\\/style>";}</style>')
    expect(out).toContain('<script>const s="<\\/script>";</script>')
    expect(out).toContain('<p>a < b and <\\/style> and <</p>')
  })

  it('keeps comments, doctype, inline elements, and short single-line folding clean', async () => {
    const input =
      '<!doctype html><!-- banner --><main><p>Hello <strong>world</strong>!</p><div class="empty"></div></main>'

    const out = await formatCodeLight(input, 'html')
    expect(out).toBe(
      [
        '<!doctype html>',
        '<!-- banner -->',
        '<main>',
        '  <p>Hello <strong>world</strong>!</p>',
        '  <div class="empty"></div>',
        '</main>',
        '',
      ].join('\n'),
    )
  })

  it('collapses whitespace only in text nodes and never collapses multi-space or newline attribute values on inline tags', async () => {
    const input =
      '<div><p>  Intro   \n   <span title="a   b" data-note="keep   spaces">hello   \n   world</span>   <img alt="x   y" src="/a.png" />  </p><p><a href="/x" title="line 1\nline 2">go   now</a></p></div>'

    const out = await formatCodeLight(input, 'html')
    expect(out).toContain('<span title="a   b" data-note="keep   spaces">hello world</span>')
    expect(out).toContain('<img alt="x   y" src="/a.png" />')
    expect(out).toContain('<a href="/x" title="line 1\nline 2">go now</a>')
    expect(out).not.toContain('title="a b"')
    expect(out).not.toContain('alt="x y"')
  })
})

describe('formatCodeLight CSS formatting (postcss)', () => {
  it('keeps inline comments inside compound selectors intact without turning .a/*c*/.b into descendant .a .b', async () => {
    const input =
      '.a/*comment*/.b{color:red;}.x/*multi\nline*/:hover,.c /* descendant */ .d{padding:4px   8px;}'

    const out = await formatCodeLight(input, 'css')
    expect(out).toBe(
      [
        '.a/*comment*/.b {',
        '  color:red;',
        '}',
        '',
        '.x/*multi line*/:hover,.c /* descendant */ .d {',
        '  padding:4px 8px;',
        '}',
        '',
      ].join('\n'),
    )
  })

  it("handles unquoted url(foo'bar.png), quoted multi-space strings, and section comments cleanly", async () => {
    const input = [
      '/* --- hero.vue --- */',
      '.hero{background:url(foo\'bar.png)   no-repeat;content:"a   b";--empty: ;}',
      '/* --- next.vue --- */',
      '.next{margin:0;}',
    ].join('\n')

    const out = await formatCodeLight(input, 'css')
    expect(out).toBe(
      [
        '/* --- hero.vue --- */',
        '.hero {',
        "  background:url(foo'bar.png) no-repeat;",
        '  content:"a   b";',
        '  --empty: ;',
        '}',
        '',
        '/* --- next.vue --- */',
        '.next {',
        '  margin:0;',
        '}',
        '',
      ].join('\n'),
    )
  })
})
