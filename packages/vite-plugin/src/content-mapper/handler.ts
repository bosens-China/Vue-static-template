import { ContentMapperProjectManager } from './project.js'
import {
  JSON_RPC_INVALID_PARAMS,
  JSON_RPC_INVALID_REQUEST,
  JSON_RPC_METHOD_NOT_FOUND,
  type CloseProjectParams,
  type InitializeParams,
  type InitializeResult,
  type JsonRpcId,
  type JsonRpcMessageHandler,
  type JsonRpcResponse,
  type OpenProjectParams,
  type PositionEncoding,
  type TransformParams,
} from './protocol.js'

const DIAGNOSTIC_SOURCE = 'vue-static'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isJsonRpcId(value: unknown): value is JsonRpcId {
  return typeof value === 'string' || typeof value === 'number' || value === null
}

function makeResult(id: JsonRpcId, result: unknown): JsonRpcResponse {
  return { jsonrpc: '2.0', id, result }
}

function makeError(id: JsonRpcId, code: number, message: string): JsonRpcResponse {
  return { jsonrpc: '2.0', id, error: { code, message } }
}

function parseInitializeParams(params: unknown): InitializeParams | null {
  if (!isRecord(params) || !Array.isArray(params.positionEncodings)) return null
  const encodings = params.positionEncodings.filter(
    (item): item is PositionEncoding => item === 'utf-8' || item === 'utf-16',
  )
  return {
    ...(typeof params.locale === 'string' ? { locale: params.locale } : {}),
    positionEncodings: encodings,
  }
}

function parseOpenProjectParams(params: unknown): OpenProjectParams | null {
  if (
    !isRecord(params) ||
    typeof params.configFileName !== 'string' ||
    typeof params.projectHandle !== 'string' ||
    !('compilerOptions' in params)
  ) {
    return null
  }
  return {
    configFileName: params.configFileName,
    projectHandle: params.projectHandle,
    ...('options' in params ? { options: params.options } : {}),
    compilerOptions: params.compilerOptions,
  }
}

function parseCloseProjectParams(params: unknown): CloseProjectParams | null {
  if (!isRecord(params) || typeof params.projectHandle !== 'string') return null
  return { projectHandle: params.projectHandle }
}

function parseTransformParams(params: unknown): TransformParams | null {
  if (
    !isRecord(params) ||
    typeof params.fileName !== 'string' ||
    typeof params.content !== 'string' ||
    typeof params.projectHandle !== 'string'
  ) {
    return null
  }
  return {
    fileName: params.fileName,
    content: params.content,
    projectHandle: params.projectHandle,
  }
}

export interface ContentMapperController {
  handleMessage: JsonRpcMessageHandler
  readonly projectManager: ContentMapperProjectManager
  getPositionEncoding: () => PositionEncoding
}

export function createContentMapperController(): ContentMapperController {
  const projectManager = new ContentMapperProjectManager()
  let positionEncoding: PositionEncoding = 'utf-16'

  const handleMessage: JsonRpcMessageHandler = (message) => {
    if (!isRecord(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
      const id = isRecord(message) && isJsonRpcId(message.id) ? message.id : null
      return makeError(id, JSON_RPC_INVALID_REQUEST, 'Invalid JSON-RPC 2.0 request')
    }

    // Notifications omit `id` and must not produce a response.
    if (!('id' in message) || message.id === undefined) {
      return null
    }
    if (!isJsonRpcId(message.id)) {
      return makeError(null, JSON_RPC_INVALID_REQUEST, 'Invalid JSON-RPC request id')
    }
    const id = message.id

    switch (message.method) {
      case 'initialize': {
        const params = parseInitializeParams(message.params)
        if (!params) {
          return makeError(id, JSON_RPC_INVALID_PARAMS, 'Invalid initialize params')
        }
        if (params.positionEncodings.includes('utf-16')) {
          positionEncoding = 'utf-16'
        } else if (params.positionEncodings.includes('utf-8')) {
          positionEncoding = 'utf-8'
        } else {
          return makeError(
            id,
            JSON_RPC_INVALID_PARAMS,
            'Client must accept either utf-16 or utf-8 positionEncoding',
          )
        }
        const result: InitializeResult = {
          positionEncoding,
          diagnosticSource: DIAGNOSTIC_SOURCE,
        }
        return makeResult(id, result)
      }

      case 'openProject': {
        const params = parseOpenProjectParams(message.params)
        if (!params) {
          return makeError(id, JSON_RPC_INVALID_PARAMS, 'Invalid openProject params')
        }
        return makeResult(id, projectManager.openProject(params))
      }

      case 'closeProject': {
        const params = parseCloseProjectParams(message.params)
        if (!params) {
          return makeError(id, JSON_RPC_INVALID_PARAMS, 'Invalid closeProject params')
        }
        return makeResult(id, projectManager.closeProject(params))
      }

      case 'transform': {
        const params = parseTransformParams(message.params)
        if (!params) {
          return makeError(id, JSON_RPC_INVALID_PARAMS, 'Invalid transform params')
        }
        return makeResult(id, projectManager.transform(params, positionEncoding))
      }

      default:
        return makeError(id, JSON_RPC_METHOD_NOT_FOUND, `Method not found: ${message.method}`)
    }
  }

  return {
    handleMessage,
    projectManager,
    getPositionEncoding: () => positionEncoding,
  }
}
