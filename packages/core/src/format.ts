import prettier from 'prettier'

export type FormatParser = 'html' | 'css' | 'babel'

export async function formatCode(code: string, parser: FormatParser): Promise<string> {
  const trimmed = code.trim()
  if (!trimmed) {
    return ''
  }

  return prettier.format(trimmed, {
    parser,
    semi: false,
    singleQuote: true,
    tabWidth: 2,
    printWidth: 100,
    trailingComma: 'es5',
    htmlWhitespaceSensitivity: 'ignore',
  })
}
