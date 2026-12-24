export type PositionEncoding = 'utf-8' | 'utf-16'

export const SPAN_MAP_KIND = {
  Verbatim: 0,
  Atom: 1,
  Alias: 2,
} as const

export type SpanMapKind = (typeof SPAN_MAP_KIND)[keyof typeof SPAN_MAP_KIND]

export type SpanMapSegment =
  | [
      virtualStart: number,
      virtualLength: number,
      originalStart: number,
      originalLength: number,
      kind: SpanMapKind,
    ]
  | [
      virtualStart: number,
      virtualLength: number,
      originalStart: number,
      originalLength: number,
      kind: SpanMapKind,
      features: number,
    ]

export interface InitializeParams {
  locale?: string
  positionEncodings: PositionEncoding[]
}

export interface InitializeResult {
  positionEncoding: PositionEncoding
  diagnosticSource: string
}

export interface OpenProjectParams {
  configFileName: string
  projectHandle: string
  options?: unknown
  compilerOptions: unknown
}

export interface OptionDiagnosticResult {
  path: Array<string | number>
  messageText: string
  code: number
}

export interface OpenProjectResult {
  configIdentity?: string
  watchedFiles?: string[]
  optionDiagnostics?: OptionDiagnosticResult[]
}

export interface CloseProjectParams {
  projectHandle: string
}

export interface TransformParams {
  fileName: string
  content: string
  projectHandle: string
}

export const CONTENT_MAPPER_INTERNAL_ERROR_CODE = 1000

export interface ContentMapperDiagnostic {
  messageText: string
  start: number
  length: number
  code: number
}

export interface MappedOutput {
  text: string
  extension: '.js' | '.jsx' | '.mjs' | '.cjs' | '.ts' | '.tsx' | '.mts' | '.cts' | '.json'
  mappings?: SpanMapSegment[] | null
}

export interface TransformResult extends MappedOutput {
  diagnostics?: ContentMapperDiagnostic[]
  supplemental?: MappedOutput[]
}

export type JsonRpcId = string | number | null

export interface JsonRpcError {
  code: number
  message: string
  data?: unknown
}

export interface JsonRpcSuccessResponse {
  jsonrpc: '2.0'
  id: JsonRpcId
  result: unknown
}

export interface JsonRpcErrorResponse {
  jsonrpc: '2.0'
  id: JsonRpcId
  error: JsonRpcError
}

export type JsonRpcResponse = JsonRpcSuccessResponse | JsonRpcErrorResponse

export type JsonRpcMessageHandler = (
  message: unknown,
) => JsonRpcResponse | null | Promise<JsonRpcResponse | null>

export const JSON_RPC_PARSE_ERROR = -32700
export const JSON_RPC_INVALID_REQUEST = -32600
export const JSON_RPC_METHOD_NOT_FOUND = -32601
export const JSON_RPC_INVALID_PARAMS = -32602
export const JSON_RPC_INTERNAL_ERROR = -32603

const CRLF_SEP = Buffer.from('\r\n\r\n', 'ascii')
const LF_SEP = Buffer.from('\n\n', 'ascii')
const CONTENT_LENGTH_RE = /^content-length\s*:\s*(\d+)\s*$/i

export function encodeJsonRpcMessage(payload: unknown): Buffer {
  const body = Buffer.from(JSON.stringify(payload), 'utf8')
  const header = Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, 'ascii')
  return Buffer.concat([header, body])
}

export class ContentLengthFrameParser {
  private buffer: Buffer = Buffer.alloc(0)

  push(chunk: Buffer): Buffer[] {
    if (chunk.length === 0) return []
    this.buffer = this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk])
    const frames: Buffer[] = []

    while (this.buffer.length > 0) {
      const crlfIdx = this.buffer.indexOf(CRLF_SEP)
      const lfIdx = this.buffer.indexOf(LF_SEP)
      let headerEnd = -1
      let sepLen = 0

      if (crlfIdx !== -1 && (lfIdx === -1 || crlfIdx < lfIdx)) {
        headerEnd = crlfIdx
        sepLen = 4
      } else if (lfIdx !== -1) {
        headerEnd = lfIdx
        sepLen = 2
      } else {
        break
      }

      const headerText = this.buffer.subarray(0, headerEnd).toString('ascii')
      const contentLength = parseContentLengthHeader(headerText)
      const bodyStart = headerEnd + sepLen

      if (contentLength === null) {
        // Skip malformed header block so the stream can recover on subsequent frames.
        this.buffer = this.buffer.subarray(bodyStart)
        continue
      }

      const frameEnd = bodyStart + contentLength
      if (this.buffer.length < frameEnd) break

      frames.push(Buffer.from(this.buffer.subarray(bodyStart, frameEnd)))
      this.buffer =
        frameEnd === this.buffer.length ? Buffer.alloc(0) : this.buffer.subarray(frameEnd)
    }

    return frames
  }
}

function parseContentLengthHeader(headerText: string): number | null {
  for (const rawLine of headerText.split(/\r?\n/)) {
    const match = CONTENT_LENGTH_RE.exec(rawLine.trim())
    if (match) {
      const parsed = Number.parseInt(match[1]!, 10)
      if (Number.isSafeInteger(parsed) && parsed >= 0) return parsed
    }
  }
  return null
}

export function startContentMapperServer(
  input: NodeJS.ReadableStream,
  output: NodeJS.WritableStream,
  handler: JsonRpcMessageHandler,
): Promise<void> {
  const parser = new ContentLengthFrameParser()
  let queue: Promise<void> = Promise.resolve()

  const writeResponse = (response: JsonRpcResponse): void => {
    output.write(encodeJsonRpcMessage(response))
  }

  const enqueueFrame = (frame: Buffer): void => {
    queue = queue.then(async () => {
      let parsed: unknown
      try {
        parsed = JSON.parse(frame.toString('utf8')) as unknown
      } catch (err) {
        writeResponse({
          jsonrpc: '2.0',
          id: null,
          error: {
            code: JSON_RPC_PARSE_ERROR,
            message: err instanceof Error ? err.message : 'Invalid JSON',
          },
        })
        return
      }

      try {
        const response = await handler(parsed)
        if (response !== null) writeResponse(response)
      } catch (err) {
        const id =
          typeof parsed === 'object' &&
          parsed !== null &&
          'id' in parsed &&
          (typeof parsed.id === 'string' || typeof parsed.id === 'number' || parsed.id === null)
            ? parsed.id
            : null
        writeResponse({
          jsonrpc: '2.0',
          id,
          error: {
            code: JSON_RPC_INTERNAL_ERROR,
            message: err instanceof Error ? err.message : String(err),
          },
        })
      }
    })
  }

  return new Promise<void>((resolve) => {
    const onData = (chunk: Buffer | string): void => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk
      for (const frame of parser.push(buf)) {
        enqueueFrame(frame)
      }
    }

    const finish = (): void => {
      void queue.finally(() => resolve())
    }

    input.on('data', onData)
    input.once('end', finish)
    input.once('close', finish)
  })
}
