import { createContentMapperController } from './handler.js'
import { startContentMapperServer } from './protocol.js'

const controller = createContentMapperController()
void startContentMapperServer(process.stdin, process.stdout, controller.handleMessage)
